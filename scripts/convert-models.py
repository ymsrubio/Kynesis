# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = [
#   "ultralytics==8.4.230",
#   "onnx==1.23.2",
# ]
# ///
"""Download the you-only-cube-once weights from Hugging Face and export them to ONNX for the browser.

Run with `npm run models:convert` (needs uv). Writes public/models/cube-pose.onnx and cube-box.onnx,
which git ignores. The weights are MIT (joongpa/you-only-cube-once); ADR 0004 explains the choice.
"""

import hashlib
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path

REPO = "joongpa/you-only-cube-once"
REVISION = "8d0078a7308dba553e3172d4f27bedcf042b1d90"  # pinned so the weights cannot change under us

# file on Hugging Face, its sha256, the ONNX name we write, the square input size we export at
MODELS = [
    # pose model: finds corners, grid junctions and colored stickers; trained at 288 px
    ("best.pt", "304fa78e178b548fd35c1ab0d60ce3c621d0cf6e91439baae29f1d31c0c11dfc", "cube-pose.onnx", 288),
    # box model: finds the whole cube in the full frame
    ("500ExamplesWeights.pt", "180bb6f14b150556bfca421cd3241a5862fcce7ba074cb01c2a1c8f277147627", "cube-box.onnx", 640),
]

OUT = Path(__file__).resolve().parent.parent / "public" / "models"


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    from ultralytics import YOLO

    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, expected, onnx_name, size in MODELS:
            pt = Path(tmp) / name
            url = f"https://huggingface.co/{REPO}/resolve/{REVISION}/{name}"
            print(f"Downloading {url}")
            urllib.request.urlretrieve(url, pt)
            actual = sha256(pt)
            if actual != expected:
                sys.exit(f"{name}: sha256 {actual} does not match the pinned {expected}")
            exported = Path(YOLO(str(pt)).export(format="onnx", imgsz=size, simplify=False, dynamic=False))
            shutil.move(exported, OUT / onnx_name)
            print(f"Wrote {OUT / onnx_name} ({(OUT / onnx_name).stat().st_size} bytes)")


if __name__ == "__main__":
    main()
