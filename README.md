<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/branding/logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/branding/logo-light.svg">
    <img alt="Transcribo" src="assets/branding/logo-light.svg" height="44">
  </picture>
</p>

# Transcribo

**A hardware-aware, local-first desktop transcription application built with Rust, Tauri 2, and accelerated Whisper inference.**

Transcribo converts supported YouTube and Instagram video links into searchable transcripts, speaker-separated conversations, local summaries, and AI-ready structured text. All speech recognition, speaker diarization, and persistence run locally on Windows, with network access used only for media acquisition and optional runtime/model downloads.

![Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11%20x64-1D1E21?style=flat-square)
![Rust](https://img.shields.io/badge/Rust-Tauri%202-1D1E21?style=flat-square)
![React](https://img.shields.io/badge/Frontend-React%2018%20%2B%20TypeScript-1D1E21?style=flat-square)
![Inference](https://img.shields.io/badge/Inference-faster--whisper%20%2F%20CUDA-1D1E21?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-1D1E21?style=flat-square)

![Transcribo Desktop Workspace](assets/screenshots/home-dark.webp)

---

## Engineering at a Glance

Recorded measurements from the v0.1.0 engineering, runtime soak, and hardware benchmark phases (see [Benchmark Environment and Methodology](#benchmark-environment-and-methodology) for scope and hardware details):

| Metric | Recorded Result | Scope / Attribution |
|---|---:|---|
| Average idle CPU | 0.12% of one logical core | 20-minute unattended soak (`v0.1.0-beta.1` release binary) |
| Final idle private memory | 169.53 MiB | 20-minute unattended soak across 7 processes |
| Idle CPU reduction | 91.1% | 10-second idle window (`2.6406 s` to `0.2344 s`) |
| GPU inference speedup | 2.47x | 17.36s spoken English, `whisper-medium` (`13.817 s` CPU vs `5.595 s` CUDA) |
| GPU real-time factor | 0.322 | `cuda / int8_float16` on RTX 3050 6 GB Laptop GPU |
| Sequential sidecar jobs | 20 / 20 passed | Direct `sidecar-engine.exe` workload (`142.42 s`, `0` leftover WAVs) |
| Idle log growth | 0 bytes | T+0m to T+20m after single startup entry |
| Automated test suite | 26 / 26 passed | 14 Rust + 6 Python + 6 Vitest (`v0.1.0` final) |
| Lite installer | 4.43 MiB | `Transcribo_0.1.0_x64-lite-setup.exe` (reuses local Python/FFmpeg/CUDA) |
| Standalone installer | 107.57 MiB | `Transcribo_0.1.0_x64-standalone-setup.exe` (bundles `sidecar-engine.exe`) |

---

## Application Overview

Transcribo separates presentation, native OS orchestration, and AI execution into isolated layers so the desktop shell remains responsive and consumes near-zero resources when idle:

- **No background inference daemon:** The Python AI sidecar and FFmpeg are spawned on demand per job and exit cleanly after unloading GPU/CPU memory.
- **Event-driven UI:** Progress updates, live transcript segments, model download progress, browser extension links, and CPU fallback notices flow over Tauri events rather than SQLite polling loops.
- **Preserved local state:** Application data lives in `%APPDATA%\VideoTranscriber\` (`com.videotranscriber.app`) using SQLite WAL mode, keeping transcripts, settings, and downloaded models intact across upgrades and between Lite and Standalone profiles.

---

## Screenshots

| Home Workspace | Activity Calendar |
|---|---|
| ![Home Workspace](assets/screenshots/home-dark.webp) | ![Activity Calendar](assets/screenshots/calendar.webp) |

| Model Management | Settings & Preferences |
|---|---|
| ![Model Management](assets/screenshots/models.webp) | ![Settings & Preferences](assets/screenshots/settings.webp) |

---

## Core Capabilities

- **Supported Media Sources:** Normalizes and queues YouTube (`youtube.com`, `youtu.be`, Shorts) and Instagram (`instagram.com` reels/posts) links, with isolated cookie/embed handling for Instagram.
- **Hardware-Aware Speech Recognition:** Runs `faster-whisper` (`CTranslate2` + Silero VAD ONNX) using `cuda / int8_float16` on compatible NVIDIA GPUs or `cpu / int8`, with explicit UI notification on CPU fallback.
- **Speaker Diarization:** Optional `pyannote.audio` speaker separation with deterministic character-illustrated speaker avatars and inline speaker renaming/merging.
- **Local Summarization & AI-Ready Export:** Optional local summaries via Ollama plus clean `.txt`, `.md`, `.srt`, and AI-ready clipboard formatting.
- **Library & Local-Time Calendar:** Searchable, filterable transcription library with rename, retry, and safe deletion (distinguishing history removal from local file deletion), synchronized with a local-timezone activity calendar.
- **Refined Desktop Experience:** Local `Plus Jakarta Sans`, `Caveat` (selective character/empty-state notes), and `Noto Sans Devanagari` fonts; Light, Dark, and System themes; event-driven vector character reactions; and optional Web Audio interaction sounds.

---

## System Architecture

![System Architecture](assets/diagrams/system-architecture.svg)

1. **React 18 + TypeScript (`src/`):** Renders the desktop workspace, manages view state in Zustand, synthesizes optional UI sounds via a single reused `AudioContext`, and subscribes to Tauri events with StrictMode-safe disposal.
2. **Tauri 2 + Rust (`src-tauri/`):** Owns SQLite persistence, process-tree management, model download orchestration, managed FFmpeg provisioning, native messaging IPC, URL/path security validation, and rotating structured logging.
3. **Python Inference Sidecar (`sidecar-py/`):** Executes `yt-dlp`, FFmpeg 16 kHz mono WAV normalization, `faster-whisper` transcription, and optional `pyannote` diarization over a line-delimited JSON stdin/stdout protocol.
4. **Native Messaging Bridge (`bridge/` + `extension/`):** Manifest V3 browser extension and Rust native messaging host forwarding links over localhost IPC (`127.0.0.1` + ephemeral token in `ipc.json`).

---

## Transcription Pipeline

![Transcription Pipeline](assets/diagrams/transcription-pipeline.svg)

Each job transitions through persistent SQLite states (`queued` -> `running` -> `done` | `failed` | `cancelled`). Temporary `audio_16k.wav` and intermediate media files are removed on completion, cancellation, or startup crash recovery, while completed transcript outputs (`transcript.txt`, `transcript.md`, `transcript.srt`, `ai_ready.txt`) are preserved.

---

## Performance Engineering

Several structural optimizations eliminate unnecessary idle CPU, memory growth, and I/O overhead:

- **Event-driven state over polling:** Removed periodic SQLite/download polling; backend `AppHandle::emit` pushes `job-progress`, `job-segment`, `model-download-progress`, `external-link`, and `clipboard-link` directly.
- **Cached hardware & runtime probing:** Hardware tier (`detect_hardware_info`) and validated Lite Python command (`resolve_sidecar_command`) are cached in `OnceLock` instead of re-probing per job.
- **Reused HTTP client & compiled regexes:** Model downloads reuse a shared `reqwest::Client`, and URL normalization compiles regex patterns once.
- **Indexed SQLite queries & local-time grouping:** Job lookups use indexed columns (`status`, `created_at`), and calendar aggregation uses `date(created_at, 'localtime')` in SQLite.
- **Bounded logging:** `app.jsonl` rotates at 2 MB (4 MB total retention), suppresses consecutive duplicate errors with occurrence counts, redacts `hf_*` tokens, and reads tails from bounded offsets.
- **Zero idle animation or remote asset overhead:** Fonts (`@fontsource`) and sound synthesis are 100% local; SVG character reactions trigger only on state changes and never loop while idle.

### CPU Efficiency

![Idle CPU Optimization](assets/benchmarks/cpu-efficiency.svg)

### Memory Stability

Working set includes OS-managed shared pages (including WebView2 framework mappings), whereas private memory reflects exclusive process allocations. Over the 20-minute unattended soak (`v0.1.0-beta.1`), private memory settled from `180.77 MiB` to `169.53 MiB` and working set trimmed from `432.45 MiB` to `340.93 MiB`. Note: a 20-minute soak demonstrates short-term stability rather than permanent absence of all possible leaks.

![20-Minute Memory Stability](assets/benchmarks/memory-stability.svg)

![20-Minute Idle CPU Utilization](assets/benchmarks/idle-cpu-timeline.svg)

### GPU Acceleration

On a 17.36-second spoken English sample (`whisper-medium`), CUDA inference (`int8_float16`) completed in `5.595 s` (RTF `0.322`) versus `13.817 s` (RTF `0.796`) on CPU (`int8`), representing a **2.47x inference speedup** (excluding model load and audio extraction).

![CPU vs CUDA Inference](assets/benchmarks/gpu-inference.svg)

### VRAM Lifecycle

After inference completes, explicit model unloading and garbage collection release approximately `1,024 MiB` of VRAM from peak (`1,255 MiB` down to `231 MiB`, compared to `132 MiB` pre-inference system baseline).

![GPU VRAM Lifecycle](assets/benchmarks/vram-lifecycle.svg)

### Sequential Workload

![Sequential Sidecar Job Stability](assets/benchmarks/sequential-workload.svg)

### Benchmark Environment and Methodology

- **Host Environment:** Windows 11 x64, NVIDIA GeForce RTX 3050 Laptop GPU (6 GB VRAM), ~16 GB system RAM.
- **Inference Stack:** `faster-whisper==1.1.0`, `ctranslate2`, `onnxruntime`, `yt-dlp==2026.10.21`.
- **Accuracy Scope:** Clean and pink-noise-mixed 15-word synthesized English SAPI test samples achieved 0% WER (`15/15` words exact) on `whisper-medium` CUDA. Real-speech inference was also verified on the final Lite Python runtime (`25.01 s`, exact match on a spoken English test sample). **Formal Hindi and Hinglish WER benchmarks remain unverified.**
- **Variability:** Throughput and accuracy depend on CPU/GPU hardware, model size, audio duration, background noise, language code-switching, and diarization settings.

---

## Runtime and Process Lifecycle

![Runtime and Process Lifecycle](assets/diagrams/runtime-lifecycle.svg)

### Cancellation and Crash Recovery

![Cancellation and Crash Recovery](assets/diagrams/cancellation-recovery.svg)

Cancelling an active job sets an atomic cancellation flag, allows a `1500 ms` cooperative shutdown window for the sidecar, and falls back to Windows process-tree termination (`taskkill /PID <pid> /T /F`) followed by parent-owned temporary file cleanup. On startup, `reconcile_interrupted_state` marks any interrupted `running` jobs as `failed`, resets incomplete downloads, and removes stale `.wav`/`.part` fragments without touching completed user transcripts.

---

## Event-Driven Architecture

![Event-Driven IPC Architecture](assets/diagrams/event-architecture.svg)

---

## Security, Privacy and Reliability

![Storage Architecture](assets/diagrams/storage-architecture.svg)

- **URL & Process Boundaries:** `open_external_url` enforces `https://` and domain-boundary matching (`youtube.com`, `youtu.be`, `instagram.com`, `chatgpt.com`, `claude.ai`, `grok.com`, `github.com`, `huggingface.co`).
- **Scoped Deletion:** `delete_jobs` canonicalizes paths and only removes directories strictly inside the configured `output_folder` or `%APPDATA%\VideoTranscriber`. `delete_model` validates against `models.json` and prevents removing the active speech model.
- **Credential Hygiene:** Hugging Face tokens are stored outside logs and redacted (`hf_***`) in `app.jsonl`. Local IPC binds exclusively to `127.0.0.1` with a session token.
- **Network Scope:** Speech recognition, speaker separation, fonts, and interaction sounds run locally; network access is used for downloading videos and provisioning FFmpeg/model weights.

---

## Browser Integration

![Browser Extension Integration](assets/diagrams/browser-integration.svg)

The Manifest V3 extension (`extension/`) communicates with `videotranscriber-bridge.exe` (`bridge/`) via Chromium Native Messaging, validating supported domains and forwarding links to Transcribo's localhost IPC server (or launching the desktop executable with `--add-link` if closed). *Note: Live end-to-end testing across Chrome, Edge, and Brave remains pending manual verification.*

---

## Distribution Architecture

![Dual Distribution Architecture](assets/diagrams/distribution-architecture.svg)

![Installer Comparison](assets/benchmarks/installer-comparison.svg)

---

## Installation

Choose the Windows installer profile matching your environment (built locally via NSIS in `currentUser` mode with a directory picker so you can install to any drive):

- **Lite (`Transcribo_0.1.0_x64-lite-setup.exe`, 4.43 MiB):** Recommended for developers and machines that already have Python 3.10+, `faster-whisper`, `yt-dlp`, FFmpeg, and Whisper models installed. Reuses your existing local environment without bundling `sidecar-engine.exe`.
- **Standalone (`Transcribo_0.1.0_x64-standalone-setup.exe`, 107.57 MiB):** Bundles `sidecar-engine.exe` (`faster-whisper`, `ctranslate2`, `onnxruntime`, `silero_encoder_v5.onnx`, `yt-dlp`) and `videotranscriber-bridge.exe`, provisioning FFmpeg and Whisper models on first run without requiring a system Python installation.

*Note: Both installers are currently unsigned community builds. Clean-Windows VM installation without developer tools has not yet been executed in an isolated VM.*

---

## Technology Stack

| Layer | Technology | Responsibility |
|---|---|---|
| Desktop | Tauri 2 | Native Windows shell and window lifecycle |
| Orchestration | Rust | IPC, SQLite state, process trees, runtime & model management |
| Interface | React 18, TypeScript, Zustand | Workspace UI, local audio cues, event state |
| Styling | Tailwind CSS | Theme tokens, typography scale, motion rules |
| Persistence | SQLite (WAL) | Jobs, segments, speakers, stack queue, settings |
| Inference | faster-whisper, CTranslate2 | Whisper speech recognition and Silero VAD |
| Acceleration | NVIDIA CUDA | Optional GPU inference (`int8_float16`) with CPU fallback |
| Media | FFmpeg, yt-dlp | Supported media acquisition and 16 kHz mono WAV normalization |
| Speakers | pyannote.audio | Optional speaker diarization |
| Summarization | Ollama | Optional local LLM summaries |
| Browser | Manifest V3 + Rust Bridge | Chromium link capture via Native Messaging |
| Packaging | NSIS | Lite and Standalone Windows x64 installers |

---

## Repository Structure

```text
FunTimeWithHydrogen/
├── .github/workflows/release.yml   # Reproducible Windows release workflow
├── assets/
│   ├── branding/                   # Brand marks, dark/light wordmarks, app icon
│   ├── screenshots/                # Verified desktop WebP captures
│   ├── diagrams/                   # Rendered SVG diagrams + Mermaid sources
│   └── benchmarks/                 # Reproducible SVG benchmark charts
├── src/                            # React 18 + TypeScript frontend
├── src-tauri/                      # Tauri 2 + Rust backend & Windows icons
├── sidecar-py/                     # Python inference sidecar & PyInstaller spec
├── bridge/                         # Chromium Native Messaging host (Rust)
├── extension/                      # Manifest V3 browser extension
├── models/                         # Whisper, Pyannote & summary model manifest
├── runtime/                        # Managed FFmpeg runtime manifest
├── scripts/                        # Lite and Standalone NSIS build scripts
├── LICENSE                         # MIT License
├── THIRD_PARTY_LICENSES.md         # Third-party component notices
└── README.md
```

---

## Development and Build

Prerequisites: Node.js 20+, Rust stable toolchain, Python 3.10+ with `sidecar-py/requirements.txt` (plus FFmpeg on `PATH` for Lite/dev mode).

```bash
# Install frontend dependencies
npm ci

# Rapid desktop UI development with Vite HMR (no Python/sidecar rebuild)
npm run dev:desktop

# Build Lite Windows installer (reuses local Python/FFmpeg/CUDA)
npm run build:lite

# Build Standalone Windows installer (requires sidecar-py/dist/sidecar-engine.exe)
npm run build:standalone
```

---

## Verification

| Check | Status | Details |
|---|---|---|
| Frontend (`npm test`, `npm run build`) | PASS | 6/6 Vitest specs passed; `tsc -b` + `vite build` succeeded |
| Rust (`cargo test` in `src-tauri/`) | PASS | 14/14 tests passed (links, hardware tiers, SQLite recovery & localtime calendar, log redaction/tail) |
| Python (`python -m pytest -v` in `sidecar-py/`) | PASS | 6/6 tests passed (speaker merging, stage protocol, cookie isolation, fallback) |
| Lite Real-Speech Inference | PASS | Windows SAPI speech WAV transcribed on `whisper-medium` (`25.01 s`, exact match) |
| 20-Minute Idle Soak (`v0.1.0-beta.1`) | PASS (Historical) | `0.12%` avg CPU, `169.53 MiB` private RAM, `0` log growth after startup |
| Clean Windows VM Installation | BLOCKED | No isolated clean Windows VM available for unattended verification |
| Chrome / Edge / Brave Live Matrix | BLOCKED | Requires interactive browser extension testing |
| Formal Hindi / Hinglish WER Corpus | UNVERIFIED | Not yet measured against a standardized multi-speaker corpus |

---

## Project Status

**Development complete — v0.1.0**

The planned engineering, performance optimization, security hardening, visual identity, and dual-installer distribution scope for Transcribo v0.1.0 is complete. Remaining items above are explicitly documented as blocked or unverified pending isolated clean-VM and interactive browser certification.

---

## License

Licensed under the [MIT License](LICENSE). Third-party runtime and library notices are documented in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
