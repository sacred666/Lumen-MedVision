#!/usr/bin/env python3
"""End-to-end smoke test against a running Lumen MedVision service."""

import argparse
import json
from pathlib import Path

import requests


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--output", type=Path, default=Path("smoke_test_result.json"))
    args = parser.parse_args()
    inference_root = Path(__file__).resolve().parent.parent
    session = requests.Session()

    health_response = session.get(f"{args.base_url}/api/health", timeout=10)
    health_response.raise_for_status()
    health = health_response.json()
    if health["status"] != "ready":
        raise RuntimeError(f"Inference service is not ready: {health}")

    reports = {"health": health, "tasks": {}}
    for task in ("isic", "busi"):
        image_path = sorted((inference_root / "samples" / task / "images").iterdir())[0]
        with image_path.open("rb") as handle:
            response = session.post(
                f"{args.base_url}/api/segment",
                data={"task": task, "threshold": "0.5"},
                files={"file": (image_path.name, handle, "image/png")},
                timeout=120,
            )
        if response.status_code != 200:
            raise RuntimeError(f"{task} API failed: {response.status_code} {response.text}")
        payload = response.json()
        if payload["metrics"]["foreground_pixels"] <= 0:
            raise RuntimeError(f"{task} API returned an empty mask")

        downloads = {}
        for kind, url in payload["urls"].items():
            result = session.get(f"{args.base_url}{url}", timeout=20)
            result.raise_for_status()
            if len(result.content) < 50:
                raise RuntimeError(f"{task}/{kind} download is unexpectedly small")
            downloads[kind] = len(result.content)
        reports["tasks"][task] = {
            "status": "PASS",
            "sample": image_path.name,
            "forward_ms": payload["metrics"]["forward_ms"],
            "foreground_pixels": payload["metrics"]["foreground_pixels"],
            "foreground_ratio": payload["metrics"]["foreground_ratio"],
            "strict_loaded_tensors": payload["metrics"]["strict_loaded_tensors"],
            "download_bytes": downloads,
        }
        print(f"{task}: PASS | {payload['metrics']['forward_ms']:.2f} ms | downloads={len(downloads)}")

    args.output.write_text(json.dumps(reports, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"SMOKE_TEST_PASS | report={args.output.resolve()}")


if __name__ == "__main__":
    main()
