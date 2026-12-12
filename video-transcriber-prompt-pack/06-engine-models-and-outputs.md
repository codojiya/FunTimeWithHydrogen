# 06: Speech Engine, Model Hub, Outputs, and Data

## 1. Python sidecar (speech engine)

### Layout
```
sidecar-py/
  engine/
    __main__.py          # reads JSON-line commands from stdin, writes events to stdout
    protocol.py          # command and event schemas
    download_media.py    # yt-dlp wrapper (best audio, fallback to video)
    audio.py             # ffmpeg call to 16 kHz mono WAV
    transcribe.py        # faster-whisper with VAD, language, word timestamps
    diarize.py           # pyannote 3.1, optional, needs local model files
    merge.py             # align transcript segments with speaker turns
    export.py            # txt, md, srt, ai_ready, meta.json
    hardware.py          # device and compute type selection
  build.spec             # PyInstaller one-folder build
  requirements.txt       # pinned
```

### Protocol (JSON lines)
- Commands from Rust: `{"id":"abc","cmd":"transcribe","input":"...","model_dir":"...","language":"auto","device":"cuda","compute":"int8_float16","vad":true}`
- Events to Rust, one per line: `{"id":"abc","event":"progress","stage":"transcribe","percent":42,"eta_s":85}`, `{"id":"abc","event":"segment","start":12.3,"end":15.1,"text":"..."}`, `{"id":"abc","event":"done","output_dir":"..."}`, `{"id":"abc","event":"error","code":"OOM","message":"..."}`
- Support a `cancel` command. Check the cancel flag between segments.
- Heartbeat event every 5 seconds so Rust knows the sidecar is alive.

### Rules
- Load one model at a time. Unload (`del` and `gc.collect()`, and clear the CUDA cache) before loading the next.
- Stream transcription segments as they are produced.
- Use VAD (`vad_filter=True`) to skip silence.
- Language: `auto`, `en`, or `hi`. Hinglish works under `auto`. Test it.
- On CUDA out-of-memory, emit an `error` with `code: "OOM"`. Rust retries on CPU with a smaller model.

## 2. Model Hub

### Manifest (`models/models.json`)
Each entry:
```json
{
  "id": "whisper-small",
  "category": "speech",
  "display_name": "Whisper Small",
  "description": "Balanced speed and accuracy. English and Hindi.",
  "source": { "type": "huggingface", "repo": "Systran/faster-whisper-small" },
  "files": [
    { "name": "model.bin", "url": "...", "bytes": 484000000, "sha256": "..." }
  ],
  "disk_size_mb": 484,
  "min_ram_gb": 6,
  "min_vram_gb": 2,
  "languages": ["en", "hi"],
  "speed_rating": 3,
  "accuracy_rating": 3,
  "tier": "cpu-low"
}
```
Maintain the real `url`, `bytes`, and `sha256` values by checking the source. Do not invent hashes. If a hash is unknown, mark the entry `"verify": false` and show a warning in the UI.

### Models to include
- **Speech:** Whisper tiny, base, small, medium, large-v3-turbo (faster-whisper builds)
- **Speaker detection:** pyannote 3.1 pipeline (optional, needs a Hugging Face token and license acceptance)
- **Summary:** Qwen2.5 Instruct 1.5B, 3B, and 7B (pulled through Ollama)

### Download rules
- Store at `%APPDATA%\VideoTranscriber\models\<id>\`. Write to `.partial`, rename on verification.
- HTTP Range resume, pause, cancel. Progress events every 250 ms.
- Check free disk space first. Warn if less than model size plus 2 GB.
- Verify SHA-256. On mismatch: delete, retry once, then show the error.
- Downloads run in the background and survive closing the Model Hub screen.
- For Ollama models: call `POST http://localhost:11434/api/pull` and stream its progress to the UI.

### Hardware tiers (recommendations)
- **CPU low:** no NVIDIA GPU, or less than 6 GB RAM. Whisper base or small (CPU, int8). Qwen2.5 1.5B.
- **GPU 4 GB:** RTX 2050 or RTX 3050 (4 GB). Whisper small or medium (GPU, `int8_float16`). Qwen2.5 3B.
- **GPU 8 GB:** GTX 1080 (8 GB). Whisper medium or large-v3-turbo. Qwen2.5 3B, or 7B when RAM is above 16 GB.

Show a reason on each recommendation: "Fits in 4 GB VRAM" or "Runs on CPU, slower."

## 3. Processing pipeline (per job)

1. Download (yt-dlp), keep original
2. Normalize (ffmpeg to WAV), delete WAV after success
3. Transcribe (faster-whisper)
4. Diarize (optional), merge by time overlap, assign Person A/B/C in order of first appearance
5. Summarize (optional, Ollama), chunk about 3,000 tokens, summarize chunks, then merge. If Ollama is down, mark summary as pending with Retry.
6. Export and save

Each completed stage is written to the job folder with a `stage.json` marker. Resume reads these markers and skips finished stages.

## 4. Output files
- `transcript.txt`: `[00:00:12] Person A: ...`
- `transcript.md`: formatted for reading
- `transcript.srt`: subtitles
- `summary.md`: overall summary (3 to 5 sentences), key points, per-speaker paragraphs, action items
- `ai_ready.txt`: header, then summary, then transcript
- `meta.json`: url, canonical_id, platform, title, duration_seconds, created_at, models_used, speaker_count, language

### Summary prompt (default, editable in Settings)
"You are summarizing a transcript. Speakers are labeled Person A, Person B, and so on. Respond in the transcript's language (English, Hindi, or Hinglish). Provide: (1) a 3 to 5 sentence overall summary, (2) key points as bullets, (3) for each speaker, a short paragraph on what they said or argued, (4) action items or decisions if any. Do not invent facts that are not in the transcript. Do not try to identify speakers by name unless the transcript states the name."

## 5. Data model (SQLite)
- `jobs`: id, canonical_id, url, platform, title, created_at, duration_seconds, language, speaker_count, status (queued, running, done, failed, cancelled), stage, error_message, folder_path, models_used (JSON)
- `speakers`: id, job_id, label, display_name
- `segments`: id, job_id, start_seconds, end_seconds, speaker_id, text
- `stack_items`: id, url, canonical_id, position, status (waiting, ready, duplicate, invalid, failed), source (paste, clipboard, extension, drop), created_at
- `models`: id, category, status (not_installed, downloading, installed, failed), path, bytes_downloaded, sha_verified
- `settings`: key, value

Indexes: `jobs(created_at)`, `jobs(platform)`, `jobs(canonical_id)`, `stack_items(position)`.

## 6. Speaker management
- Rename applies to the UI, `speakers` table, and regenerates all output files for that job.
- Merge two speakers: reassign segments and regenerate.
- Reassign one segment: change `speaker_id` and regenerate.
- Stretch feature: known voices library (store speaker embeddings only after the user confirms a name). Keep it out of v1.

## 7. Privacy and network
- The only outbound connections are: media download (YouTube or Instagram), model downloads (Hugging Face, Ollama), Ollama pulls, and an optional update check against GitHub Releases.
- No telemetry, analytics, or crash reporting that leaves the machine.
- Show every connection in Settings > Privacy.
- All data stays in the chosen output folder and `%APPDATA%\VideoTranscriber`.
- "Delete all data" removes the database, job folders, and models (after typing DELETE).
