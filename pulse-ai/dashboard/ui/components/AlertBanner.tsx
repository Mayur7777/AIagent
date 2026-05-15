"use client";

import { useEffect, useRef, useState } from "react";

interface Alert {
  id: number;
  severity: string;
  subtype: string;
  provider: string;
  action: string;
  timestamp: string;
  visible: boolean;
}

function timeAgo(ts: string): string {
  const diff = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (diff < 10) return "just now";
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function severityStyle(severity: string): { bg: string; border: string; badge: string } {
  switch (severity) {
    case "CRITICAL":
      return { bg: "#FEE2E2", border: "#B91C1C", badge: "#B91C1C" };
    case "HIGH":
      return { bg: "#FEF3C7", border: "#D97706", badge: "#D97706" };
    default:
      return { bg: "#EFF6FF", border: "#2563EB", badge: "#2563EB" };
  }
}

export default function AlertBanner() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const esRef = useRef<EventSource | null>(null);
  const timerRefs = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const fetchUnread = () => {
    fetch("http://localhost:8081/api/threats/unread")
      .then((r) => r.json())
      .then((d) => setUnreadCount(d.count || 0))
      .catch(() => {});
  };

  const connect = () => {
    if (esRef.current) esRef.current.close();
    const es = new EventSource("http://localhost:8081/api/alerts/stream");
    esRef.current = es;

    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === "threat") {
          const alert: Alert = {
            id:        data.id,
            severity:  data.severity,
            subtype:   data.subtype || data.threatType || "UNKNOWN",
            provider:  data.provider || "unknown",
            action:    data.action || "LOG",
            timestamp: data.timestamp || new Date().toISOString(),
            visible:   true,
          };
          setAlerts((prev) => [alert, ...prev].slice(0, 5));
          setUnreadCount((c) => c + 1);

          // auto-dismiss after 6s (8s for CRITICAL)
          const delay = data.severity === "CRITICAL" ? 8000 : 6000;
          const t = setTimeout(() => dismissAlert(data.id), delay);
          timerRefs.current.set(data.id, t);
        }
      } catch {}
    };

    es.onerror = () => {
      es.close();
      setTimeout(connect, 3000);
    };
  };

  const dismissAlert = (id: number) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    const t = timerRefs.current.get(id);
    if (t) { clearTimeout(t); timerRefs.current.delete(id); }
  };

  const markAllRead = () => {
    fetch("http://localhost:8081/api/threats/mark-read", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ all: true }),
    })
      .then(() => setUnreadCount(0))
      .catch(() => {});
  };

  useEffect(() => {
    connect();
    fetchUnread();
    return () => {
      esRef.current?.close();
      timerRefs.current.forEach((t) => clearTimeout(t));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {/* Bell icon — rendered inline; parent can position */}
      <button
        onClick={markAllRead}
        style={{ position: "relative", background: "none", border: "none", cursor: "pointer", fontSize: 20 }}
        title="Mark all alerts read"
      >
        🔔
        {unreadCount > 0 && (
          <span style={{
            position: "absolute", top: -4, right: -4,
            background: "#DC2626", color: "#fff", borderRadius: "50%",
            fontSize: 10, fontWeight: 700, width: 16, height: 16,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* Floating alert stack */}
      <div style={{
        position: "fixed", top: 20, right: 20, zIndex: 9999,
        width: 380, display: "flex", flexDirection: "column", gap: 10,
      }}>
        {alerts.map((alert) => {
          const s = severityStyle(alert.severity);
          return (
            <div key={alert.id} style={{
              background:   s.bg,
              borderLeft:   `4px solid ${s.border}`,
              borderRadius: 8,
              padding:      "12px 14px",
              boxShadow:    "0 4px 12px rgba(0,0,0,0.15)",
              animation:    "slideIn 0.3s ease",
            }}>
              {/* Top row */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {alert.severity === "CRITICAL" && (
                    <span style={{
                      width: 8, height: 8, borderRadius: "50%",
                      background: "#DC2626",
                      display: "inline-block",
                      animation: "pulse 1.5s infinite",
                    }} />
                  )}
                  <span style={{
                    background: s.badge, color: "#fff",
                    borderRadius: 999, padding: "2px 8px", fontSize: 11, fontWeight: 700,
                  }}>
                    {alert.severity}
                  </span>
                </div>
                <button
                  onClick={() => dismissAlert(alert.id)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: "#6B7280", fontSize: 16, lineHeight: 1 }}
                >
                  ×
                </button>
              </div>

              {/* Middle row */}
              <div style={{ marginBottom: 6 }}>
                <div style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 14 }}>{alert.subtype}</div>
                <div style={{ fontSize: 12, color: "#374151" }}>
                  Detected in <strong>{alert.provider}</strong> request — <strong>{alert.action}</strong>
                </div>
              </div>

              {/* Bottom row */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 11, color: "#6B7280" }}>{timeAgo(alert.timestamp)}</span>
                <button
                  onClick={() => document.getElementById("threat-table")?.scrollIntoView({ behavior: "smooth" })}
                  style={{ background: "none", border: "none", cursor: "pointer", color: "#7C3AED", fontSize: 11, fontWeight: 600 }}
                >
                  View in dashboard →
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <style>{`
        @keyframes slideIn {
          from { transform: translateX(120%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.3; }
        }
      `}</style>
    </>
  );
}
