#!/usr/bin/env python3
"""UG-SSM downstream VM-UNet single-task batch inference (CUDA FP32 only)."""

import argparse
import gc
import hashlib
import json
import time
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torchvision.transforms import functional as TF

from models.vmunet_segmentation import VMUNetSegmentation


TASKS = {
    "isic": {
        "weight": "isic_best_dice.pt",
        "sha256": "60af38437a5dfe88c1d6e83da40b5b6e8d69270a28a505ce74782a00fe1a7f82",
    },
    "busi": {
        "weight": "busi_best_dice.pt",
        "sha256": "c516b1c9d3f463532dc3657a528bf86505c7bc8c63504ba9a8b8dd7036a06f0a",
    },
}
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".webp"}


def sha256_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(8 * 1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def preprocess(image_path):
    with Image.open(image_path) as source:
        image = source.convert("RGB").resize((256, 256), Image.Resampling.BILINEAR)
    tensor = TF.to_tensor(image)
    # Exact reproduction convention: one joint mean over C, H and W; no std division.
    tensor = tensor - tensor.mean(dim=(0, 1, 2), keepdim=True)
    return image, tensor.unsqueeze(0).float()


def load_model(task, project_root):
    weight_path = project_root / "weights" / TASKS[task]["weight"]
    actual_sha = sha256_file(weight_path)
    expected_sha = TASKS[task]["sha256"]
    if actual_sha != expected_sha:
        raise RuntimeError(f"Checkpoint SHA256 mismatch: {actual_sha} != {expected_sha}")

    payload = torch.load(weight_path, map_location="cpu")
    state_dict = payload.get("model", payload) if isinstance(payload, dict) else payload
    if not isinstance(state_dict, dict):
        raise TypeError("Checkpoint does not contain a model state dictionary")
    if state_dict and all(key.startswith("module.") for key in state_dict):
        state_dict = {key[7:]: value for key, value in state_dict.items()}

    model = VMUNetSegmentation()
    model.load_state_dict(state_dict, strict=True)
    tensor_count = len(state_dict)
    del payload, state_dict
    gc.collect()
    model.eval().cuda()
    return model, weight_path, actual_sha, tensor_count


def save_outputs(image, probability, binary, stem, output_root):
    for folder in ("original", "probability", "masks", "overlay", "probability_npy"):
        (output_root / folder).mkdir(parents=True, exist_ok=True)

    image.save(output_root / "original" / f"{stem}.png")
    probability_u8 = np.rint(np.clip(probability, 0.0, 1.0) * 255.0).astype(np.uint8)
    Image.fromarray(probability_u8, mode="L").save(output_root / "probability" / f"{stem}.png")
    Image.fromarray((binary.astype(np.uint8) * 255), mode="L").save(
        output_root / "masks" / f"{stem}.png"
    )
    np.save(output_root / "probability_npy" / f"{stem}.npy", probability.astype(np.float32))

    base = np.asarray(image, dtype=np.float32)
    red = np.array([255.0, 0.0, 0.0], dtype=np.float32)
    alpha = (binary[..., None].astype(np.float32) * 0.45)
    overlay = np.rint(base * (1.0 - alpha) + red * alpha).clip(0, 255).astype(np.uint8)
    Image.fromarray(overlay, mode="RGB").save(output_root / "overlay" / f"{stem}.png")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--task", choices=sorted(TASKS), required=True)
    parser.add_argument("--input", type=Path, required=True, help="Image file or directory")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--threshold", type=float, default=0.5)
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()

    if not torch.cuda.is_available():
        raise RuntimeError("CUDA GPU required: this model has no CPU selective-scan fallback")
    if not 0.0 <= args.threshold <= 1.0:
        raise ValueError("threshold must be in [0, 1]")

    project_root = Path(__file__).resolve().parent
    if args.input.is_dir():
        images = sorted(path for path in args.input.iterdir() if path.suffix.lower() in IMAGE_EXTENSIONS)
    else:
        images = [args.input]
    if args.limit is not None:
        images = images[: args.limit]
    if not images:
        raise RuntimeError(f"No supported images found at {args.input}")

    torch.set_num_threads(1)
    model, weight_path, checkpoint_sha, tensor_count = load_model(args.task, project_root)
    device = torch.device("cuda:0")
    torch.cuda.reset_peak_memory_stats()
    records = []

    for index, image_path in enumerate(images, start=1):
        image, tensor = preprocess(image_path)
        tensor = tensor.to(device)
        torch.cuda.synchronize()
        started = time.perf_counter()
        with torch.no_grad():
            logits = model(tensor)
            probability = torch.sigmoid(logits)
        torch.cuda.synchronize()
        elapsed_ms = (time.perf_counter() - started) * 1000.0

        if tuple(logits.shape) != (1, 1, 256, 256):
            raise RuntimeError(f"Unexpected output shape: {tuple(logits.shape)}")
        if not torch.isfinite(probability).all().item():
            raise RuntimeError(f"Non-finite probability for {image_path}")

        probability_np = probability[0, 0].float().cpu().numpy()
        binary_np = probability_np >= args.threshold
        stem = image_path.stem
        save_outputs(image, probability_np, binary_np, stem, args.output)
        record = {
            "index": index,
            "sample_id": stem,
            "input": str(image_path),
            "output_shape": list(logits.shape),
            "threshold": args.threshold,
            "probability_min": float(probability_np.min()),
            "probability_max": float(probability_np.max()),
            "probability_mean": float(probability_np.mean()),
            "foreground_pixels": int(binary_np.sum()),
            "foreground_ratio": float(binary_np.mean()),
            "forward_ms": elapsed_ms,
        }
        records.append(record)
        print(
            f"[{index:02d}/{len(images):02d}] {stem} | {elapsed_ms:.2f} ms | "
            f"foreground={record['foreground_pixels']} | p=[{record['probability_min']:.5f}, "
            f"{record['probability_max']:.5f}]",
            flush=True,
        )

    summary = {
        "status": "PASS",
        "task": args.task,
        "checkpoint": str(weight_path),
        "checkpoint_sha256": checkpoint_sha,
        "strict_loaded_tensors": tensor_count,
        "device": torch.cuda.get_device_name(0),
        "torch_version": torch.__version__,
        "cuda_version": torch.version.cuda,
        "precision": "FP32",
        "image_count": len(records),
        "mean_forward_ms": float(np.mean([item["forward_ms"] for item in records])),
        "peak_allocated_mib": torch.cuda.max_memory_allocated() / (1024 ** 2),
        "peak_reserved_mib": torch.cuda.max_memory_reserved() / (1024 ** 2),
        "records": records,
    }
    args.output.mkdir(parents=True, exist_ok=True)
    with (args.output / "summary.json").open("w", encoding="utf-8") as handle:
        json.dump(summary, handle, ensure_ascii=False, indent=2)
    print(json.dumps({key: value for key, value in summary.items() if key != "records"}, indent=2))


if __name__ == "__main__":
    main()
