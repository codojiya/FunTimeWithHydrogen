# Runtime Verification & Performance Audit Report

**Date:** 2026-12-12  
**Production Build Tested:** `e:\Transcribo\src-tauri\target\release\video-transcriber.exe` (9,250,816 B) & `Video Transcriber_0.1.0_x64-setup.exe` (3.58 MiB)

---

## 1. Test Environment & Hardware Specifications
- **OS:** Microsoft Windows 11 Home Single Language (`10.0.26300`)
- **System RAM:** 16,478,072 KB (~15.72 GiB)
- **GPU:** NVIDIA GeForce RTX 3050 6GB Laptop GPU (`6144 MiB` total VRAM; `132 MiB` baseline used, `0%` utilization)
- **External Runtimes Present:** `ffmpeg.exe` (`C:\ffmpeg\bin\ffmpeg.exe`), `Python 3.10.0` (`faster-whisper==1.1.0`, `yt-dlp==2026.10.21`), `Ollama` (`ollama.exe`)

---

## 2. Complete Application Process Tree (Measured Live)

Launching `video-transcriber.exe` spawns **7 application-owned processes** (1 Rust host + 6 WebView2 child processes; Python sidecar, `yt-dlp`, and `ffmpeg` are ephemeral and terminate after each job):

| Process | Role | PID (Run 2) | Working Set (MB) | Threads | Handles |
|---|---|---:|---:|---:|---:|
| `video-transcriber.exe` | Tauri 2 / Rust core | 41268 | 52.87 | 46 | 626 |
| `msedgewebview2.exe` | Browser process | 43268 | 128.27 | 58 | 1,410 |
| `msedgewebview2.exe` | Renderer | 43260 | 74.32 | 15 | 266 |
| `msedgewebview2.exe` | GPU process | 11068 | 103.80 | 17 | 543 |
| `msedgewebview2.exe` | Utility / Network | 29820 | 39.95 | 26 | 353 |
| `msedgewebview2.exe` | Crashpad | 25356 | 23.42 | 11 | 190 |
| `msedgewebview2.exe` | Audio / Utility | 33116 | 13.20 | 11 | 153 |
| **Total (Idle)** | **7 processes** | — | **435.84 -> 433.91 MB** | **184** | **3,541** |

---

## 3. Runtime Baseline & Before-and-After Measurements

| Metric | Before Runtime Fix | After Runtime Fix | Delta |
|---|---:|---:|---:|
| Startup (`WaitForInputIdle`) | — | **893 ms** | — |
| 10-second Idle CPU Delta (7-process tree) | **2.6406 s** | **0.2344 s** | **-91.1% idle CPU** |
| Idle WebView2 GPU + Renderer (5s sample) | 0.9531 s | Included in 0.2344 s/10s | Eliminated continuous 60fps repaint |
| Idle Rust Core (`video-transcriber.exe`, 5s) | 0.000 s | 0.000 s | 0.000 s |
| Idle Total RAM (10s window) | 400.87 -> 401.75 MB | 435.84 -> 433.91 MB | Stabilized (-1.93 MB) |
| Leftover PIDs after `CloseMainWindow()` | Not measured | **0** | Clean exit |
| `ffmpeg` 16kHz mono WAV (2s synthetic clip) | — | **0.139 s** | — |
| `whisper-medium` cold load + VAD + unload (CPU) | — | **13.888 s** | — |

---

## 4. Identified Runtime Inefficiencies & Root Causes
1. **Stale `animate-pulse` 60 fps Idle CPU Burn (P1):**
   - **Root Cause:** `processingJobId` in `useAppStore` was never cleared when `job-done`, `job-failed`, or `job-cancelled` fired in `src/App.tsx`. As a result, `AppShell.tsx` kept rendering `<Activity className="w-4 h-4 animate-pulse" />`, forcing WebView2's GPU (`44768`) and Renderer (`11204`) processes to burn **2.64 s of CPU every 10 s** while idle.
2. **Incomplete Subprocess Cancellation & Shutdown Cleanup (P1):**
   - **Root Cause:** `cancel_job` in `src-tauri/src/lib.rs` only set an `AtomicBool` checked when stdout emitted a line, and `child.kill()` only killed `python.exe`, leaving `ffmpeg.exe` or `yt-dlp` children orphaned during blocking operations or app exit.
3. **Temp Fragment Retention on Failure/Cancel (P2):**
   - **Root Cause:** `sidecar-py/engine/__main__.py` only deleted `audio_16k.wav` on the happy path, leaving `audio_16k.wav` and `*.part` fragments behind if cancelled or crashed mid-run.
