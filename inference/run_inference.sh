#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON="$ROOT/env/bin/python"
export CUDA_VISIBLE_DEVICES=0

"$PYTHON" "$ROOT/infer.py" \
  --task isic \
  --input "$ROOT/samples/isic/images" \
  --output "$ROOT/outputs/isic"

"$PYTHON" "$ROOT/infer.py" \
  --task busi \
  --input "$ROOT/samples/busi/images" \
  --output "$ROOT/outputs/busi"
