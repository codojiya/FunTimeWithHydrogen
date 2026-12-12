"""Hardware device, managed CUDA DLL discovery, and compute type selection."""

import os
import site
from typing import List, Tuple

_DLL_HANDLES = []


def register_cuda_dll_dirs() -> None:
    """Register managed GPU runtime, nvidia pip libs, or compatible system CUDA 12 DLLs on Windows."""
    if os.name != "nt" or not hasattr(os, "add_dll_directory"):
        return

    candidates: List[str] = []

    # 1. Application-managed GPU runtime directory (%APPDATA%/VideoTranscriber/runtime/gpu)
    managed_gpu = os.environ.get("VT_GPU_RUNTIME_DIR", "").strip()
    if managed_gpu:
        candidates.append(managed_gpu)

    # 2. Installed nvidia-cublas-cu12 / nvidia-cudnn-cu12 wheels if present
    for sp in list(site.getsitepackages()) + [site.getusersitepackages()]:
        for sub in ("nvidia/cublas/bin", "nvidia/cudnn/bin"):
            candidates.append(os.path.join(sp, sub))

    # 3. Optional local Ollama cuda_v12 runtime (never required)
    local_app = os.environ.get("LOCALAPPDATA", "")
    if local_app:
        candidates.append(os.path.join(local_app, "Programs", "Ollama", "lib", "ollama", "cuda_v12"))

    for p in candidates:
        if p and os.path.isdir(p):
            try:
                _DLL_HANDLES.append(os.add_dll_directory(p))
            except OSError:
                pass
            if p not in os.environ.get("PATH", ""):
                os.environ["PATH"] = p + os.pathsep + os.environ.get("PATH", "")


def select_device_and_compute(requested_device: str = "auto") -> Tuple[str, str]:
    """Return (device, compute_type) based on CUDA availability and user preference."""
    if requested_device == "cpu":
        return ("cpu", "int8")

    register_cuda_dll_dirs()

    try:
        import ctranslate2  # type: ignore

        if ctranslate2.get_cuda_device_count() > 0:
            return ("cuda", "int8_float16")
    except Exception:
        pass

    try:
        import torch  # type: ignore

        if torch.cuda.is_available():
            return ("cuda", "int8_float16")
    except Exception:
        pass

    return ("cpu", "int8")


def clear_cuda_cache() -> None:
    """Free GPU memory between model loads."""
    try:
        import gc

        gc.collect()
        import torch  # type: ignore

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass
