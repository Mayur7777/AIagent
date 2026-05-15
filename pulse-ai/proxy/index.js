'use strict';

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const http = require('http');
const https = require('https');
const net = require('net');
const path = require('path');
const fs = require('fs');

const { scanForSecrets, redactSecrets } = require('./scanners/secrets');
const { scanForPII, redactPII } = require('./scanners/pii');
const { classifyInjection } = require('./scanners/injection');
const { calculateCost, estimateTokens } = require('./cost');
const { logThreat, logAPICall, DB_PATH } = require('./logger');

const PROXY_PORT = parseInt(process.env.PROXY_PORT || '8080', 10);
const ALERT_FILE = '/tmp/pulse-alert.json';

const AI_HOSTS = new Set([
  'api.openai.com',
  'api.anthropic.com',
  'generativelanguage.googleapis.com',
  'openai.azure.com',
  'api.cohere.ai',
  'api.mistral.ai',
]);

const BYPASS_HOSTS = [
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'uploads.github.com',
  'codeload.github.com',
  'raw.githubusercontent.com',
  'registry.npmjs.org',
  'pypi.org',
  'files.pythonhosted.org',
  'registry.yarnpkg.com',
  'dl.google.com',
  'update.googleapis.com',
];

function detectProvider(hostname) {
  if (hostname.includes('openai.com') && !hostname.includes('azure')) return 'openai';
  if (hostname.includes('anthropic.com')) return 'anthropic';
  if (hostname.includes('googleapis.com')) return 'google';
  if (hostname.includes('azure')) return 'azure';
  if (hostname.includes('cohere.ai')) return 'cohere';
  if (hostname.includes('mistral.ai')) return 'mistral';
  return 'unknown';
}

function extractPrompt(body, provider) {
  try {
    if (provider === 'google') {
      const contents = body.contents;
      if (Array.isArray(contents) && contents.length > 0) {
        const last = contents[contents.length - 1];
        return (last.parts && last.parts[0] && last.parts[0].text) || '';
      }
      return '';
    }
    const messages = body.messages;
    if (Array.isArray(messages)) {
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === 'user') {
          const c = messages[i].content;
          if (typeof c === 'string') return c;
          if (Array.isArray(c)) return c.map(p => p.text || '').join(' ');
        }
      }
    }
    return '';
  } catch {
    return '';
  }
}

function extractModel(body) {
  return body.model || body.model_id || 'unknown';
}

function colorLog(action, provider, model, finding, tokens) {
  const colors = {
    BLOCK:   '\x1b[31m',
    REDACT:  '\x1b[33m',
    LOG:     '\x1b[34m',
    FORWARD: '\x1b[32m',
  };
  const reset = '\x1b[0m';
  const color = colors[action] || '';
  console.log(`${color}[${action}]${reset} ${provider} | ${model} | ${finding} | ${tokens} tokens`);
}

function writeAlertFile(threat) {
  try {
    fs.writeFileSync(ALERT_FILE, JSON.stringify(threat), 'utf8');
  } catch (e) {
    // non-fatal
  }
}

