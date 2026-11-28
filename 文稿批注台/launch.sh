#!/bin/bash
set -eu
BASE="$(cd -- "$(dirname -- "$0")" && pwd)"
RUNTIME="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
if [ ! -x "$RUNTIME" ]; then RUNTIME="/usr/bin/python3"; fi
mkdir -p "$BASE/批注数据"
ADDRESS="$BASE/批注数据/.地址.json"
PORT=18132
if [ -f "$ADDRESS" ]; then
  URL="$("$RUNTIME" -c 'import json,sys; print(json.load(open(sys.argv[1]))["url"])' "$ADDRESS" 2>/dev/null || true)"
  if [ -n "$URL" ]; then
    HEALTH="$(/usr/bin/curl -fsS --max-time 1 "$URL/api/health" 2>/dev/null || true)"
    case "$HEALTH" in *local-manuscript-comments*)
      if [ "${MANUSCRIPT_NO_BROWSER:-0}" != "1" ]; then /usr/bin/open "$URL"; fi
      exit 0;;
    esac
    PORT="$("$RUNTIME" -c 'import sys,urllib.parse; u=urllib.parse.urlsplit(sys.argv[1]); print(u.port if u.hostname=="127.0.0.1" and u.port else 18132)' "$URL" 2>/dev/null || echo 18132)"
  fi
fi
if [ "${MANUSCRIPT_NO_BROWSER:-0}" = "1" ]; then
  exec "$RUNTIME" "$BASE/server.py" --port "$PORT" >>"$BASE/批注数据/运行日志.txt" 2>&1
else
  exec "$RUNTIME" "$BASE/server.py" --port "$PORT" --open-browser >>"$BASE/批注数据/运行日志.txt" 2>&1
fi
