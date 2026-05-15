#!/bin/bash

echo ""
echo "Starting Pulse AI..."
echo ""

# Kill anything on our ports
lsof -ti:8080 | xargs kill -9 2>/dev/null
lsof -ti:8081 | xargs kill -9 2>/dev/null
lsof -ti:3000 | xargs kill -9 2>/dev/null

sleep 1

# Load env
if [ -f .env ]; then
  export $(cat .env | grep -v '^#' | xargs)
fi

# Clear old alert file
rm -f /tmp/pulse-alert.json

# Start proxy
echo "▶ Starting proxy on :8080..."
node proxy/index.js &
PROXY_PID=$!
sleep 2

# Verify proxy started
if ! lsof -i:8080 > /dev/null 2>&1; then
  echo "❌ Proxy failed to start. Check proxy/index.js for errors."
  exit 1
fi
echo "✅ Proxy running"

# Start dashboard API
echo "▶ Starting dashboard API on :8081..."
node dashboard/api.js &
API_PID=$!
sleep 1

if ! lsof -i:8081 > /dev/null 2>&1; then
  echo "❌ Dashboard API failed to start."
  exit 1
fi
echo "✅ Dashboard API running"

# Start Next.js
echo "▶ Starting dashboard UI on :3000..."
cd dashboard/ui && npm run dev -- --port 3000 &
UI_PID=$!
cd ../..
sleep 4

echo ""
echo "══════════════════════════════════════"
echo "  ✅ Pulse AI is running"
echo "══════════════════════════════════════"
echo "  Proxy:     http://localhost:8080"
echo "  API:       http://localhost:8081"
echo "  Dashboard: http://localhost:3000"
echo "══════════════════════════════════════"
echo ""
echo "  Test it: node tests/test-proxy.js"
echo "  Stop:    Ctrl+C"
echo ""

trap "echo 'Stopping Pulse AI...';
      kill $PROXY_PID $API_PID $UI_PID 2>/dev/null;
      rm -f /tmp/pulse-alert.json;
      exit 0" INT

wait
