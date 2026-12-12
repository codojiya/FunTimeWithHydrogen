"""Main JSON-lines entrypoint for the Python speech sidecar."""

import json
import os
import sys
import threading
from typing import Any, Dict

from .audio import normalize_to_wav
from .diarize import diarize_audio
from .download_media import download_media
from .export import read_stage_markers, write_stage_marker
from .merge import merge_speakers
from .protocol import (
    HeartbeatThread,
    emit_done,
    emit_error,
    emit_metadata,
    emit_progress,
    emit_segment,
)
from .transcribe import transcribe_audio


def handle_process_job(req: Dict[str, Any]) -> None:
    job_id = str(req.get("id", "job"))
    url = str(req["url"])
    output_dir = str(req["output_dir"])
    model_id = str(req.get("model_id", "whisper-small"))
    model_dir = str(req.get("model_dir", ""))
    language = str(req.get("language", "auto"))
    device = str(req.get("device", "auto"))
    do_diarize = bool(req.get("diarize", True))
    hf_token = str(req.get("hf_token", ""))
    cookie_source = str(req.get("cookie_source", "none"))
    cookies_file = str(req.get("cookies_file", ""))
    keep_originals = bool(req.get("keep_originals", False))
    vad = bool(req.get("vad", True))

    stop_hb = threading.Event()
    cancel_ev = threading.Event()
    hb = HeartbeatThread(job_id, stop_hb)
    hb.start()

    try:
        markers = read_stage_markers(output_dir)

        # Stage 1: Download (reuse only if same URL and non-empty file exists)
        dl_marker = markers.get("download", {})
        cached_file = dl_marker.get("file", "")
        if (
            dl_marker.get("url") == url
            and cached_file
            and os.path.exists(cached_file)
            and os.path.getsize(cached_file) > 0
        ):
            media_path = cached_file
            title = dl_marker.get("title", "Video")
            duration = float(dl_marker.get("duration", 0.0))
        else:
            emit_progress(job_id, "download", 5.0)
            media_path, title, duration = download_media(
                url,
                output_dir,
                cookie_source=cookie_source,
                cookies_file=cookies_file,
                progress_cb=lambda pct, eta: emit_progress(job_id, "download", pct * 0.25, eta),
            )
            write_stage_marker(output_dir, "download", {
                "url": url,
                "file": media_path,
                "title": title,
                "duration": duration,
            })

        emit_metadata(job_id, title, duration, language)

        # Stage 2: Normalize to 16 kHz mono WAV
        wav_path = os.path.join(output_dir, "audio_16k.wav")
        if (
            "audio" not in markers
            or not os.path.exists(wav_path)
            or os.path.getsize(wav_path) == 0
        ):
            emit_progress(job_id, "audio", 28.0)
            normalize_to_wav(media_path, wav_path)
            write_stage_marker(output_dir, "audio", {"wav": wav_path})

        # Stage 3: Transcribe (stream segments live when diarization is inactive)
        model_ref = (
            model_dir
            if model_dir and os.path.exists(os.path.join(model_dir, "model.bin"))
            else model_id.replace("whisper-", "")
        )
        will_diarize = bool(do_diarize and hf_token.strip())
        emit_progress(job_id, "transcribe", 35.0)

        streamed_live = False

        def on_live_seg(start: float, end: float, text: str) -> None:
            nonlocal streamed_live
            if not will_diarize:
                streamed_live = True
                emit_segment(job_id, start, end, text, speaker="Person A")

        segments, detected_lang = transcribe_audio(
            wav_path,
            model_ref,
            language=language,
            requested_device=device,
            vad=vad,
            cancel_event=cancel_ev,
            on_segment=on_live_seg if not will_diarize else None,
            on_progress=lambda pct: emit_progress(job_id, "transcribe", 35.0 + pct * 0.40),
        )
        emit_metadata(job_id, title, duration, detected_lang)

        # Stage 4: Diarize (optional, safe fallback)
        if not streamed_live:
            turns = []
            if will_diarize:
                emit_progress(job_id, "speakers", 78.0)
                turns = diarize_audio(wav_path, hf_token)

            merged = merge_speakers(segments, turns)
            for seg in merged:
                emit_segment(
                    job_id,
                    seg["start"],
                    seg["end"],
                    seg["text"],
                    speaker=seg["speaker"],
                )

        # Cleanup temporary WAV (and original media unless keep_originals is True)
        if os.path.exists(wav_path):
            try:
                os.remove(wav_path)
            except OSError:
                pass
        if not keep_originals and os.path.exists(media_path):
            try:
                os.remove(media_path)
            except OSError:
                pass

        emit_done(job_id, output_dir)

    except Exception as exc:
        msg = str(exc)
        code = "OOM" if "out of memory" in msg.lower() else "ENGINE_ERROR"
        emit_error(job_id, code, msg)
    finally:
        stop_hb.set()
        wav_cleanup = os.path.join(output_dir, "audio_16k.wav")
        if os.path.exists(wav_cleanup):
            try:
                os.remove(wav_cleanup)
            except OSError:
                pass
        for name in os.listdir(output_dir) if os.path.isdir(output_dir) else []:
            if name.endswith(".part"):
                try:
                    os.remove(os.path.join(output_dir, name))
                except OSError:
                    pass


def main() -> None:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except json.JSONDecodeError as exc:
            emit_error("unknown", "BAD_JSON", str(exc))
            continue

        cmd = req.get("cmd")
        if cmd == "process_job":
            handle_process_job(req)
        elif cmd == "ping":
            emit_done(str(req.get("id", "ping")), "")
        else:
            emit_error(str(req.get("id", "unknown")), "UNKNOWN_CMD", f"Unsupported cmd: {cmd}")


if __name__ == "__main__":
    main()
