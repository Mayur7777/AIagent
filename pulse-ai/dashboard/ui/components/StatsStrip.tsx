"use client";

interface Props {
  threatsToday: number;
  criticalToday: number;
  blockedToday: number;
  costToday: number;
  callsToday: number;
  loading: boolean;
}

function StatBox({
  label, value, description, color, loading,
}: {
  label: string; value: string; description: string; color: string; loading: boolean;
}) {
  if (loading) {
    return (
      <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 8, padding: 20, flex: 1 }}>
        <div style={{ height: 12, background: "#E5E7EB", borderRadius: 4, width: "60%", marginBottom: 12, animation: "skeletonPulse 1.5s infinite" }} />
        <div style={{ height: 28, background: "#E5E7EB", borderRadius: 4, width: "40%", marginBottom: 8, animation: "skeletonPulse 1.5s infinite" }} />
        <div style={{ height: 12, background: "#E5E7EB", borderRadius: 4, width: "80%", animation: "skeletonPulse 1.5s infinite" }} />
        <style>{`@keyframes skeletonPulse{0%,100%{opacity:1}50%{opacity:0.5}}`}</style>
      </div>
    );
  }
  return (
    <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 8, padding: 20, flex: 1 }}>
      <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color, marginBottom: 4 }}>{value}</div>
      <div style={{ fontSize: 12, color: "#9CA3AF" }}>{description}</div>
    </div>
  );
}

export default function StatsStrip({ threatsToday, criticalToday, blockedToday, costToday, callsToday, loading }: Props) {
  return (
    <div style={{ display: "flex", gap: 16 }}>
      <StatBox
        label="Threats Today"
        value={String(threatsToday)}
        description="All severity levels"
        color={threatsToday > 0 ? "#DC2626" : "#6B7280"}
        loading={loading}
      />
      <StatBox
        label="Critical"
        value={String(criticalToday)}
        description="Highest severity"
        color="#DC2626"
        loading={loading}
      />
      <StatBox
        label="Blocked"
        value={String(blockedToday)}
        description="Stopped before AI"
        color={blockedToday > 0 ? "#D97706" : "#6B7280"}
        loading={loading}
      />
      <StatBox
        label="AI Cost Today"
        value={`$${(costToday || 0).toFixed(4)}`}
        description="Across all providers"
        color="#16A34A"
        loading={loading}
      />
      <StatBox
        label="API Calls"
        value={String(callsToday)}
        description="Total requests"
        color="#7C3AED"
        loading={loading}
      />
    </div>
  );
}
