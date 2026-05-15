'use strict';

const path = require('path');
const Database = require('better-sqlite3');

const DB_PATH = path.join(__dirname, '..', 'pulse.db');
const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS threats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT DEFAULT (datetime('now')),
    type TEXT NOT NULL,
    severity TEXT NOT NULL,
    subtype TEXT,
    provider TEXT,
    model TEXT,
    action TEXT NOT NULL,
    token_count INTEGER DEFAULT 0,
    cost_usd REAL DEFAULT 0,
    read INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS api_calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT DEFAULT (datetime('now')),
    provider TEXT NOT NULL,
    model TEXT,
    input_tokens INTEGER DEFAULT 0,
    output_tokens INTEGER DEFAULT 0,
    cost_usd REAL DEFAULT 0,
    latency_ms INTEGER DEFAULT 0,
    had_threat INTEGER DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_threats_timestamp ON threats(timestamp);
  CREATE INDEX IF NOT EXISTS idx_threats_severity ON threats(severity);
  CREATE INDEX IF NOT EXISTS idx_threats_read ON threats(read);
  CREATE INDEX IF NOT EXISTS idx_api_calls_timestamp ON api_calls(timestamp);
`);

const stmtInsertThreat = db.prepare(`
  INSERT INTO threats (type, severity, subtype, provider, model, action, token_count, cost_usd)
  VALUES (@type, @severity, @subtype, @provider, @model, @action, @token_count, @cost_usd)
`);

const stmtInsertAPICall = db.prepare(`
  INSERT INTO api_calls (provider, model, input_tokens, output_tokens, cost_usd, latency_ms, had_threat)
  VALUES (@provider, @model, @input_tokens, @output_tokens, @cost_usd, @latency_ms, @had_threat)
`);

function logThreat(threat) {
  const result = stmtInsertThreat.run({
    type:        threat.type        || 'UNKNOWN',
    severity:    threat.severity    || 'LOW',
    subtype:     threat.subtype     || null,
    provider:    threat.provider    || null,
    model:       threat.model       || null,
    action:      threat.action      || 'LOG',
    token_count: threat.token_count || 0,
    cost_usd:    threat.cost_usd    || 0,
  });
  return result.lastInsertRowid;
}

function logAPICall(call) {
  const result = stmtInsertAPICall.run({
    provider:      call.provider      || 'unknown',
    model:         call.model         || null,
    input_tokens:  call.input_tokens  || 0,
    output_tokens: call.output_tokens || 0,
    cost_usd:      call.cost_usd      || 0,
    latency_ms:    call.latency_ms    || 0,
    had_threat:    call.had_threat    ? 1 : 0,
  });
  return result.lastInsertRowid;
}

function getThreats(limit = 50, severity = null) {
  if (severity) {
    return db.prepare(
      'SELECT * FROM threats WHERE severity = ? ORDER BY timestamp DESC LIMIT ?'
    ).all(severity, limit);
  }
  return db.prepare(
    'SELECT * FROM threats ORDER BY timestamp DESC LIMIT ?'
  ).all(limit);
}

function getUnreadThreats() {
  return db.prepare(
    'SELECT * FROM threats WHERE read = 0 ORDER BY timestamp DESC'
  ).all();
}

function markThreatRead(id) {
  db.prepare('UPDATE threats SET read = 1 WHERE id = ?').run(id);
}

function markAllRead() {
  db.prepare('UPDATE threats SET read = 1').run();
}

function getTodayStats() {
  const today = new Date().toISOString().slice(0, 10);

  const threatsToday = db.prepare(
    "SELECT COUNT(*) as c FROM threats WHERE date(timestamp) = ?"
  ).get(today).c;

  const criticalToday = db.prepare(
    "SELECT COUNT(*) as c FROM threats WHERE date(timestamp) = ? AND severity = 'CRITICAL'"
  ).get(today).c;

  const highToday = db.prepare(
    "SELECT COUNT(*) as c FROM threats WHERE date(timestamp) = ? AND severity = 'HIGH'"
  ).get(today).c;

  const blockedToday = db.prepare(
    "SELECT COUNT(*) as c FROM threats WHERE date(timestamp) = ? AND action = 'BLOCK'"
  ).get(today).c;

  const costRow = db.prepare(
    "SELECT COALESCE(SUM(cost_usd),0) as c FROM api_calls WHERE date(timestamp) = ?"
  ).get(today);

  const callsToday = db.prepare(
    "SELECT COUNT(*) as c FROM api_calls WHERE date(timestamp) = ?"
  ).get(today).c;

  return {
    threatsToday,
    criticalToday,
    highToday,
    blockedToday,
    costToday: costRow.c,
    callsToday,
  };
}

function getProviderBreakdown() {
  return db.prepare(`
    SELECT
      provider as name,
      COUNT(*) as calls,
      COALESCE(SUM(cost_usd), 0) as cost,
      COALESCE(SUM(had_threat), 0) as threats,
      MAX(timestamp) as lastSeen
    FROM api_calls
    GROUP BY provider
    ORDER BY calls DESC
  `).all();
}

function getDailyTimeline() {
  const rows = db.prepare(`
    SELECT
      strftime('%H', timestamp) as hour,
      COUNT(*) as count,
      SUM(CASE WHEN severity = 'CRITICAL' THEN 1 ELSE 0 END) as critical,
      SUM(CASE WHEN severity = 'HIGH' THEN 1 ELSE 0 END) as high
    FROM threats
    WHERE timestamp >= datetime('now', '-24 hours')
    GROUP BY hour
    ORDER BY hour ASC
  `).all();

  const byHour = {};
  for (const r of rows) {
    byHour[r.hour] = { count: r.count, critical: r.critical, high: r.high };
  }

  const result = [];
  const now = new Date();
  for (let i = 23; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 3600000);
    const h = String(d.getHours()).padStart(2, '0');
    const label = `${h}:00`;
    result.push({
      hour: label,
      count:    byHour[h] ? byHour[h].count    : 0,
      critical: byHour[h] ? byHour[h].critical : 0,
      high:     byHour[h] ? byHour[h].high     : 0,
    });
  }
  return result;
}

function getDailySpend() {
  return db.prepare(`
    SELECT
      date(timestamp) as date,
      COALESCE(SUM(cost_usd), 0) as cost
    FROM api_calls
    WHERE timestamp >= datetime('now', '-30 days')
    GROUP BY date(timestamp)
    ORDER BY date ASC
  `).all();
}

function getSecurityScore() {
  const criticals = db.prepare(
    "SELECT COUNT(*) as c FROM threats WHERE severity = 'CRITICAL' AND timestamp >= datetime('now', '-7 days')"
  ).get().c;

  const highs = db.prepare(
    "SELECT COUNT(*) as c FROM threats WHERE severity = 'HIGH' AND timestamp >= datetime('now', '-7 days')"
  ).get().c;

  const mediums = db.prepare(
    "SELECT COUNT(*) as c FROM threats WHERE severity = 'MEDIUM' AND timestamp >= datetime('now', '-7 days')"
  ).get().c;

  const score = 100 - (criticals * 5) - (highs * 2) - (mediums * 1);
  return Math.max(0, score);
}

module.exports = {
  logThreat,
  logAPICall,
  getThreats,
  getUnreadThreats,
  markThreatRead,
  markAllRead,
  getTodayStats,
  getProviderBreakdown,
  getDailyTimeline,
  getDailySpend,
  getSecurityScore,
  DB_PATH,
};
