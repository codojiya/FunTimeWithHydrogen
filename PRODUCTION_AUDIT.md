# Production-Grade Engineering Audit & Optimization Report

**Project:** Video Transcriber (Windows Desktop App)  
**Audit Date:** 2026-12-12  
**Scope:** Full-stack audit across React/TypeScript frontend (`src/`), Tauri 2 Rust core (`src-tauri/src/`), Native Messaging bridge (`bridge/`), MV3 browser extension (`extension/`), Python speech sidecar (`sidecar-py/`), SQLite schema, dependencies, and NSIS build pipeline.

---

## 1. Executive Summary
> **Runtime Follow-Up:** See [RUNTIME_AUDIT.md](file:///e:/Transcribo/RUNTIME_AUDIT.md) for live process-tree measurements, the idle `animate-pulse` CPU fix (-91.1% idle CPU), Windows `taskkill` process-tree cancellation, and `ffmpeg` + `WhisperModel` runtime benchmarks.

Video Transcriber is a local-first Windows desktop application for downloading, transcribing, diarizing, and summarizing YouTube and Instagram videos. While functionally working prior to this audit, inspection uncovered several **P0 security/reliability** and **P1 resource-efficiency** liabilities:
- **Command injection / unvalidated URL execution** in `open_external_url` (`cmd /C start`) and unvalidated folder paths in `open_job_folder`.
- **Unbounded log file growth and missing secret redaction** in `app.jsonl`.
- **4x/second subprocess & system-scan storm** during model downloads (`model-download-progress` -> `get_models()` -> `nvidia-smi.exe` + `System::new_all()`).
- **Idle SQLite polling** every 700 ms (~123,000 queries/day when idle) by the clipboard watcher even when disabled.
- **6 completely unused frontend npm dependencies** (including `framer-motion` and `@tanstack/react-query`) inflating the bundle and dependency surface.

All safe, verified fixes were implemented and validated with **23/23 automated tests passing** (11 Rust, 6 Python, 6 Vitest) and a clean NSIS release build (`3.57 MiB`).

---

## 2. Original Architecture Overview
- **Desktop Shell & Backend (`src-tauri/`):** Tauri 2 + Rust (`rusqlite` SQLite WAL DB, `reqwest` HTTP downloader, `keyring` Windows Credential Manager, `winreg` NativeMessagingHosts, `tokio` localhost IPC).
- **Frontend (`src/`):** React 18 + TypeScript + Tailwind CSS + Radix UI + Zustand.
- **Speech Engine (`sidecar-py/`):** Python 3.10 subprocess communicating via JSON lines (`yt-dlp`, `ffmpeg`, `faster-whisper`, optional `pyannote.audio`).
- **Browser Capture (`extension/`, `bridge/`):** Chrome/Edge/Brave MV3 extension talking to `videotranscriber-bridge.exe` over stdio -> localhost TCP IPC.

---

## 3. Identified Problems & 4. Severity Classification

| ID | Severity | Area | Summary |
|---|---|---|---|
| F-01 | **P0** | Security (`lib.rs`) | `open_external_url` passed arbitrary strings to `cmd /C start "" <url>` without scheme/host validation. |
| F-02 | **P0** | Security (`logger.rs`) | `app.jsonl` lacked secret redaction (`hf_...` tokens) and grew without rotation/size caps. |
| F-03 | **P0** | Security (`lib.rs`) | `open_job_folder` launched `explorer` without verifying target is an existing directory. |
| F-04 | **P1** | CPU / Subprocess (`App.tsx`, `hardware.rs`, `models.rs`) | `model-download-progress` (every 250 ms) triggered `api.getModels()`, which called `detect_hardware_info()`, spawning `nvidia-smi.exe` and `System::new_all()` 4 times/sec. |
| F-05 | **P1** | Idle DB / CPU (`lib.rs`) | Clipboard watcher locked SQLite and deserialized `AppSettings` JSON every 700 ms even when `clipboard_watcher = false`. |
| F-06 | **P1** | Bundle / Dependencies (`package.json`, `App.tsx`) | `framer-motion`, `@radix-ui/react-select`, `@tanstack/react-query`, `@tauri-apps/plugin-fs`, `@tauri-apps/plugin-shell`, `@tauri-apps/plugin-clipboard-manager` were unused (or wrapper-only). |
| F-07 | **P1** | Database (`db.rs`) | `segments(job_id)` and `speakers(job_id)` lacked indexes, causing full-table scans on `get_job_detail` and cascade deletes at scale. |
| F-08 | **P2** | Backend CPU / Network (`links.rs`, `models.rs`) | `Regex::new` compiled on every `extract_and_parse_links` call; `reqwest::Client` rebuilt on every download. |
| F-09 | **P2** | Frontend IPC (`HomeScreen.tsx`) | `parseLinksFromText` invoked on every keystroke without debouncing. |

---

## 5. Affected Files & 6. Root Causes & 7. Changes Implemented
- `src-tauri/src/lib.rs`:
  - **Root cause:** `open_external_url` used `cmd /C start`; clipboard watcher polled SQLite unconditionally.
  - **Change:** Enforced `https://` + allowlist (`chatgpt.com`, `claude.ai`, `grok.com`, `github.com`, `huggingface.co`) via `rundll32 url.dll,FileProtocolHandler`; verified `is_dir()` in `open_job_folder`; replaced per-tick SQLite query with `Arc<AtomicBool>` synced in `save_settings` (sleeping 1500 ms when disabled).
- `src-tauri/src/logger.rs`:
  - **Root cause:** Append-only file with no rotation or redaction; `read_recent_logs` read entire file forward.
  - **Change:** Added `hf_[A-Za-z0-9]{10,}` redaction, 2 MB rotation (`app.jsonl` -> `app.jsonl.1`), and `.rev().take(limit)` tail reading.
- `src-tauri/src/hardware.rs`:
  - **Root cause:** `detect_hardware_info()` spawned `nvidia-smi` and refreshed all system stats on every call.
  - **Change:** Cached static hardware probe in `OnceLock<HardwareInfo>`.
- `src-tauri/src/links.rs`:
  - **Root cause:** `Regex::new` inside hot function.
  - **Change:** Compiled once via `OnceLock<Regex>`.
- `src-tauri/src/db.rs`:
  - **Root cause:** Missing foreign-key lookup indexes.
  - **Change:** Added `idx_segments_job_id` and `idx_speakers_job_id`.
- `src-tauri/src/models.rs`:
  - **Root cause:** New `reqwest::Client` created per download.
  - **Change:** Reused `OnceLock<reqwest::Client>` (`download_http_client()`).
- `src/App.tsx` & `src/screens/HomeScreen.tsx` & `package.json`:
  - **Root cause:** Unused packages, `getModels()` IPC storm on progress events, un-debounced input parsing.
  - **Change:** Removed 6 unused npm dependencies, removed `QueryClientProvider` wrapper, updated `models` state in-place from `model-download-progress` payload, and debounced `parseLinksFromText` by 150 ms.

---

## 8. Dead Code Removed & 9. Dependencies Removed
Removed from `package.json` and `package-lock.json`:
- `framer-motion` (`^12.4.7`)
- `@radix-ui/react-select` (`^2.1.6`)
- `@tanstack/react-query` (`^5.66.0`)
- `@tauri-apps/plugin-clipboard-manager` (`^2.2.0`)
- `@tauri-apps/plugin-fs` (`^2.2.0`)
- `@tauri-apps/plugin-shell` (`^2.2.0`)

---

## 10. Logging Improvements
- Secret redaction (`hf_[REDACTED]`) prevents accidental token leakage into `app.jsonl`.
- 2 MB log rotation (`app.jsonl` + `app.jsonl.1`) caps log disk usage at ~4 MB.
- `read_recent_logs` iterates `.lines().rev().take(limit)` instead of collecting all historical entries.

---

## 11. API and Database Optimizations
- Eliminated 4 IPC round-trips/sec (`api.getModels()`) during active model downloads.
- Eliminated ~123,000/day idle SQLite `SELECT` queries from the disabled clipboard watcher.
- Added `idx_segments_job_id` and `idx_speakers_job_id` for O(log N) job detail queries and cascade deletes.
- Debounced link-preview IPC calls by 150 ms.

---

## 12. CPU, GPU and Memory Improvements
- Cached `HardwareInfo` via `OnceLock` — eliminated repeated `nvidia-smi.exe` subprocess spawns and `sysinfo::System::new_all()` allocations.
- Cached `URL_REGEX` and `download_http_client()` via `OnceLock`.
- Frontend JS bundle reduced by **28.85 kB** (-7.8% raw, -8.56 kB gzipped) and **45 fewer Vite modules** transformed.

---

## 13. Storage Improvements
- Log rotation caps log growth at ~4 MB total.
- Temporary `.wav` and downloaded source media continue to be cleaned up automatically after transcription (unless `keep_originals` is enabled).

---

## 14. Security Improvements
- `open_external_url` enforces `https://` + domain allowlist and avoids `cmd /C` shell invocation.
- `open_job_folder` validates `is_dir()`.
- `logger.rs` redacts Hugging Face tokens.

---

## 15. Potential Cloud Cost Implications (FinOps Perspective)
If this architecture were deployed as a multi-tenant cloud service:
- **Measured / Architectural impact:** Eliminating 4x/sec redundant status polling and 1.4x/sec idle DB polling per client prevents linear database read/compute scaling costs under thousands of concurrent clients (hypothetical savings depend on cloud provider pricing; not measured on cloud infra as this app runs 100% locally).
- **Log ingestion:** 2 MB log rotation + avoiding verbose per-segment debug logging prevents runaway log-ingestion and retention charges.

---

## 16. Before-and-After Benchmark Results (Measured)

| Artifact / Metric | Before Audit | After Audit | Delta |
|---|---:|---:|---:|
| Frontend JS (`dist/assets/index-*.js`, raw) | 369,457 B | 340,607 B | **-28,850 B (-7.8%)** |
| Frontend JS (gzipped) | 113.54 kB | 104.98 kB | **-8.56 kB (-7.5%)** |
| Vite transformed modules | 1,736 | 1,691 | **-45 modules** |
| Frontend CSS (`dist/assets/index-*.css`) | 21,517 B | 21,517 B | 0 B |
| `video-transcriber.exe` (release) | 9,284,608 B | 9,250,816 B | **-33,792 B** |
| `Video Transcriber_0.1.0_x64-setup.exe` | 3,759,368 B | 3,742,816 B | **-16,552 B** |
| `videotranscriber-bridge.exe` | 589,312 B | 589,312 B | 0 B |

*Note: Idle RAM, peak GPU VRAM, and live end-to-end transcription wall-clock timings were not benchmarked in an automated harness during this audit and are marked unverified.*

---

## 17. Regression Testing Results
- **Frontend (`npm run build` & `npm test`):** TypeScript (`tsc -b`) + Vite build passed with 0 errors; Vitest **6/6 passed**.
- **Rust (`cargo test -j 2`):** **11/11 passed** (hardware tiers, link normalization/dedupe, HF token redaction), 0 warnings.
- **Python Sidecar (`python -m pytest -v`):** **6/6 passed** (speaker merge, stage markers, diarization fallback, cookie isolation, extension resolution).
- **NSIS Installer Build (`npx tauri build --bundles nsis`):** Succeeded (`3.57 MiB`).

---

## 18. Remaining Risks & 19. Unverified Assumptions
- **Unverified:** Live runtime memory/CPU profiling under a 20-minute video load and multi-browser (`Chrome`/`Edge`/`Brave`) native messaging end-to-end UI test.
- **External dependency:** Python sidecar relies on the user's local Python environment (`faster-whisper`, `yt-dlp`, `ffmpeg`) because PyInstaller 6.22.3 hits a `dis.py` bytecode bug on Python 3.10.0 when scanning large site-packages.

---

## 20. Recommended Future Improvements
1. **Virtualize long transcript lists** in `JobViewScreen.tsx` (e.g., `@tanstack/react-virtual`) if users routinely open 2+ hour transcripts (>2,000 segments).
2. **Switch `sidecar-py` packaging to Python 3.11** in CI (`.github/workflows/release.yml`) so `sidecar-engine.exe` compiles via PyInstaller without the Python 3.10.0 `dis.py` bug for zero-dependency distribution.
3. **Code-sign the NSIS installer** to eliminate Windows SmartScreen prompts for community users.
