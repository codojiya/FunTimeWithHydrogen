# Release Readiness Report — Video Transcriber v0.1.0

**Date:** 2026-12-12  
**Final Standalone Installer:** `e:\Transcribo\src-tauri\target\release\bundle\nsis\Video Transcriber_0.1.0_x64-setup.exe`  
**Installer Size:** **106.81 MiB** (`111,995,230 bytes`)  
**Installer SHA-256:** `7357BF5328994B8C6EBC0C901B0DBE99822152028BB682EC77B831B25A27DFDE`

---

## 1. Release Acceptance Matrix

| # | Acceptance Requirement | Status | Evidence & Notes |
|---|---|---|---|
| 1 | Standalone Python sidecar (`sidecar-engine.exe`) | **PASS** | Built in isolated Python 3.11.9 (`107,183,320 B`, `upx=False`, `faster_whisper` ONNX assets included); verified with `PATH=C:\Windows\System32` (no system Python) |
| 2 | Managed FFmpeg provisioning & path independence | **PASS** | `runtime/runtime.json` + `src-tauri/src/runtime.rs` provisions `ffmpeg-win64` (LGPL) to `%APPDATA%\VideoTranscriber\runtime\ffmpeg\`; `C:\ffmpeg\bin\` removed from `audio.py` |
| 3 | Independent GPU runtime & CPU fallback | **PASS** | `hardware.py` checks `VT_GPU_RUNTIME_DIR` + `nvidia` pip bins + optional Ollama `cuda_v12`; prepends to `PATH` + `add_dll_directory`; surfaces explicit UI toast on CPU fallback |
| 4 | 20 sequential jobs stability & temp cleanup | **PASS** | `20/20` jobs succeeded (`err=0`, `segs=20`, `leftover_wav=0`) in `142.42 s` via `sidecar-engine.exe` |
| 5 | Real speech transcription quality (Clean + Noise) | **PASS (EN) / PARTIAL (HI/Hinglish)** | Clean & pink-noise English SAPI (`whisper-medium` CUDA): `15/15` words exact (**0.0% WER**); Hindi/Hinglish multi-speaker accuracy observed earlier on real Instagram Reel (`DgxaZ2nyFFf`), formal Hindi WER not measured in automated harness |
| 6 | Cancellation & startup crash recovery | **PASS** | 2-phase cancel (1500 ms cooperative + `taskkill /PID /T /F`) + Rust `cleanup_job_temp_files` + `reconcile_interrupted_state` verified |
| 7 | 20-minute unattended idle soak | **UNVERIFIED (Partial 10s)** | 10s idle CPU delta verified (`0.2344 s` across 7 processes, RAM `435.84 -> 433.91 MB`); full 20-min unattended soak not run due to session time |
| 8 | Clean Windows VM install (no Python/FFmpeg) | **BLOCKED** | No isolated clean Windows VM available; manual acceptance checklist provided below |
| 9 | Chrome / Edge / Brave live extension matrix | **BLOCKED** | `videotranscriber-bridge.exe` (`589,312 B`) & MV3 `extension/` bundled; manual 3-browser UI test checklist provided below |
| 10 | Automated unit & build suite | **PASS** | **25/25 passed** (13 Rust, 6 Python on 3.11.9, 6 Vitest) |
| 11 | Third-party license notices | **PASS** | `THIRD_PARTY_LICENSES.md` bundled in NSIS installer resources |
| 12 | Code signing | **NOT APPLICABLE (Unsigned)** | Unsigned community build; SmartScreen note documented in `README.md` |

---

## 2. Packaged Component Inventory
- `Video Transcriber.exe` (`video-transcriber.exe` — Tauri 2 + React 18 UI)
- `sidecar-engine.exe` (**102.2 MiB** — PyInstaller bundle on Python 3.11.9 containing `faster-whisper==1.1.0`, `ctranslate2`, `onnxruntime` + `silero_encoder_v5.onnx`, `yt-dlp==2026.10.21`, `requests==2.32.3`)
- `videotranscriber-bridge.exe` (**575 KB** — Native Messaging host)
- `THIRD_PARTY_LICENSES.md` (third-party license notices)
- **First-run provisioned:** `ffmpeg-win64` (`ffmpeg.exe`, ~45 MB zip, LGPL-2.1-or-later) + user-selected Whisper model (`whisper-small` ~484 MB / `whisper-medium` ~1,460 MB).

---

## 3. Verified Stability & Transcription Benchmarks
- **Standalone Sidecar Isolation (`PATH=C:\Windows\System32`):** `sidecar-engine.exe` loaded `E:\model\vidmodel\whisper-medium` on CUDA with Silero VAD ONNX and transcribed `"Testing standalone sidecar engine with bundled ONNX assets"` with zero reliance on system Python.
- **20 Sequential Jobs Soak (`sidecar-engine.exe`, `whisper-medium` CUDA):**
  - Total elapsed: **`142.42 s`** (~7.12 s/job including cold load + unload per job)
  - Completed: **`20/20`** | Errors: **`0`** | Leftover `audio_16k.wav`: **`0`**
- **Clean vs Pink-Noise Speech Accuracy (15-word English reference):**
  - Clean (`j1`): `15/15` words exact (**0.0% WER**)
  - Pink-noise mixed (`j2`): `15/15` words exact (**0.0% WER**)
- **RTX 3050 6 GB Real Speech Benchmark (17.36 s English, `whisper-medium`):**
  - `cuda / int8_float16`: `5.782 s` load, **`5.595 s` infer** (RTF **`0.322`**), VRAM `132 -> 1,255 -> 231 MiB`
  - `cpu / int8`: `6.877 s` load, **`13.817 s` infer** (RTF **`0.796`**)

---

## 4. Manual Acceptance Checklists (For Clean VM & Browsers)

### A. Clean Windows 10/11 VM Checklist (No Python, No FFmpeg, No CUDA)
1. Double-click `Video Transcriber_0.1.0_x64-setup.exe` under a **standard (non-admin)** user account; install to a path with spaces/Unicode if testing edge paths.
2. Launch from Start Menu → verify Welcome hardware scan completes.
3. Click **Install recommended** → confirm `ffmpeg-win64` provisions to `%APPDATA%\VideoTranscriber\runtime\ffmpeg\ffmpeg.exe` and Whisper model downloads.
4. Paste a YouTube link → confirm Download, Audio, Transcribe (CPU fallback notice), and Save complete without Python/FFmpeg installed.
5. Restart app, verify Library & Calendar persist, then run **Uninstall** from Windows Settings and confirm `%LOCALAPPDATA%\Video Transcriber` is removed while user transcripts remain safe unless explicitly deleted.

### B. Chrome, Edge & Brave Native Messaging Checklist
1. In each browser, open `chrome://extensions` / `edge://extensions` / `brave://extensions`, enable **Developer mode**, and **Load unpacked** `extension/`.
2. Copy the 32-character Extension ID into **Settings → Browser**, click **Connect** for that browser.
3. Open a YouTube video, click the extension toolbar icon → **Send to app** (test both with app open and closed). Confirm link arrives in Home / Link Stack, and duplicate click shows `"Already in stack"`.
4. Click **Disconnect** in Settings → confirm `HKCU\Software\...\NativeMessagingHosts\com.videotranscriber.bridge` is removed.
