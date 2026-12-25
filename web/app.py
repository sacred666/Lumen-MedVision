#!/usr/bin/env python3
"""FastAPI service for the Lumen MedVision UG-SSM demonstration."""

import json
import logging
import os
import re
import sys
import threading
import time
import uuid
from io import BytesIO
from pathlib import Path

import numpy as np
import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError

WEB_ROOT = Path(__file__).resolve().parent
_parent = WEB_ROOT.parent
# 兼容远程 UGSSM_Inference/web 与本地 inference/+web/ 并列目录两种部署形态
INFERENCE_ROOT = _parent if (_parent / "infer.py").is_file() else (_parent / "inference")
if str(INFERENCE_ROOT) not in sys.path:
    sys.path.insert(0, str(INFERENCE_ROOT))

from infer import IMAGE_EXTENSIONS, TASKS, load_model, preprocess, save_outputs


logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
logger = logging.getLogger("ugssm-web")

STATIC_ROOT = WEB_ROOT / "static"
RUN_ROOT = Path(os.getenv("UGSSM_RUN_ROOT", INFERENCE_ROOT / "web_runs")).resolve()
RUN_ROOT.mkdir(parents=True, exist_ok=True)
MAX_UPLOAD_BYTES = 10 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 40_000_000

app = FastAPI(
    title="Lumen MedVision API",
    description="UG-SSM downstream VM-UNet medical image segmentation demo",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ModelRegistry:
    """Lazily load each task once and serialize GPU access for predictable demos."""

    def __init__(self):
        self._models = {}
        self._lock = threading.Lock()

    def loaded(self, task):
        return task in self._models

    @torch.no_grad()
    def predict(self, task, tensor):
        with self._lock:
            if task not in self._models:
                logger.info("Loading %s checkpoint and verifying SHA256", task)
                self._models[task] = load_model(task, INFERENCE_ROOT)
                logger.info("%s checkpoint strict load completed", task)
            model, _, checkpoint_sha, tensor_count = self._models[task]
            device = torch.device("cuda:0")
            tensor = tensor.to(device)
            torch.cuda.synchronize()
            started = time.perf_counter()
            logits = model(tensor)
            probability = torch.sigmoid(logits)
            torch.cuda.synchronize()
            forward_ms = (time.perf_counter() - started) * 1000.0

            if tuple(logits.shape) != (1, 1, 256, 256):
                raise RuntimeError(f"Unexpected output shape: {tuple(logits.shape)}")
            if not torch.isfinite(probability).all().item():
                raise RuntimeError("Model produced non-finite probabilities")
            probability_np = probability[0, 0].float().cpu().numpy()
            return probability_np, forward_ms, checkpoint_sha, tensor_count


registry = ModelRegistry()


def execute_segmentation(task, threshold, upload_path, output_root):
    image, tensor = preprocess(upload_path)
    probability, forward_ms, checkpoint_sha, tensor_count = registry.predict(task, tensor)
    binary = probability >= threshold
    save_outputs(image, probability, binary, "result", output_root)

    record = {
        "status": "PASS",
        "task": task,
        "threshold": threshold,
        "forward_ms": float(forward_ms),
        "foreground_pixels": int(binary.sum()),
        "foreground_ratio": float(binary.mean()),
        "probability_mean": float(probability.mean()),
        "probability_min": float(probability.min()),
        "probability_max": float(probability.max()),
        "output_shape": [1, 1, 256, 256],
        "checkpoint_sha256": checkpoint_sha,
        "strict_loaded_tensors": tensor_count,
        "device": torch.cuda.get_device_name(0),
        "torch_version": torch.__version__,
        "cuda_version": torch.version.cuda,
        "precision": "FP32",
    }
    with (output_root / "summary.json").open("w", encoding="utf-8") as handle:
        json.dump(record, handle, ensure_ascii=False, indent=2)
    return record


@app.get("/api/health")
def health():
    cuda_available = torch.cuda.is_available()
    weights = {
        task: (INFERENCE_ROOT / "weights" / config["weight"]).is_file()
        for task, config in TASKS.items()
    }
    ready = cuda_available and all(weights.values())
    vram_gb = (
        round(torch.cuda.get_device_properties(0).total_memory / (1024 ** 3), 1)
        if cuda_available
        else None
    )
    return {
        "status": "ready" if ready else "unavailable",
        "cuda": cuda_available,
        "device": torch.cuda.get_device_name(0) if cuda_available else "CUDA unavailable",
        "vram_gb": vram_gb,
        "torch_version": torch.__version__,
        "cuda_version": torch.version.cuda,
        "weights": weights,
        "models_loaded": {task: registry.loaded(task) for task in TASKS},
    }


@app.post("/api/models/load")
async def load_model_endpoint(task: str = Form(...)):
    """按需预加载指定任务的下游分割权重至 CUDA 显存。"""
    if task not in TASKS:
        raise HTTPException(status_code=400, detail="task 必须为 isic 或 busi")
    if not torch.cuda.is_available():
        raise HTTPException(status_code=503, detail="CUDA 不可用；请在具备 GPU 的环境启动服务")

    def _ensure():
        with registry._lock:
            if task not in registry._models:
                logger.info("Preloading %s checkpoint", task)
                registry._models[task] = load_model(task, INFERENCE_ROOT)
        return registry.loaded(task)

    loaded = await run_in_threadpool(_ensure)
    return {"task": task, "loaded": loaded}


@app.get("/api/models")
def models():
    return {
        "isic": {
            "dataset": "ISIC 2017",
            "pretrain": "PAD-UFES-20",
            "validation_global_dice": 0.905708,
            "best_epoch": 54,
            "checkpoint_sha256": TASKS["isic"]["sha256"],
        },
        "busi": {
            "dataset": "BUSI",
            "pretrain": "BUS-BRA",
            "validation_global_dice": 0.828452,
            "best_epoch": 97,
            "checkpoint_sha256": TASKS["busi"]["sha256"],
        },
    }


@app.post("/api/segment")
async def segment(
    file: UploadFile = File(...),
    task: str = Form(...),
    threshold: float = Form(0.5),
):
    if task not in TASKS:
        raise HTTPException(status_code=400, detail="task 必须为 isic 或 busi")
    if not 0.0 <= threshold <= 1.0:
        raise HTTPException(status_code=400, detail="threshold 必须位于 0 与 1 之间")
    if not torch.cuda.is_available():
        raise HTTPException(status_code=503, detail="CUDA 不可用；请在 RTX 3060 远程环境启动服务")

    original_name = Path(file.filename or "upload.png").name
    extension = Path(original_name).suffix.lower()
    if extension not in IMAGE_EXTENSIONS:
        raise HTTPException(status_code=415, detail="不支持的文件格式")
    content = await file.read(MAX_UPLOAD_BYTES + 1)
    await file.close()
    if not content:
        raise HTTPException(status_code=400, detail="上传文件为空")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="文件超过 10 MB 限制")
    try:
        with Image.open(BytesIO(content)) as probe:
            width, height = probe.size
            if min(width, height) < 16 or max(width, height) > 10000:
                raise HTTPException(status_code=400, detail="影像尺寸须为 16–10000 像素")
            probe.verify()
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=400, detail="无法读取有效医学影像") from error

    run_id = uuid.uuid4().hex
    output_root = RUN_ROOT / run_id
    output_root.mkdir(parents=True, exist_ok=False)
    upload_path = output_root / f"upload{extension}"
    upload_path.write_bytes(content)
    try:
        record = await run_in_threadpool(execute_segmentation, task, threshold, upload_path, output_root)
    except Exception as error:
        logger.exception("Segmentation failed for run %s", run_id)
        raise HTTPException(status_code=500, detail="模型推理失败，请检查服务端日志") from error
    finally:
        upload_path.unlink(missing_ok=True)

    logger.info(
        "run=%s task=%s forward=%.2fms foreground=%.4f%%",
        run_id, task, record["forward_ms"], record["foreground_ratio"] * 100,
    )
    return {
        "result_id": run_id,
        "task": task,
        "sample_name": original_name,
        "metrics": record,
        "urls": {
            kind: f"/api/results/{run_id}/{kind}"
            for kind in ("original", "overlay", "mask", "probability", "npy", "summary")
        },
    }


