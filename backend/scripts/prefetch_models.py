"""Pre-download DuckerPII ONNX INT8 artifacts for Vercel Function bundling."""

import os
import shutil
import sys
from pathlib import Path

from huggingface_hub import hf_hub_download

HF_REPO_ID = "DuckerMaster/DuckerPII-Thai-Base"
HF_REVISION = "fccf4757e95b7b08fa874c29d30f7ce482a2a8ba"
FILES = {
    "onnx/model_int8.onnx": "model_int8.onnx",
    "tokenizer.json": "tokenizer.json",
    "config.json": "config.json",
}


def main() -> None:
    backend_root = Path(__file__).resolve().parents[1]
    target_dir = backend_root / "models" / "ducker_pii"
    os.makedirs(target_dir, exist_ok=True)

    for remote_name, local_name in FILES.items():
        dest = target_dir / local_name
        if dest.is_file() and dest.stat().st_size > 0:
            print(f"[prefetch] Skipping existing {dest}")
            continue

        try:
            cached_path = hf_hub_download(
                repo_id=HF_REPO_ID,
                filename=remote_name,
                revision=HF_REVISION,
            )
            shutil.copyfile(cached_path, dest)
            print(f"[prefetch] Saved {dest} ({dest.stat().st_size / (1024 * 1024):.2f} MB)")
        except Exception as exc:
            print(
                f"[prefetch] ERROR downloading '{remote_name}' "
                f"from {HF_REPO_ID}@{HF_REVISION}: {exc}",
                file=sys.stderr,
            )
            sys.exit(1)


if __name__ == "__main__":
    main()
