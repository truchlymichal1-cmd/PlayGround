#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

PORT="${PORT:-3000}"
PROJECT_DIR="$PROJECT_DIR" PORT="$PORT" export PROJECT_DIR PORT

mkdir -p "$PROJECT_DIR/dist"

/usr/bin/time -p npm install --no-audit --no-fund

# Package the existing static app as the built deployment directory.
/usr/bin/time -p rm -rf "$PROJECT_DIR/dist"
/usr/bin/time -p mkdir -p "$PROJECT_DIR/dist"
/usr/bin/time -p cp "$PROJECT_DIR/index.html" "$PROJECT_DIR/styles.css" "$PROJECT_DIR/game.js" "$PROJECT_DIR/dist/"

mkdir -p "${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
printf '{"project":"%s","directory":"%s"}\n' "$PROJECT_DIR" "$PROJECT_DIR/dist" > "${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}/deployment-output.json"

if command -v python3 >/dev/null 2>&1; then
  exec /usr/bin/time -p python3 -m http.server "$PORT" --directory "$PROJECT_DIR/dist" --bind 0.0.0.0
else
  exec /usr/bin/time -p npx --yes serve -l "tcp://0.0.0.0:$PORT" "$PROJECT_DIR/dist"
fi