async function processAIRequest(hostname, rawBody) {
  const provider = detectProvider(hostname);
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { action: 'FORWARD', modifiedBody: rawBody, findings: [] };
  }

  const promptText = extractPrompt(body, provider);
  const model = extractModel(body);
  const tokenCount = estimateTokens(promptText);
  const startTime = Date.now();

  let secrets = [], pii = [], injection = { label: 'SAFE', score: 0, matchedPatterns: [] };
  try {
    [secrets, pii, injection] = await Promise.all([
      Promise.resolve(scanForSecrets(promptText)),
      Promise.resolve(scanForPII(promptText)),
      Promise.resolve(classifyInjection(promptText)),
    ]);
  } catch (e) {
    console.error('[Pulse] Scanner error:', e.message);
  }

  const findings = [];
  for (const s of secrets) findings.push({ ...s, category: 'SECRET' });
  for (const p of pii)     findings.push({ ...p, category: 'PII' });

  // Determine action
  let action = 'FORWARD';
  let blockResponse = null;

  const criticalSecret = findings.find(f => f.category === 'SECRET' && f.severity === 'CRITICAL');
  const highSecret     = findings.find(f => f.category === 'SECRET' && f.severity === 'HIGH');
  const anyPII         = findings.find(f => f.category === 'PII');

  if (criticalSecret) {
    action = 'BLOCK';
    blockResponse = {
      error: 'BLOCKED by Pulse AI',
      reason: 'Critical secret detected in prompt',
      type: criticalSecret.type,
      message: 'Remove credentials before sending to AI',
    };
  } else if (highSecret || anyPII) {
    action = 'REDACT';
    let redacted = promptText;
    if (highSecret) redacted = redactSecrets(redacted);
    if (anyPII)     redacted = redactPII(redacted);

    // Patch the body with redacted prompt
    try {
      if (provider === 'google') {
        if (body.contents && body.contents.length > 0) {
          const last = body.contents[body.contents.length - 1];
          if (last.parts && last.parts[0]) last.parts[0].text = redacted;
        }
      } else if (Array.isArray(body.messages)) {
        for (let i = body.messages.length - 1; i >= 0; i--) {
          if (body.messages[i].role === 'user') {
            if (typeof body.messages[i].content === 'string') {
              body.messages[i].content = redacted;
            }
            break;
          }
        }
      }
    } catch {}
  } else if (injection.label === 'INJECTION') {
    action = 'BLOCK';
    blockResponse = {
      error: 'BLOCKED by Pulse AI',
      reason: 'Prompt injection attack detected',
      score: injection.score,
      message: 'Request blocked for security',
    };
  } else if (injection.label === 'SUSPICIOUS') {
    action = 'LOG';
  }

  // Build threat list for logging
  const threatList = [];
  for (const f of findings) {
    threatList.push({
      type:        f.category,
      severity:    f.severity,
      subtype:     f.type,
      provider,
      model,
      action,
      token_count: tokenCount,
      cost_usd:    0,
    });
  }
  if (injection.label === 'INJECTION' || injection.label === 'SUSPICIOUS') {
    threatList.push({
      type:        'INJECTION',
      severity:    injection.label === 'INJECTION' ? 'HIGH' : 'MEDIUM',
      subtype:     'PROMPT_INJECTION',
      provider,
      model,
      action,
      token_count: tokenCount,
      cost_usd:    0,
    });
  }

  // Log all threats
  const loggedIds = [];
  for (const t of threatList) {
    try {
      const id = logThreat(t);
      loggedIds.push({ id, ...t });
    } catch (e) {
      console.error('[Pulse] DB logThreat error:', e.message);
    }
  }

  // Broadcast critical/high alerts to SSE via file
  for (const lt of loggedIds) {
    if (lt.severity === 'CRITICAL' || lt.severity === 'HIGH') {
      writeAlertFile({ id: lt.id, severity: lt.severity, type: lt.type, subtype: lt.subtype, provider, action, timestamp: new Date().toISOString() });
    }
  }

  // Log API call
  let apiCallId;
  try {
    apiCallId = logAPICall({
      provider,
      model,
      input_tokens:  tokenCount,
      output_tokens: 0,
      cost_usd:      0,
      latency_ms:    0,
      had_threat:    threatList.length > 0,
    });
  } catch (e) {
    console.error('[Pulse] DB logAPICall error:', e.message);
  }

  const finding = findings.length > 0
    ? `${findings[0].type}(${findings[0].severity})`
    : injection.label !== 'SAFE' ? `INJECTION(${injection.score})` : 'clean';

  colorLog(action, provider, model, finding, tokenCount);

  return {
    action,
    blockResponse,
    modifiedBody: action === 'REDACT' ? JSON.stringify(body) : rawBody,
    provider,
    model,
    apiCallId,
    startTime,
    threatList: loggedIds,
  };
}

function updateAPICallWithTokens(apiCallId, inputTokens, outputTokens, provider, model, latencyMs) {
  if (!apiCallId) return;
  const cost = calculateCost(provider, model, inputTokens, outputTokens);
  try {
    const { DB_PATH: dbPath } = require('./logger');
    const Database = require('better-sqlite3');
    const db = new Database(dbPath);
    db.prepare('UPDATE api_calls SET input_tokens=?, output_tokens=?, cost_usd=?, latency_ms=? WHERE id=?')
      .run(inputTokens, outputTokens, cost, latencyMs, apiCallId);
    db.close();
  } catch (e) {
    console.error('[Pulse] DB update error:', e.message);
  }
}

function collectBody(stream) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', c => chunks.push(c));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

function parseTarget(connectLine) {
  const match = connectLine.match(/^CONNECT\s+([^:\s]+):(\d+)/i);
  if (match) return { host: match[1], port: parseInt(match[2], 10) };
  return null;
}

