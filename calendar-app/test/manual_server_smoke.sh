#!/usr/bin/env bash
# Manual smoke test for browser mode (server.js).
# Not a substitute for proper tests — just a quick sanity check during development.
#
# Usage: bash test/manual_server_smoke.sh

set -euo pipefail

PORT=3099  # avoid colliding with a running dev server
BASE="http://localhost:$PORT"
PASS=0
FAIL=0

cleanup() { kill "$SERVER_PID" 2>/dev/null; wait "$SERVER_PID" 2>/dev/null || true; }

# Start server in background
node server.js --port "$PORT" --headless &
SERVER_PID=$!
trap cleanup EXIT
sleep 1

check() {
  local label="$1" expected="$2" actual="$3"
  if [[ "$actual" == *"$expected"* ]]; then
    echo "  PASS  $label"
    ((PASS++))
  else
    echo "  FAIL  $label (expected '$expected', got '$actual')"
    ((FAIL++))
  fi
}

echo "=== Browser mode smoke test (port $PORT) ==="
echo ""

# Static files
status=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/")
check "GET / (index.html)" "200" "$status"

status=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/js/app.js")
check "GET /js/app.js" "200" "$status"

status=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/css/main.css")
check "GET /css/main.css" "200" "$status"

status=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/js/http-backend.js")
check "GET /js/http-backend.js" "200" "$status"

# API endpoints
platform=$(curl -s "$BASE/api/platform")
check "GET /api/platform" "linux" "$platform"

config=$(curl -s "$BASE/api/config")
check "GET /api/config (is JSON)" "data_dir" "$config"

settings=$(curl -s "$BASE/api/file?path=settings.json")
check "GET /api/file (settings.json)" "week_start_day" "$settings"

extensions=$(curl -s "$BASE/api/extensions")
check "GET /api/extensions (has entries)" "undo" "$extensions"

# First extension serves
status=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/js/extensions/undo.js")
check "GET extension file" "200" "$status"

# Path traversal blocked
status=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/api/file?path=../../etc/passwd")
check "Path traversal → 403" "403" "$status"

# SSE endpoint responds
sse=$(timeout 1 curl -s -N "$BASE/api/events" 2>/dev/null || true)
check "GET /api/events (SSE)" ":ok" "$sse"

# Log endpoint
status=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/log" -d "smoke test line")
check "POST /api/log" "200" "$status"

echo ""
echo "Results: $PASS passed, $FAIL failed"
[[ "$FAIL" -eq 0 ]] && exit 0 || exit 1
