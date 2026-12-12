# Video Transcriber — Issues & Fix Checklist (Resolved)

All 6 issues below have been fixed and rebuilt into `Video Transcriber_0.1.0_x64-setup.exe` (3.57 MiB).

---

## [x] 1. Speech Sidecar Not Bundled in Installed App
- **Fixed:** `src-tauri/tauri.conf.json` now bundles `sidecar-py/engine/*.py` and `videotranscriber-bridge.exe` into the NSIS installer, and `src-tauri/src/pipeline.rs` (`resolve_sidecar_cwd`) resolves `sidecar-py` inside the installed app directory.

---

## [x] 2. Sidecar Errors Ignored & Failed Jobs Marked as `Completed`
- **Fixed:** `src-tauri/src/pipeline.rs` (`run_job_pipeline`) now captures `stderr` on a background thread, checks `child.wait()?.success()` and `saw_done`, marks failed jobs `status = 'failed'`, logs `stderr` to `app.jsonl`, and displays a persistent error banner on `ProcessingScreen.tsx`.

---

## [x] 3. Missing Python Dependencies in Local Environment
- **Fixed:** Installed `faster-whisper==1.1.0` and `yt-dlp==2025.1.26` and verified `python -m engine` `ping` and `pytest` (3/3 passing).

---

## [x] 4. Ollama Not Auto-Started (`Ollama is not running. Start Ollama and retry.`)
- **Fixed:** `src-tauri/src/pipeline.rs` (`ensure_ollama_running`) silently launches `ollama serve` in the background (`CREATE_NO_WINDOW`) when Ollama is installed and not yet running, before both `run_ollama_summary` and `pull_ollama_model`.

---

## [x] 5. Model Hub Download Error (`error decoding response body`)
- **Fixed:** `src-tauri/src/models.rs` (`start_model_download`) now uses 30s connect/read timeouts (no 300s total cap), automatically retries transient stream errors up to 3 times using HTTP `Range` resume from `.partial`, and persists `failed` state for one-click **Retry download**.

---

## [x] 6. No Folder Picker / Drive Choice for Models & Transcripts (Forced on `C:` Drive)
- **Fixed:** Added `models_folder` to `AppSettings` (`db.rs`, `types/index.ts`, `models.rs`, `pipeline.rs`), drive-aware disk space checks (`check_disk_space_mb`), and **Browse...** folder picker buttons in **Settings → Storage** for both **Models download folder** and **Transcripts output folder**.
