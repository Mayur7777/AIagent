'use strict';

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const express = require('express');
const cors    = require('cors');
const fs      = require('fs');
const path    = require('path');

const logger  = require('../proxy/logger');

const API_PORT   = parseInt(process.env.API_PORT || '8081', 10);
const ALERT_FILE = '/tmp/pulse-alert.json';

const app = express();
app.use(cors());
app.use(express.json());

// ─── SSE alert system ─────────────────────────────────────────────────────────
const sseClients = new Set();
let lastSeenAlertId = -1;

function broadcastAlert(threat) {
  const eventData = JSON.stringify({
    type:      'threat',
    id:        threat.id,
    severity:  threat.severity,
    threatType: threat.type,
    subtype:   threat.subtype,
    provider:  threat.provider,
    action:    threat.action,
    timestamp: threat.timestamp,
  });
  for (const res of sseClients) {
    try { res.write(`data: ${eventData}\n\n`); } catch {}
  }
}

// Poll alert file every 500ms
setInterval(() => {
  try {
    if (!fs.existsSync(ALERT_FILE)) return;
    const raw = fs.readFileSync(ALERT_FILE, 'utf8');
    const alert = JSON.parse(raw);
    if (alert && alert.id && alert.id !== lastSeenAlertId) {
      lastSeenAlertId = alert.id;
      broadcastAlert(alert);
    }
  } catch {}
}, 500);

// ─── SSE endpoint ─────────────────────────────────────────────────────────────
app.get('/api/alerts/stream', (req, res) => {
  res.setHeader('Content-Type',      'text/event-stream');
  res.setHeader('Cache-Control',     'no-cache');
  res.setHeader('Connection',        'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  res.write('data: {"type":"connected","message":"Alert stream connected"}\n\n');
  sseClients.add(res);

  const heartbeat = setInterval(() => {
    try { res.write(':heartbeat\n\n'); } catch {}
  }, 30000);

  req.on('close', () => {
    sseClients.delete(res);
    clearInterval(heartbeat);
  });
});

// ─── REST endpoints ───────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

app.get('/api/threats', (req, res) => {
  try {
    const limit    = parseInt(req.query.limit || '50', 10);
    const severity = req.query.severity || null;
    const threats  = logger.getThreats(limit, severity);
    res.json({ threats, total: threats.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/threats/unread', (req, res) => {
  try {
    const threats = logger.getUnreadThreats();
    res.json({ threats, count: threats.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/threats/mark-read', (req, res) => {
  try {
    if (req.body.all) {
      logger.markAllRead();
    } else if (req.body.id) {
      logger.markThreatRead(req.body.id);
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/stats', (req, res) => {
  try {
    const stats = logger.getTodayStats();
    const score = logger.getSecurityScore();
    res.json({ ...stats, score });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/timeline', (req, res) => {
  try {
    res.json(logger.getDailyTimeline());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/costs', (req, res) => {
  try {
    const dailyTrend  = logger.getDailySpend();
    const byProvider  = logger.getProviderBreakdown();

    const Database = require('better-sqlite3');
    const db = new Database(logger.DB_PATH);

    const thisWeekRow = db.prepare(
      "SELECT COALESCE(SUM(cost_usd),0) as c FROM api_calls WHERE timestamp >= datetime('now','-7 days')"
    ).get();
    const thisMonthRow = db.prepare(
      "SELECT COALESCE(SUM(cost_usd),0) as c FROM api_calls WHERE timestamp >= datetime('now','-30 days')"
    ).get();
    const todayRow = db.prepare(
      "SELECT COALESCE(SUM(cost_usd),0) as c FROM api_calls WHERE date(timestamp) = date('now')"
    ).get();
    db.close();

    res.json({
      today:      todayRow.c,
      thisWeek:   thisWeekRow.c,
      thisMonth:  thisMonthRow.c,
      byProvider,
      dailyTrend,
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/providers', (req, res) => {
  try {
    res.json(logger.getProviderBreakdown());
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Error handler
app.use((err, req, res, next) => {
  console.error('[API] Error:', err.message);
  res.status(500).json({ error: err.message });
});

app.listen(API_PORT, () => {
  console.log(`Dashboard API running on http://localhost:${API_PORT}`);
  console.log(`SSE alert stream ready at /api/alerts/stream`);
});

module.exports = { app, broadcastAlert };