RESULT_FILES = {
    "original": ("original/result.png", "image/png"),
    "overlay": ("overlay/result.png", "image/png"),
    "mask": ("masks/result.png", "image/png"),
    "probability": ("probability/result.png", "image/png"),
    "npy": ("probability_npy/result.npy", "application/octet-stream"),
    "summary": ("summary.json", "application/json"),
}


@app.get("/api/results/{run_id}/{kind}")
def result_file(run_id: str, kind: str):
    if not re.fullmatch(r"[a-f0-9]{32}", run_id) or kind not in RESULT_FILES:
        raise HTTPException(status_code=404, detail="结果不存在")
    relative_path, media_type = RESULT_FILES[kind]
    path = RUN_ROOT / run_id / relative_path
    if not path.is_file():
        raise HTTPException(status_code=404, detail="结果不存在或已清理")
    return FileResponse(path, media_type=media_type)


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(STATIC_ROOT / "index.html", headers={"Cache-Control": "no-store"})


class FrontendStaticFiles(StaticFiles):
    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        if Path(path).suffix in {".html", ".css", ".js"}:
            response.headers["Cache-Control"] = "no-store"
        return response


app.mount("/assets", FrontendStaticFiles(directory=STATIC_ROOT / "assets"), name="assets")
app.mount("/static", FrontendStaticFiles(directory=STATIC_ROOT), name="static")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    raise HTTPException(status_code=204)