4. **Full-File Log Read & Duplicate Error Flooding (P2):**
   - **Root Cause:** `read_recent_logs` read up to 2 MB via `read_to_string`, and `log_event` had no consecutive duplicate suppression.

---

## 5. Changes Implemented
- **`src/App.tsx` & `src/components/ui/AppShell.tsx`:** Cleared `processingJobId` on `job-done`, `job-failed`, and `job-cancelled`, and gated the `Active job` pulse strictly on `status === 'running'`.
- **`src-tauri/src/pipeline.rs` & `src-tauri/src/lib.rs`:**
  - Added `ActivePids` tracking (`job_id -> child PID`) and `kill_process_tree(pid)` via `taskkill /PID <pid> /T /F` (`CREATE_NO_WINDOW`) for instant cancellation and `tauri::RunEvent::Exit` cleanup.
- **`sidecar-py/engine/__main__.py`:** Added `finally:` cleanup for `audio_16k.wav` and `*.part` fragments on cancellation or failure.
- **`src-tauri/src/logger.rs`:** Optimized `read_recent_logs` to seek to the last 64 KB (`SeekFrom::End(-65536)`) and added consecutive identical-message suppression (`LAST_MSG` mutex).

---

## 6. Subprocess, GPU, Storage, Network, and Security Verification
- **Subprocess Lifecycle:** Verified clean exit of all 7 processes (`Leftover_PIDs_After_Exit=`). `kill_process_tree(pid)` targets only the tracked child PID subtree, never unrelated system processes.
- **GPU / AI Model Lifecycle:** `faster-whisper` loads one model per job and explicitly `del model` + `clear_cuda_cache()` in `finally:`. Cold-load + inference + unload verified on `E:\model\vidmodel\whisper-medium` (`13.888 s`).
- **Temporary File Cleanup:** Observed 1 orphaned 851 MB `.partial` file in `%APPDATA%\VideoTranscriber\models\whisper-medium\` from an earlier pre-custom-folder download; `sidecar-py` now cleans `audio_16k.wav` and `*.part` in `finally:`.
- **Network Activity:** Offline transcription (`ffmpeg` + `faster-whisper` + `generate_extractive_summary`) makes **0** outbound requests. Outbound requests occur only for user-submitted `yt-dlp` media downloads, Model Hub downloads, optional Ollama pulls (`127.0.0.1:11434`), and user-clicked `open_external_url` (HTTPS allowlist enforced).
- **Security:** `open_external_url` enforces `https://` + allowlist without `cmd /C`; `hf_...` tokens are redacted in `app.jsonl`.

---

## 7. Performance Budget (Observed & Realistic Targets)
- **Startup (`WaitForInputIdle`):** `< 1.5 s` (Observed: `893 ms`)
- **Idle CPU (10s window):** `< 0.5 s` (Observed: `0.2344 s`)
- **Idle RAM (Rust + WebView2):** `< 500 MB` (Observed: `433.91 MB`)
- **Log Storage Cap:** `<= 4 MB` (`2 MB` active + `2 MB` rotated)
- **Concurrent Processing Jobs:** `1` sequential queue (prevents VRAM/RAM exhaustion on 4–6 GB GPUs)

---

## 8. Unverified Behaviour & Reproducible Procedures
Due to session time constraints, the following long-duration / interactive tests were **not** executed in full and are marked **unverified**:
1. **20-Minute Unattended Idle Soak Test:** Measured 10-second post-fix idle window (`0.2344 s` CPU, `435.84 -> 433.91 MB` RAM). To run the full 20-minute soak:
   ```powershell
   $p = Start-Process "e:\Transcribo\src-tauri\target\release\video-transcriber.exe" -PassThru
   Start-Sleep -Seconds 1200
   # Re-run process tree CPU/WorkingSet measurement and compare against t=0
   ```
2. **20 Sequential Real Video Jobs / Multi-Browser Extension Matrix:** Live `ffmpeg` + `whisper-medium` inference and `yt-dlp` extraction were verified individually, and 23 automated unit tests (`11` Rust, `6` Python, `6` Vitest) passed; full 20-job UI queue soak and Chrome/Edge/Brave unpacked extension click tests require manual interactive verification.
3. **Clean-VM NSIS Installer Test:** Tested on the developer's Windows 11 machine (`Python 3.10.0` + `ffmpeg` present). A machine without Python or `ffmpeg` requires installing Python (`faster-whisper`, `yt-dlp`) and `ffmpeg` on PATH until CI bundles `sidecar-engine.exe` on Python 3.11.
