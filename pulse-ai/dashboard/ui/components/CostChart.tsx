"use client";

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";

interface DailyPoint { date: string; cost: number; }
interface ProviderRow { name: string; calls: number; cost: number; threats: number; lastSeen: string; }

interface Props {
  dailyTrend: DailyPoint[];
  byProvider: ProviderRow[];
  loading: boolean;
}

function timeAgo(ts: string): string {
  if (!ts) return "—";
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

function providerDot(p: string) {
  const map: Record<string, string> = { openai: "#16A34A", anthropic: "#7C3AED", google: "#2563EB" };
  return <span style={{ width: 8, height: 8, borderRadius: "50%", background: map[p] || "#6B7280", display: "inline-block", marginRight: 6 }} />;
}

export default function CostChart({ dailyTrend, byProvider, loading }: Props) {
  const last7 = dailyTrend.slice(-7);
  const allZero = last7.every((d) => d.cost === 0);

  if (loading) {
    return (
      <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 24 }}>
        <div style={{ height: 16, background: "#E5E7EB", borderRadius: 4, width: "40%", marginBottom: 8, animation: "skeletonPulse 1.5s infinite" }} />
        <div style={{ height: 180, background: "#E5E7EB", borderRadius: 8, marginBottom: 16, animation: "skeletonPulse 1.5s infinite" }} />
        <div style={{ height: 80, background: "#E5E7EB", borderRadius: 8, animation: "skeletonPulse 1.5s infinite" }} />
        <style>{`@keyframes skeletonPulse{0%,100%{opacity:1}50%{opacity:0.5}}`}</style>
      </div>
    );
  }

  return (
    <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 24 }}>
      <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16 }}>AI Spend Tracking</div>

      {/* Bar chart */}
      <div style={{ marginBottom: 24, position: "relative" }}>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={last7} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#9CA3AF" }} tickFormatter={(v) => v.slice(5)} />
            <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} tickFormatter={(v) => `$${v.toFixed(2)}`} />
            <Tooltip
              contentStyle={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 8 }}
              formatter={(val) => [`$${Number(val).toFixed(4)}`, "Cost"]}
            />
            <Bar dataKey="cost" fill="#7C3AED" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
        {allZero && (
          <div style={{
            position: "absolute", top: "50%", left: "50%", transform: "translate(-50%,-50%)",
            color: "#9CA3AF", fontSize: 13, pointerEvents: "none",
          }}>
            No AI spend tracked yet
          </div>
        )}
      </div>

      {/* Provider table */}
      {byProvider.length === 0 ? (
        <div style={{ textAlign: "center", padding: "20px 0", color: "#9CA3AF", fontSize: 13 }}>
          No AI providers detected yet
        </div>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: "#F9FAFB", textAlign: "left" }}>
              {["Provider", "Calls", "Cost", "Threats", "Last Used"].map((h) => (
                <th key={h} style={{ padding: "8px 12px", color: "#6B7280", fontWeight: 600, fontSize: 12, textTransform: "uppercase" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {byProvider.map((p, i) => (
              <tr key={p.name} style={{ background: i % 2 === 0 ? "#fff" : "#F9FAFB" }}>
                <td style={{ padding: "8px 12px" }}>{providerDot(p.name)}{p.name}</td>
                <td style={{ padding: "8px 12px" }}>{p.calls}</td>
                <td style={{ padding: "8px 12px" }}>${p.cost.toFixed(4)}</td>
                <td style={{ padding: "8px 12px", color: p.threats > 0 ? "#DC2626" : "#6B7280", fontWeight: p.threats > 0 ? 700 : 400 }}>{p.threats}</td>
                <td style={{ padding: "8px 12px", color: "#6B7280" }}>{timeAgo(p.lastSeen)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