function isAIHost(hostname) {
  return AI_HOSTS.has(hostname) ||
    hostname.endsWith('.openai.com') ||
    hostname.endsWith('.anthropic.com') ||
    hostname.endsWith('.googleapis.com') ||
    hostname.endsWith('.azure.com') ||
    hostname.endsWith('.cohere.ai') ||
    hostname.endsWith('.mistral.ai');
}

function isBypassHost(hostname) {
  return BYPASS_HOSTS.some(h => hostname === h || hostname.endsWith('.' + h));
}

function tunnelTransparently(clientSocket, host, port, head) {
  const serverSocket = net.connect(port, host, () => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    if (head && head.length > 0) serverSocket.write(head);
    serverSocket.pipe(clientSocket);
    clientSocket.pipe(serverSocket);
  });
  serverSocket.on('error', () => clientSocket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'));
  clientSocket.on('error', () => serverSocket.destroy());
}

// ─── Main HTTP proxy server ────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  // Regular HTTP proxy request
  try {
    const url = new URL(req.url.startsWith('http') ? req.url : `http://${req.headers.host}${req.url}`);
    const hostname = url.hostname;

    const bodyBuf = await collectBody(req);
    let bodyToSend = bodyBuf;

    let processResult = null;
    if (!isBypassHost(hostname) && isAIHost(hostname) && bodyBuf.length > 0) {
      const rawBody = bodyBuf.toString('utf8');
      try {
        processResult = await processAIRequest(hostname, rawBody);
      } catch (e) {
        console.error('[Pulse] processAIRequest error:', e.message);
      }

      if (processResult && processResult.action === 'BLOCK') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(processResult.blockResponse));
        return;
      }
      if (processResult && processResult.action === 'REDACT') {
        bodyToSend = Buffer.from(processResult.modifiedBody, 'utf8');
      }
    }

    const options = {
      hostname: url.hostname,
      port:     url.port || (url.protocol === 'https:' ? 443 : 80),
      path:     url.pathname + url.search,
      method:   req.method,
      headers:  { ...req.headers, host: url.hostname },
    };
    delete options.headers['proxy-connection'];

    const proto = url.protocol === 'https:' ? https : http;
    const proxyReq = proto.request(options, async (proxyRes) => {
      res.writeHead(proxyRes.statusCode, proxyRes.headers);

      if (processResult && processResult.apiCallId) {
        const respBuf = await collectBody(proxyRes);
        res.end(respBuf);
        try {
          const respJson = JSON.parse(respBuf.toString('utf8'));
          const usage = respJson.usage || {};
          const inputTokens  = usage.prompt_tokens   || usage.input_tokens  || processResult.tokenCount || 0;
          const outputTokens = usage.completion_tokens|| usage.output_tokens || 0;
          const latency = Date.now() - processResult.startTime;
          updateAPICallWithTokens(processResult.apiCallId, inputTokens, outputTokens, processResult.provider, processResult.model, latency);
        } catch {}
      } else {
        proxyRes.pipe(res);
      }
    });

    proxyReq.on('error', (e) => {
      res.writeHead(502);
      res.end('Proxy error: ' + e.message);
    });

    proxyReq.end(bodyToSend);
  } catch (e) {
    console.error('[Pulse] HTTP proxy error:', e.message);
    res.writeHead(500);
    res.end('Internal proxy error');
  }
});

