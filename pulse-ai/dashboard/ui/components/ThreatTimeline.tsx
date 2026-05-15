"use client";

import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, Area, AreaChart, ResponsiveContainer,
} from "recharts";

interface DataPoint {
  hour: string;
  count: number;
  critical: number;
  high: number;
}

interface Props {
  data: DataPoint[];
  loading: boolean;
}

export default function ThreatTimeline({ data, loading }: Props) {
  if (loading) {
    return (
      <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 24 }}>
        <div style={{ height: 16, background: "#E5E7EB", borderRadius: 4, width: "40%", marginBottom: 8, animation: "skeletonPulse 1.5s infinite" }} />
        <div style={{ height: 220, background: "#E5E7EB", borderRadius: 8, animation: "skeletonPulse 1.5s infinite" }} />
        <style>{`@keyframes skeletonPulse{0%,100%{opacity:1}50%{opacity:0.5}}`}</style>
      </div>
    );
  }

  const allZero = data.every((d) => d.count === 0);
  const showEvery = Math.ceil(data.length / 6);

  return (
    <div style={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 12, padding: 24 }}>
      <div style={{ marginBottom: 4, fontWeight: 700, fontSize: 16 }}>Threats — Last 24 Hours</div>
      <div style={{ marginBottom: 16, fontSize: 12, color: "#9CA3AF" }}>Updates every 15 seconds</div>

      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="totalGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%"  stopColor="#7C3AED" stopOpacity={0.15} />
              <stop offset="95%" stopColor="#7C3AED" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
          <XAxis
            dataKey="hour"
            tick={{ fontSize: 11, fill: "#9CA3AF" }}
            tickFormatter={(v, i) => (i % showEvery === 0 ? v : "")}
          />
          <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} allowDecimals={false} />
          <Tooltip
            contentStyle={{ background: "#fff", border: "1px solid #E5E7EB", borderRadius: 8, boxShadow: "0 2px 8px rgba(0,0,0,0.1)" }}
            formatter={(val, name) => [val, name]}
            labelFormatter={(l) => `Hour: ${l}`}
          />
          <Legend />
          <Area
            type="monotone" dataKey="count" name="Total threats"
            stroke="#7C3AED" strokeWidth={2} fill="url(#totalGrad)"
          />
          <Line
            type="monotone" dataKey="critical" name="Critical"
            stroke="#DC2626" strokeWidth={2} strokeDasharray="5 3" dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>

      {allZero && (
        <div style={{ textAlign: "center", marginTop: -140, pointerEvents: "none", color: "#16A34A", fontWeight: 600, fontSize: 14 }}>
          No threats in last 24 hours ✓
        </div>
      )}
    </div>
  );
}
