#!/usr/bin/env bash
set -euo pipefail

WEB_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFERENCE_ROOT="$(cd "$WEB_ROOT/.." && pwd)"
PYTHON="$INFERENCE_ROOT/env/bin/python"

if [[ ! -x "$PYTHON" ]]; then
  echo "Missing inference environment: $PYTHON" >&2
  echo "Run bash $INFERENCE_ROOT/setup_remote.sh first." >&2
  exit 1
fi

cd "$WEB_ROOT"
exec "$PYTHON" -m uvicorn app:app --host "${HOST:-127.0.0.1}" --port "${PORT:-8000}"
