"""JSON-lines protocol helpers for Rust <-> Python sidecar communication."""

import json
import sys
import threading
import time
from typing import Any, Dict, Optional

_stdout_lock = threading.Lock()


def emit(payload: Dict[str, Any]) -> None:
    """Write one JSON-line event to stdout safely."""
    with _stdout_lock:
        sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
        sys.stdout.flush()


def emit_progress(job_id: str, stage: str, percent: float, eta_s: Optional[int] = None) -> None:
    emit({
        "id": job_id,
        "event": "progress",
        "stage": stage,
        "percent": round(percent, 1),
        "eta_s": eta_s,
    })


def emit_metadata(job_id: str, title: str, duration: float, language: str) -> None:
    emit({
        "id": job_id,
        "event": "metadata",
        "title": title,
        "duration": duration,
        "language": language,
    })


def emit_segment(
    job_id: str,
    start: float,
    end: float,
    text: str,
    speaker: str = "Person A",
) -> None:
    emit({
        "id": job_id,
        "event": "segment",
        "start": round(start, 2),
        "end": round(end, 2),
        "speaker": speaker,
        "text": text,
    })


def emit_error(job_id: str, code: str, message: str) -> None:
    emit({
        "id": job_id,
        "event": "error",
        "code": code,
        "message": message,
    })


def emit_done(job_id: str, output_dir: str) -> None:
    emit({
        "id": job_id,
        "event": "done",
        "output_dir": output_dir,
    })


class HeartbeatThread(threading.Thread):
    """Emits a heartbeat event every 5 seconds so Rust knows the sidecar is alive."""

    def __init__(self, job_id: str, stop_event: threading.Event) -> None:
        super().__init__(daemon=True)
        self.job_id = job_id
        self.stop_event = stop_event

    def run(self) -> None:
        while not self.stop_event.wait(5.0):
            emit({"id": self.job_id, "event": "heartbeat", "ts": time.time()})
