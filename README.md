# Video Transcriber (Windows Desktop App)

A fast, lightweight, 100% offline Windows desktop app for transcribing, diarizing (`Person A`, `Person B`, ...), and summarizing YouTube and Instagram videos in English, Hindi, and Hinglish.

Built with **Tauri 2 (Rust)**, **React 18 + TypeScript + Tailwind CSS**, **faster-whisper**, **pyannote.audio 3.1**, and **Ollama (Qwen 2.5 Instruct)**.

---

## Features
- **100% Local & Private:** Zero cloud AI APIs, zero telemetry, zero analytics.
- **Link Stack & Clipboard Capture:** Paste single or multiple links (`Ctrl+V`), auto-clean tracking parameters (`si`, `igsh`, `utm_*`), deduplicate, reorder, and process in queue.
- **Hardware-Aware Model Hub:** Scans GPU/VRAM/RAM/disk, recommends the best Whisper & Qwen2.5 models for your PC, supports resumable downloads with SHA-256 verification.
- **Speaker Diarization:** Separates speakers into `Person A`, `Person B`, `Person C` with inline rename/merge that updates all output files (`transcript.txt`, `transcript.md`, `transcript.srt`, `ai_ready.txt`, `meta.json`).
- **AI-Ready Export:** One-click copy formatted for ChatGPT, Claude, or Grok.
- **Browser Extension (Chrome, Edge, Brave):** Send links directly to the app via Native Messaging (with automatic clipboard fallback).

---

## First-Run Guide
1. **Install Prerequisites (for local development or source builds):**
   - `ffmpeg` on PATH
   - [Ollama](https://ollama.com) running locally (`127.0.0.1:11434`) for AI summaries
   - Optional: NVIDIA CUDA drivers for GPU acceleration
2. **Launch the App:**
   - Complete the 4-step **Welcome** hardware scan.
   - Click **Install recommended** to download your Whisper model (and optionally pull Qwen 2.5 in Ollama).
3. **Browser Extension (Optional):**
   - Open `chrome://extensions`, `edge://extensions`, or `brave://extensions`.
   - Enable **Developer mode**, click **Load unpacked**, and select the `extension/` folder.
   - Copy the Extension ID into **Settings → Browser → Connect** inside Video Transcriber.

---

## Typical Timings (5-minute 1080p video)
| Hardware | Whisper Model | Approx. Time |
|---|---|---|
| CPU (i5 / Ryzen 5, int8) | `whisper-small` | ~90–140 sec |
| GPU 4 GB VRAM (RTX 3050, int8_float16) | `whisper-medium` | ~18–30 sec |
| GPU 8 GB+ VRAM (GTX 1080 / RTX 3070) | `whisper-large-v3-turbo` | ~12–20 sec |

---

## Development & Build Commands
```powershell
# Frontend dev & tests
npm install
npm test
npm run build

# Rust backend tests
cd src-tauri
cargo test

# Python sidecar tests
cd sidecar-py
pytest

# Full Tauri desktop build (NSIS installer)
npm run tauri build
```

---

## Known Limitations & SmartScreen Note
- **Windows SmartScreen:** Community builds are unsigned until a code-signing certificate is configured. Windows SmartScreen may show *"Windows protected your PC"* on first launch — click **More info → Run anyway** (or verify the SHA-256 checksum from GitHub Releases).
- **Unpacked Extension:** Until published to Chrome Web Store / Edge Add-ons, the `extension/` folder must be loaded in Developer Mode. If native messaging is not connected, the extension automatically copies the cleaned link to your clipboard.
- **Speaker Diarization:** Pyannote 3.1 requires a free Hugging Face token with the model license accepted. Without a token, transcription still works with a single `Person A` speaker.

## Responsible & Legal Use
Process only content you own, have permission to use, or are otherwise allowed to process. Downloading may conflict with YouTube's and Instagram's terms of service. Speaker labels (`Person A`, `Person B`) are anonymous labels and are not identity; never use them to identify individuals.