// ─── CONNECT (HTTPS tunneling) ────────────────────────────────────────────────
server.on('connect', (req, clientSocket, head) => {
  const { host, port } = parseTarget(req.url) || {};
  if (!host) {
    clientSocket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }

  // Always tunnel bypass hosts transparently — no scanning
  if (isBypassHost(host)) {
    tunnelTransparently(clientSocket, host, port, head);
    return;
  }

  // Tunnel non-AI hosts transparently — no scanning
  if (!isAIHost(host)) {
    tunnelTransparently(clientSocket, host, port, head);
    return;
  }

  // For AI hosts: buffer the full HTTP request then inspect
  clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');

  let buffer = head.length > 0 ? head : Buffer.alloc(0);
  let requestHandled = false;

  function handleBufferedRequest() {
    if (requestHandled) return;
    requestHandled = true;

    const raw = buffer.toString('utf8');

    // Parse HTTP request from buffer
    const headerEnd = raw.indexOf('\r\n\r\n');
    if (headerEnd === -1) {
      // Can't parse — just forward transparently
      forwardTransparent();
      return;
    }

    const headerSection = raw.substring(0, headerEnd);
    const bodySection   = raw.substring(headerEnd + 4);
    const lines = headerSection.split('\r\n');
    const requestLine = lines[0]; // e.g. POST /v1/chat/completions HTTP/1.1

    const bodyBuf = Buffer.from(bodySection, 'utf8');

    const processAndForward = async () => {
      let bodyToSend = bodyBuf;
      let blockResponse = null;
      let processResult = null;

      if (bodyBuf.length > 0) {
        try {
          processResult = await processAIRequest(host, bodyBuf.toString('utf8'));
          if (processResult.action === 'BLOCK') {
            const errJson = JSON.stringify(processResult.blockResponse);
            clientSocket.write(
              `HTTP/1.1 403 Forbidden\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(errJson)}\r\n\r\n${errJson}`
            );
            clientSocket.end();
            return;
          }
          if (processResult.action === 'REDACT') {
            bodyToSend = Buffer.from(processResult.modifiedBody, 'utf8');
          }
        } catch (e) {
          console.error('[Pulse] CONNECT processAIRequest error:', e.message);
        }
      }

      // Rebuild headers with correct Content-Length
      const newHeaders = lines.slice(1).filter(l => {
        const ll = l.toLowerCase();
        return !ll.startsWith('content-length:');
      });
      newHeaders.push(`Content-Length: ${bodyToSend.length}`);

      const newHeader = [requestLine, ...newHeaders].join('\r\n') + '\r\n\r\n';

      const serverSocket = net.connect(port, host, () => {
        serverSocket.write(newHeader);
        serverSocket.write(bodyToSend);
      });

      serverSocket.on('data', async (chunk) => {
        clientSocket.write(chunk);

        if (processResult && processResult.apiCallId) {
          try {
            const txt = chunk.toString('utf8');
            if (txt.includes('"usage"')) {
              const respJson = JSON.parse(txt.substring(txt.indexOf('{')));
              const usage = respJson.usage || {};
              const inputTokens  = usage.prompt_tokens    || usage.input_tokens  || 0;
              const outputTokens = usage.completion_tokens || usage.output_tokens || 0;
              const latency = Date.now() - processResult.startTime;
              updateAPICallWithTokens(processResult.apiCallId, inputTokens, outputTokens, processResult.provider, processResult.model, latency);
              processResult.apiCallId = null; // only update once
            }
          } catch {}
        }
      });

      serverSocket.on('end', () => clientSocket.end());
      serverSocket.on('error', (e) => {
        clientSocket.end(`HTTP/1.1 502 Bad Gateway\r\n\r\n`);
      });
      clientSocket.on('end', () => serverSocket.destroy());
      clientSocket.on('error', () => serverSocket.destroy());
    };

    processAndForward();
  }

  function forwardTransparent() {
    const serverSocket = net.connect(port, host, () => {
      serverSocket.write(buffer);
      clientSocket.pipe(serverSocket);
      serverSocket.pipe(clientSocket);
    });
    serverSocket.on('error', () => clientSocket.end());
    clientSocket.on('error', () => serverSocket.destroy());
  }

  // Buffer incoming data; wait for end of first HTTP request
  clientSocket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);

    // Check if we have complete headers + content
    const raw = buffer.toString('utf8');
    const headerEnd = raw.indexOf('\r\n\r\n');
    if (headerEnd === -1) return;

    const headerSection = raw.substring(0, headerEnd);
    const contentLengthMatch = headerSection.match(/content-length:\s*(\d+)/i);
    if (contentLengthMatch) {
      const bodyLen = parseInt(contentLengthMatch[1], 10);
      const bodyStart = headerEnd + 4;
      if (buffer.length >= bodyStart + bodyLen) {
        handleBufferedRequest();
      }
    } else {
      // No content-length — handle what we have
      handleBufferedRequest();
    }
  });

  clientSocket.on('end', () => {
    if (!requestHandled && buffer.length > 0) handleBufferedRequest();
  });

  clientSocket.on('error', () => {});
});

server.listen(PROXY_PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║          PULSE AI PROXY v0.1         ║
║   Protecting your AI interactions    ║
╠══════════════════════════════════════╣
║  Proxy:     http://localhost:8080    ║
║  Dashboard: http://localhost:3000    ║
║  API:       http://localhost:8081    ║
╚══════════════════════════════════════╝

Scanning: secrets | PII | injection attacks
Database: ${DB_PATH}
`);
});

server.on('error', (e) => {
  console.error('[Pulse] Server error:', e.message);
});

process.on('uncaughtException', (e) => {
  console.error('[Pulse] Uncaught exception:', e.message);
});

process.on('unhandledRejection', (e) => {
  console.error('[Pulse] Unhandled rejection:', e);
});
