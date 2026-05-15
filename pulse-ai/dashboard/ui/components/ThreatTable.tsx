"use client";

export interface Threat {
  id: number;
  timestamp: string;
  type: string;
  severity: string;
  subtype: string;
  provider: string;
  model: string;
  action: string;
  cost_usd: number;
}

function timeAgo(ts: string): string {
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 10) return "just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

function severityBadge(s: string) {
  const map: Record<string, [string, string]> = {
    CRITICAL: ["#DC2626", "#fff"],
    HIGH:     ["#D97706", "#fff"],
    MEDIUM:   ["#CA8A04", "#fff"],
    LOW:      ["#6B7280", "#fff"],
  };
  const [bg, fg] = map[s] || ["#E5E7EB", "#374151"];
  return (
    <span style={{ background: bg, color: fg, borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>
      {s}
    </span>
  );
}

function actionBadge(a: string) {
  const map: Record<string, [string, string]> = {
    BLOCK:   ["#DC2626", "#fff"],
    REDACT:  ["#D97706", "#fff"],
    LOG:     ["#2563EB", "#fff"],
    FORWARD: ["#16A34A", "#fff"],
  };
  const [bg, fg] = map[a] || ["#E5E7EB", "#374151"];
  return (
    <span style={{ background: bg, color: fg, borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>
      {a}
    </span>
  );
}

function providerDot(p: string) {
  const map: Record<string, string> = {
    openai:    "#16A34A",
    anthropic: "#7C3AED",
    google:    "#2563EB",
  };
  const color = map[p] || "#6B7280";
  return <span style={{ width: 8, height: 8, borderRadius: "50%", background: color, display: "inline-block", marginRight: 6 }} />;
}

export default function ThreatTable({
  threats, loading, onRefresh,
}: {
  threats: Threat[];
  loading: boolean;
  onRefresh: () => void;
}) {
  if (loading) {
    return (
      <div id="threat-table" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 24 }}>
        {[...Array(5)].map((_, i) => (
          <div key={i} style={{ height: 40, background: "#E5E7EB", borderRadius: 4, marginBottom: 8, animation: "skeletonPulse 1.5s infinite" }} />
        ))}
        <style>{`@keyframes skeletonPulse{0%,100%{opacity:1}50%{opacity:0.5}}`}</style>
      </div>
    );
  }

  return (
    <div id="threat-table" style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, overflow: "hidden" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid #E5E7EB" }}>
        <span style={{ fontWeight: 700, fontSize: 16, flex: 1 }}>Recent Threats</span>
        <span style={{ background: "#7C3AED", color: "#fff", borderRadius: 999, padding: "2px 10px", fontSize: 12, fontWeight: 700, marginRight: 12 }}>
          {threats.length}
        </span>
        <button
          onClick={onRefresh}
          style={{ background: "none", border: "1px solid #E5E7EB", borderRadius: 6, cursor: "pointer", padding: "4px 10px", fontSize: 14 }}
          title="Refresh"
        >
          ↺
        </button>
      </div>

      {threats.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 20px", color: "#6B7280" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>🛡️</div>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>No threats detected yet</div>
          <div style={{ fontSize: 14, marginBottom: 4 }}>Your AI usage is clean</div>
          <div style={{ fontSize: 12, color: "#9CA3AF" }}>Run: node tests/test-proxy.js to test</div>
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "#F9FAFB", textAlign: "left" }}>
                {["Time", "Severity", "Type", "Provider", "Action", "Model"].map((h) => (
                  <th key={h} style={{ padding: "10px 16px", color: "#6B7280", fontWeight: 600, fontSize: 12, textTransform: "uppercase" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {threats.map((t, i) => (
                <tr
                  key={t.id}
                  style={{
                    background: i % 2 === 0 ? "#fff" : "#F9FAFB",
                    borderLeft: t.severity === "CRITICAL" ? "3px solid #DC2626" : "3px solid transparent",
                    cursor: "default",
                  }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "#F3F0FF"; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = i % 2 === 0 ? "#fff" : "#F9FAFB"; }}
                >
                  <td style={{ padding: "10px 16px", color: "#6B7280", whiteSpace: "nowrap" }} title={t.timestamp}>
                    {timeAgo(t.timestamp)}
                  </td>
                  <td style={{ padding: "10px 16px" }}>{severityBadge(t.severity)}</td>
                  <td style={{ padding: "10px 16px", fontFamily: "monospace", fontWeight: 600 }}>{t.subtype || t.type}</td>
                  <td style={{ padding: "10px 16px" }}>
                    {providerDot(t.provider)}
                    {t.provider || "—"}
                  </td>
                  <td style={{ padding: "10px 16px" }}>{actionBadge(t.action)}</td>
                  <td style={{ padding: "10px 16px", color: "#6B7280", maxWidth: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {t.model || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
