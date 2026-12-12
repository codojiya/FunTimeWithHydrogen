"""Optional speaker diarization using pyannote.audio 3.1 with safe fallback."""

from typing import Dict, List

from .hardware import clear_cuda_cache, select_device_and_compute


def diarize_audio(wav_path: str, hf_token: str) -> List[Dict[str, object]]:
    """Run pyannote speaker-diarization-3.1 and return speaker turns.

    Always falls back to an empty list (single-speaker Person A) on any missing
    dependency, version mismatch, or Hugging Face auth/license error so a
    completed transcript is never lost.
    """
    if not hf_token or not hf_token.strip():
        return []

    try:
        import torch  # type: ignore
        import torchaudio  # type: ignore

        if not hasattr(torchaudio, "AudioMetaData"):
            return []

        from pyannote.audio import Pipeline  # type: ignore

        device, _ = select_device_and_compute("auto")
        pipeline = Pipeline.from_pretrained(
            "pyannote/speaker-diarization-3.1",
            use_auth_token=hf_token.strip(),
        )
        if device == "cuda":
            pipeline.to(torch.device("cuda"))

        turns: List[Dict[str, object]] = []
        try:
            diarization = pipeline(wav_path)
            for turn, _, speaker in diarization.itertracks(yield_label=True):
                turns.append({
                    "start": float(turn.start),
                    "end": float(turn.end),
                    "speaker": str(speaker),
                })
        finally:
            del pipeline
            clear_cuda_cache()

        return turns
    except Exception:
        clear_cuda_cache()
        return []
