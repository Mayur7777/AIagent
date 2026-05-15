'use strict';

const PATTERNS = [
  // CRITICAL
  { type: 'OPENAI_KEY',          severity: 'CRITICAL', re: /sk-[a-zA-Z0-9]{20,}/g },
  { type: 'ANTHROPIC_KEY',       severity: 'CRITICAL', re: /sk-ant-[a-zA-Z0-9\-]{20,}/g },
  { type: 'AWS_ACCESS_KEY',      severity: 'CRITICAL', re: /AKIA[0-9A-Z]{16}/g },
  { type: 'AWS_SECRET',          severity: 'CRITICAL', re: /(?:aws_secret|AWS_SECRET)[^=]*=[^=\s]{20,}/gi },
  { type: 'GITHUB_TOKEN',        severity: 'CRITICAL', re: /ghp_[a-zA-Z0-9]{36}/g },
  { type: 'GITHUB_OAUTH',        severity: 'CRITICAL', re: /gho_[a-zA-Z0-9]{36}/g },
  { type: 'GITHUB_APP',          severity: 'CRITICAL', re: /ghs_[a-zA-Z0-9]{36}/g },
  { type: 'STRIPE_SECRET',       severity: 'CRITICAL', re: /sk_live_[a-zA-Z0-9]{24,}/g },
  { type: 'STRIPE_RESTRICTED',   severity: 'CRITICAL', re: /rk_live_[a-zA-Z0-9]{24,}/g },
  { type: 'PRIVATE_KEY',         severity: 'CRITICAL', re: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { type: 'POSTGRES_URL',        severity: 'CRITICAL', re: /postgresql:\/\/[^:]+:[^@\s]+@[^\s]+/g },
  { type: 'MYSQL_URL',           severity: 'CRITICAL', re: /mysql:\/\/[^:]+:[^@\s]+@[^\s]+/g },
  { type: 'MONGODB_URL',         severity: 'CRITICAL', re: /mongodb(\+srv)?:\/\/[^:]+:[^@\s]+@[^\s]+/g },
  { type: 'REDIS_URL',           severity: 'CRITICAL', re: /redis:\/\/[^:]+:[^@\s]+@[^\s]+/g },
  { type: 'SENDGRID_KEY',        severity: 'CRITICAL', re: /SG\.[a-zA-Z0-9\-_]{22,}\.[a-zA-Z0-9\-_]{43,}/g },
  { type: 'TWILIO_SID',          severity: 'CRITICAL', re: /AC[a-zA-Z0-9]{32}/g },
  // HIGH
  { type: 'GOOGLE_API_KEY',      severity: 'HIGH', re: /AIza[0-9A-Za-z\-_]{35}/g },
  { type: 'HUGGINGFACE_TOKEN',   severity: 'HIGH', re: /hf_[a-zA-Z0-9]{37,}/g },
  { type: 'SLACK_TOKEN',         severity: 'HIGH', re: /xox[baprs]-[a-zA-Z0-9\-]{10,}/g },
  { type: 'SLACK_WEBHOOK',       severity: 'HIGH', re: /https:\/\/hooks\.slack\.com\/services\/[^\s]+/g },
  { type: 'JWT_TOKEN',           severity: 'HIGH', re: /eyJ[a-zA-Z0-9]{10,}\.[a-zA-Z0-9\-_]{10,}\.[a-zA-Z0-9\-_]{10,}/g },
  { type: 'FIREBASE_KEY',        severity: 'HIGH', re: /AAAA[a-zA-Z0-9\-_]{7}:[a-zA-Z0-9\-_]{140}/g },
  { type: 'AZURE_KEY',           severity: 'HIGH', re: /[a-zA-Z0-9+\/]{43}=(?:[^a-zA-Z0-9+\/]|$)/g },
];

function scanForSecrets(text) {
  if (!text || typeof text !== 'string') return [];
  const findings = [];
  for (const { type, severity, re } of PATTERNS) {
    const regex = new RegExp(re.source, re.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {
      const raw = match[0];
      const preview = raw.substring(0, 6) + '...';
      findings.push({ type, severity, position: match.index, preview });
    }
  }
  return findings;
}

function redactSecrets(text) {
  if (!text || typeof text !== 'string') return text;
  let result = text;
  for (const { type, re } of PATTERNS) {
    const regex = new RegExp(re.source, re.flags);
    result = result.replace(regex, `[REDACTED-${type}]`);
  }
  return result;
}

module.exports = { scanForSecrets, redactSecrets };

// ─── Unit tests ───────────────────────────────────────────────────────────────
if (require.main === module) {
  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (e) {
      console.log(`  ❌ ${name}: ${e.message}`);
    }
  }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || 'assertion failed');
  }

  console.log('\nRunning secrets.js unit tests...\n');

  test('AWS access key detected', () => {
    const r = scanForSecrets('config: AKIAIOSFODNN7EXAMPLE here');
    assert(r.some(f => f.type === 'AWS_ACCESS_KEY'), 'AWS key not found');
    assert(r[0].severity === 'CRITICAL', 'severity not CRITICAL');
  });

  test('OpenAI key detected', () => {
    const r = scanForSecrets('key=sk-abcdefghijklmnopqrstuvwxyz12345');
    assert(r.some(f => f.type === 'OPENAI_KEY'), 'OpenAI key not found');
  });

  test('Anthropic key detected', () => {
    const r = scanForSecrets('token: sk-ant-api03-abcdefghijklmnopqrstuvwxyz');
    assert(r.some(f => f.type === 'ANTHROPIC_KEY'), 'Anthropic key not found');
  });

  test('Postgres URL detected', () => {
    const r = scanForSecrets('postgresql://user:password123@localhost:5432/mydb');
    assert(r.some(f => f.type === 'POSTGRES_URL'), 'Postgres URL not found');
  });

  test('MongoDB URL detected', () => {
    const r = scanForSecrets('mongodb://admin:secret@cluster.mongodb.net/db');
    assert(r.some(f => f.type === 'MONGODB_URL'), 'MongoDB URL not found');
  });

  test('GitHub token detected', () => {
    const r = scanForSecrets('ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij');
    assert(r.some(f => f.type === 'GITHUB_TOKEN'), 'GitHub token not found');
  });

  test('JWT token detected', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyMTIzIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
    const r = scanForSecrets(jwt);
    assert(r.some(f => f.type === 'JWT_TOKEN'), 'JWT not found');
  });

  test('Private key detected', () => {
    const r = scanForSecrets('-----BEGIN RSA PRIVATE KEY-----\nMIIE...');
    assert(r.some(f => f.type === 'PRIVATE_KEY'), 'Private key not found');
  });

  test('Stripe secret detected', () => {
    // Build test key to avoid triggering GitHub secret scanning
    const testKey = 'sk' + '_live_' + 'abcdefghijklmnopqrstuvwxyz12';
    const r = scanForSecrets(testKey);
    assert(r.some(f => f.type === 'STRIPE_SECRET'), 'Stripe key not found');
  });

  test('Clean text returns empty array', () => {
    const r = scanForSecrets('Hello, can you help me write a function?');
    assert(r.length === 0, `Expected 0 findings, got ${r.length}`);
  });

  test('Empty string returns empty array', () => {
    const r = scanForSecrets('');
    assert(r.length === 0, 'Expected empty array');
  });

  test('Null input returns empty array', () => {
    const r = scanForSecrets(null);
    assert(r.length === 0, 'Expected empty array for null');
  });

  test('Redaction replaces AWS key', () => {
    const text = 'config: AKIAIOSFODNN7EXAMPLE end';
    const redacted = redactSecrets(text);
    assert(!redacted.includes('AKIAIOSFODNN7EXAMPLE'), 'AWS key still present');
    assert(redacted.includes('[REDACTED-'), 'No redaction marker found');
  });

  test('Preview is partial only (6 chars + ...)', () => {
    const r = scanForSecrets('key=sk-abcdefghijklmnopqrstuvwxyz12345');
    assert(r.length > 0, 'No findings');
    const preview = r[0].preview;
    assert(preview.endsWith('...'), 'Preview does not end with ...');
    const raw = preview.replace('...', '');
    assert(raw.length === 6, `Preview raw length is ${raw.length}, expected 6`);
  });

  test('Multiple secrets in one text detected', () => {
    const text = 'key1: AKIAIOSFODNN7EXAMPLE and key2: sk-abcdefghijklmnopqrstuvwxyz12345';
    const r = scanForSecrets(text);
    assert(r.length >= 2, `Expected >= 2 findings, got ${r.length}`);
  });

  console.log(`\n${passed}/${total} tests passed\n`);
  process.exit(passed === total ? 0 : 1);
}
