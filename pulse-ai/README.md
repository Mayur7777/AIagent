# Pulse AI — Local AI Security Monitor

Intercepts all AI API traffic locally.
Detects secrets, PII, and injection attacks.
Shows live alerts directly in the dashboard.
Zero cloud. Zero data stored. Zero configuration.

## Install

  cd pulse-ai
  cd proxy && npm install && cd ..
  cd dashboard && npm install && cd ..
  cd dashboard/ui && npm install && cd ../..

## Start

  bash dev.sh

## Test

  node tests/test-proxy.js

## Open Dashboard

  http://localhost:3000

## Route your AI tools through the proxy

**Any terminal app (Cursor, scripts):**

  export HTTP_PROXY=http://localhost:8080
  export HTTPS_PROXY=http://localhost:8080
  Then launch your tool from that terminal.

**Python openai library:**

  import openai, httpx
  client = openai.OpenAI(
    http_client=httpx.Client(
      proxies="http://localhost:8080",
      verify=False
    )
  )

**Node.js:**

  Set HTTP_PROXY environment variable
  or use https-proxy-agent in your code.

## What alerts look like

When a threat is detected the dashboard shows
a popup banner in the top right corner.

CRITICAL threats: red banner, auto-dismisses in 8 seconds
HIGH threats: amber banner, auto-dismisses in 6 seconds

No Slack needed. No email needed. No configuration needed.
Alerts appear automatically in the dashboard.

## Privacy

Prompt content is never stored in the database.
Only threat metadata is saved:
type, severity, provider, timestamp.
