#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV="$ROOT/env"
PYTHON="$ENV/bin/python"

if [[ ! -x "$PYTHON" ]]; then
  conda create -y -p "$ENV" python=3.10
fi

"$PYTHON" -m pip install --upgrade pip setuptools wheel
"$PYTHON" -m pip install torch==2.2.2 torchvision==0.17.2 --index-url https://download.pytorch.org/whl/cu121
"$PYTHON" -m pip install -r "$ROOT/requirements.txt"

# Use the official prebuilt wheel: CPython 3.10 + Torch 2.2 + CUDA 12 + cxx11abiFALSE.
# Do not set MAMBA_FORCE_BUILD: the PyPI source archive used in this environment lacks
# csrc/selective_scan/selective_scan.cpp. causal-conv1d is not used by this model.
WHEEL_NAME="mamba_ssm-2.2.4+cu12torch2.2cxx11abiFALSE-cp310-cp310-linux_x86_64.whl"
WHEEL="$ROOT/$WHEEL_NAME"
WHEEL_URL="https://github.com/state-spaces/mamba/releases/download/v2.2.4/mamba_ssm-2.2.4%2Bcu12torch2.2cxx11abiFALSE-cp310-cp310-linux_x86_64.whl"
if [[ ! -f "$WHEEL" ]]; then
  echo "Downloading official mamba-ssm wheel. If GitHub DNS is unavailable, upload the wheel to $WHEEL"
  curl -fL --retry 3 "$WHEEL_URL" -o "$WHEEL"
fi
echo "2996c7acc70838bdc4c5947beb1a3ee8e1b35cc3f4ebfeb4f9e8f71de9499780  $WHEEL" | sha256sum -c -
"$PYTHON" -m pip install "$WHEEL" --no-deps

CUDA_VISIBLE_DEVICES=0 "$PYTHON" - <<'PY'
import numpy
import torch
import torchvision
import timm
import mamba_ssm
from PIL import Image
assert torch.cuda.is_available(), "CUDA is not available"
print("torch:", torch.__version__)
print("torchvision:", torchvision.__version__)
print("timm:", timm.__version__)
print("mamba-ssm:", mamba_ssm.__version__)
print("numpy:", numpy.__version__)
print("Pillow:", Image.__version__)
print("GPU:", torch.cuda.get_device_name(0))
print("CUDA runtime:", torch.version.cuda)
PY
