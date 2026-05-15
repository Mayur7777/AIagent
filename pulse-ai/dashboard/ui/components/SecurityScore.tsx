"use client";

interface Props {
  score: number;
  loading: boolean;
  criticalCount?: number;
  highCount?: number;
  mediumCount?: number;
}

export default function SecurityScore({ score, loading, criticalCount = 0, highCount = 0, mediumCount = 0 }: Props) {
  if (loading) {
    return (
      <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 24, textAlign: "center" }}>
        <div style={{ width: 140, height: 140, borderRadius: "50%", background: "#E5E7EB", margin: "0 auto 16px", animation: "skeletonPulse 1.5s infinite" }} />
        <div style={{ height: 16, background: "#E5E7EB", borderRadius: 4, width: "60%", margin: "0 auto 8px", animation: "skeletonPulse 1.5s infinite" }} />
        <div style={{ height: 12, background: "#E5E7EB", borderRadius: 4, width: "40%", margin: "0 auto", animation: "skeletonPulse 1.5s infinite" }} />
        <style>{`@keyframes skeletonPulse { 0%,100%{opacity:1} 50%{opacity:0.5} }`}</style>
      </div>
    );
  }

  const arcColor = score > 70 ? "#16A34A" : score >= 40 ? "#D97706" : "#DC2626";
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - score / 100);

  return (
    <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 24, textAlign: "center" }}>
      <div style={{ position: "relative", display: "inline-block", width: 140, height: 140, marginBottom: 16 }}>
        <svg width="140" height="140" style={{ transform: "rotate(-90deg)" }}>
          <circle cx="70" cy="70" r={radius} stroke="#E5E7EB" strokeWidth="10" fill="none" />
          <circle
            cx="70" cy="70" r={radius}
            stroke={arcColor} strokeWidth="10" fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 0.6s ease" }}
          />
        </svg>
        <div style={{
          position: "absolute", top: 0, left: 0, width: "100%", height: "100%",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        }}>
          <span style={{ fontSize: 32, fontWeight: 800, color: arcColor, lineHeight: 1 }}>{score}</span>
          <span style={{ fontSize: 12, color: "#6B7280" }}>/ 100</span>
        </div>
      </div>

      <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 2 }}>Security Score</div>
      <div style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 16 }}>Last 7 days</div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, textAlign: "left" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#DC2626", display: "inline-block" }} />
          <span style={{ color: "#6B7280", flex: 1 }}>Critical threats</span>
          <span style={{ fontWeight: 700 }}>{criticalCount}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#D97706", display: "inline-block" }} />
          <span style={{ color: "#6B7280", flex: 1 }}>High threats</span>
          <span style={{ fontWeight: 700 }}>{highCount}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span style={{ width: 10, height: 10, borderRadius: "50%", background: "#CA8A04", display: "inline-block" }} />
          <span style={{ color: "#6B7280", flex: 1 }}>Medium threats</span>
          <span style={{ fontWeight: 700 }}>{mediumCount}</span>
        </div>
      </div>
    </div>
  );
}
