"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AlertBanner from "../components/AlertBanner";
import SecurityScore from "../components/SecurityScore";
import StatsStrip from "../components/StatsStrip";
import ThreatTable, { type Threat } from "../components/ThreatTable";
import ThreatTimeline from "../components/ThreatTimeline";
import CostChart from "../components/CostChart";

const API = "http://localhost:8081";

interface Stats {
  threatsToday: number;
  criticalToday: number;
  highToday: number;
  blockedToday: number;
  costToday: number;
  callsToday: number;
  score: number;
}

interface TimelinePoint { hour: string; count: number; critical: number; high: number; }
interface DailyPoint    { date: string; cost: number; }
interface ProviderRow   { name: string; calls: number; cost: number; threats: number; lastSeen: string; }

interface CostData {
  today: number;
  thisWeek: number;
  thisMonth: number;
  byProvider: ProviderRow[];
  dailyTrend: DailyPoint[];
}

export default function Dashboard() {
  const [loading, setLoading]     = useState(true);
  const [apiError, setApiError]   = useState(false);
  const [stats, setStats]         = useState<Stats | null>(null);
  const [threats, setThreats]     = useState<Threat[]>([]);
  const [timeline, setTimeline]   = useState<TimelinePoint[]>([]);
  const [costs, setCosts]         = useState<CostData | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [secondsAgo, setSecondsAgo]  = useState(0);

  const fetchAll = useCallback(async () => {
    try {
      const [statsRes, threatsRes, timelineRes, costsRes] = await Promise.all([
        fetch(`${API}/api/stats`),
        fetch(`${API}/api/threats?limit=50`),
        fetch(`${API}/api/timeline`),
        fetch(`${API}/api/costs`),
      ]);

      if (!statsRes.ok) throw new Error("API not reachable");

      const [statsData, threatsData, timelineData, costsData] = await Promise.all([
        statsRes.json(),
        threatsRes.json(),
        timelineRes.json(),
        costsRes.json(),
      ]);

      setStats(statsData);
      setThreats(threatsData.threats || []);
      setTimeline(timelineData || []);
      setCosts(costsData);
      setLastUpdated(new Date());
      setSecondsAgo(0);
      setApiError(false);
      setLoading(false);
    } catch {
      setApiError(true);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const interval = setInterval(fetchAll, 15000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  useEffect(() => {
    const t = setInterval(() => {
      if (lastUpdated) setSecondsAgo(Math.floor((Date.now() - lastUpdated.getTime()) / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [lastUpdated]);

  if (apiError) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#FAFAFA" }}>
        <div style={{ textAlign: "center", padding: 40 }}>
          <div style={{ fontSize: 64, marginBottom: 16 }}>🛡️</div>
          <h2 style={{ fontWeight: 800, fontSize: 22, marginBottom: 8 }}>Dashboard API not running</h2>
          <p style={{ color: "#6B7280", marginBottom: 8 }}>Start it: <code>node dashboard/api.js</code></p>
          <p style={{ color: "#6B7280", marginBottom: 24 }}>Then refresh this page</p>
          <button
            onClick={() => { setApiError(false); setLoading(true); fetchAll(); }}
            style={{ background: "#E5E7EB", border: "none", borderRadius: 8, padding: "10px 24px", cursor: "pointer", fontWeight: 600 }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#FAFAFA", padding: 24 }}>
      <div style={{ maxWidth: 1400, margin: "0 auto" }}>

        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 24, letterSpacing: -0.5 }}>PULSE AI</div>
            <div style={{ fontSize: 14, color: "#6B7280" }}>AI Security Monitor</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: "#16A34A", display: "inline-block", animation: "glowPulse 2s infinite" }} />
                <span style={{ fontWeight: 600, fontSize: 14 }}>Protected — Proxy Active</span>
              </div>
              {lastUpdated && (
                <div style={{ fontSize: 12, color: "#9CA3AF", textAlign: "right" }}>
                  Updated {secondsAgo}s ago
                </div>
              )}
            </div>
            <AlertBanner />
          </div>
        </div>

        {/* Stats Strip */}
        <div style={{ marginBottom: 24 }}>
          <StatsStrip
            threatsToday={stats?.threatsToday ?? 0}
            criticalToday={stats?.criticalToday ?? 0}
            blockedToday={stats?.blockedToday ?? 0}
            costToday={stats?.costToday ?? 0}
            callsToday={stats?.callsToday ?? 0}
            loading={loading}
          />
        </div>

        {/* Two-column: Score + Timeline */}
        <div style={{ display: "flex", gap: 20, marginBottom: 24 }}>
          <div style={{ width: "30%" }}>
            <SecurityScore
              score={stats?.score ?? 100}
              criticalCount={stats?.criticalToday ?? 0}
              highCount={stats?.highToday ?? 0}
              mediumCount={0}
              loading={loading}
            />
          </div>
          <div style={{ flex: 1 }}>
            <ThreatTimeline data={timeline} loading={loading} />
          </div>
        </div>

        {/* Threat Table */}
        <div style={{ marginBottom: 24 }}>
          <ThreatTable threats={threats} loading={loading} onRefresh={fetchAll} />
        </div>

        {/* Cost Section */}
        <div style={{ marginBottom: 24 }}>
          <CostChart
            dailyTrend={costs?.dailyTrend ?? []}
            byProvider={costs?.byProvider ?? []}
            loading={loading}
          />
        </div>

        {/* Footer */}
        <div style={{ textAlign: "center", color: "#9CA3AF", fontSize: 12, paddingTop: 8, paddingBottom: 24 }}>
          <div>Pulse AI v0.1 · All scanning runs locally on your machine</div>
          <div>Zero prompts are stored · Zero data leaves your device</div>
          <div style={{ marginTop: 4 }}>
            <a href="#" style={{ color: "#7C3AED" }}>View on GitHub</a>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes glowPulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.4; }
        }
      `}</style>
    </div>
  );
}
