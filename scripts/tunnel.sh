#!/bin/bash
# Start ngrok v3 tunnel for Expo dev client
# Usage: ./scripts/tunnel.sh [port]
# Requires: NGROK_AUTHTOKEN env var or ngrok config

PORT=${1:-8081}
NGROK=/tmp/ngrok

if [ ! -f "$NGROK" ]; then
  echo "Error: ngrok not found at $NGROK"
  echo "Run this first to install:"
  echo '  node -e "...(see README)"'
  exit 1
fi

# Check auth token
if [ -z "$NGROK_AUTHTOKEN" ] && ! $NGROK config check >/dev/null 2>&1; then
  echo "Error: No ngrok auth token configured."
  echo ""
  echo "1. Sign up free at https://dashboard.ngrok.com/signup"
  echo "2. Copy your authtoken from https://dashboard.ngrok.com/get-started/your-authtoken"
  echo "3. Run: /tmp/ngrok config add-authtoken YOUR_TOKEN"
  echo "   Or set: export NGROK_AUTHTOKEN=YOUR_TOKEN"
  exit 1
fi

echo "Starting ngrok tunnel on port $PORT..."
$NGROK http $PORT --log=stdout
