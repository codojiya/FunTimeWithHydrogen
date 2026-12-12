"""Transcription engine using faster-whisper with VAD, CUDA DLL, and OOM fallback."""

import threading
from typing import Any, Callable, Dict, List, Optional, Tuple

from .hardware import clear_cuda_cache, select_device_and_compute


def _run_whisper(
    wav_path: str,
    model_dir_or_name: str,
    device: str,
    compute_type: str,
    lang_arg: Optional[str],
    vad: bool,
    cancel_event: Optional[threading.Event],
    on_segment: Optional[Callable[[float, float, str], None]],
    on_progress: Optional[Callable[[float], None]],
    fallback_lang: str,
) -> Tuple[List[Dict[str, Any]], str]:
    from faster_whisper import WhisperModel  # type: ignore

    model = WhisperModel(model_dir_or_name, device=device, compute_type=compute_type)
    segments_out: List[Dict[str, Any]] = []
    detected_lang = fallback_lang

    try:
        raw_segments, info = model.transcribe(
            wav_path,
            language=lang_arg,
            vad_filter=vad,
            word_timestamps=False,
        )
        detected_lang = getattr(info, "language", detected_lang) or "en"
        total_dur = float(getattr(info, "duration", 0.0) or 0.0)

        for seg in raw_segments:
            if cancel_event and cancel_event.is_set():
                break
            text = (seg.text or "").strip()
            if text:
                item = {
                    "start": float(seg.start),
                    "end": float(seg.end),
                    "text": text,
                }
                segments_out.append(item)
                if on_segment:
                    on_segment(item["start"], item["end"], item["text"])
            if on_progress and total_dur > 0:
                pct = min(99.0, (float(seg.end) / total_dur) * 100.0)
                on_progress(pct)
    finally:
        del model
        clear_cuda_cache()

    return segments_out, detected_lang


def transcribe_audio(
    wav_path: str,
    model_dir_or_name: str,
    language: str = "auto",
    requested_device: str = "auto",
    vad: bool = True,
    cancel_event: Optional[threading.Event] = None,
    on_segment: Optional[Callable[[float, float, str], None]] = None,
    on_progress: Optional[Callable[[float], None]] = None,
) -> Tuple[List[Dict[str, Any]], str]:
    """Run faster-whisper transcription with automatic CPU fallback on CUDA/DLL/OOM errors."""
    device, compute_type = select_device_and_compute(requested_device)
    lang_arg = None if language in ("auto", "", None) else language
    fallback_lang = language or "en"

    try:
        return _run_whisper(
            wav_path,
            model_dir_or_name,
            device,
            compute_type,
            lang_arg,
            vad,
            cancel_event,
            on_segment,
            on_progress,
            fallback_lang,
        )
    except Exception as exc:
        if device == "cuda":
            from .protocol import emit
            emit({"id": "transcribe", "event": "warning", "message": f"CUDA unavailable ({exc}); falling back to CPU (int8)."})
            clear_cuda_cache()
            return _run_whisper(
                wav_path,
                model_dir_or_name,
                "cpu",
                "int8",
                lang_arg,
                vad,
                cancel_event,
                on_segment,
                on_progress,
                fallback_lang,
            )
        raise
