"""Audio normalization using managed or PATH ffmpeg to 16 kHz mono WAV."""

import os
import shutil
import subprocess


def _find_ffmpeg() -> str:
    env_ff = os.environ.get("VT_FFMPEG_PATH", "").strip()
    if env_ff and os.path.isfile(env_ff):
        return env_ff

    local_bin = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ffmpeg.exe")
    if os.path.isfile(local_bin):
        return local_bin

    found = shutil.which("ffmpeg")
    if found:
        return found

    raise RuntimeError(
        "Managed FFmpeg runtime not found. Please provision FFmpeg in Welcome / Settings or install ffmpeg on PATH."
    )


def normalize_to_wav(input_path: str, output_wav: str) -> str:
    """Convert downloaded media to 16 kHz mono PCM WAV for Whisper and Pyannote."""
    ffmpeg_bin = _find_ffmpeg()
    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        input_path,
        "-vn",
        "-acodec",
        "pcm_s16le",
        "-ar",
        "16000",
        "-ac",
        "1",
        output_wav,
    ]
    creationflags = 0x08000000 if os.name == "nt" else 0
    proc = subprocess.run(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        creationflags=creationflags,
    )
    if proc.returncode != 0:
        err = proc.stderr.decode("utf-8", errors="replace")
        raise RuntimeError(f"ffmpeg failed: {err[:400]}")
    if not os.path.exists(output_wav) or os.path.getsize(output_wav) == 0:
        raise RuntimeError("ffmpeg produced an empty audio file.")
    return output_wav
