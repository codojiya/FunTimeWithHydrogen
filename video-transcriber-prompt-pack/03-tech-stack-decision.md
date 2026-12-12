# 03: Tech Stack Decision

## Final stack

| Layer | Choice | Why |
|---|---|---|
| Desktop shell | **Tauri 2** (Rust core) | Small installer, low RAM, uses WebView2 already on Windows 10 and 11 |
| UI | **React 18 + TypeScript + Vite** | Best ecosystem for premium, animated UI |
| Styling | **Tailwind CSS + design tokens (CSS variables)** | Fast, consistent, themeable (dark and light) |
| Primitives | **Radix UI** | Accessible dialogs, menus, tooltips, tabs |
| Motion | **Framer Motion** | Smooth 150 to 250 ms transitions, reduce-motion support |
| Data | **TanStack Query** (server state) + **Zustand** (UI state) | Clean separation of backend and UI state |
| Rust core | Downloads, hardware detection, queue, sidecar supervision, SQLite, Credential Manager, clipboard, native messaging host | Fast, safe, small |
| Database | **SQLite** (`rusqlite`) | Simple local storage |
| Speech engine | **Python 3.11 sidecar** with `faster-whisper` and `pyannote.audio` | Best local speech models; the user never installs Python |
| Summary | **Ollama** (local) with **Qwen2.5 Instruct** | Free, local, strong multilingual support |
| Media | **yt-dlp** and **ffmpeg** | Industry-standard download and audio tools |
| Packaging | **Tauri bundler (NSIS)**, PyInstaller for the sidecar, GitHub Actions | One-click installer for end users |
| Updates | `tauri-plugin-updater` | Optional, can be turned off |

## Why Tauri and not Electron

You asked why not Electron. Both are valid, and both use React and TypeScript for the UI. The UI looks the same either way. The difference is the app shell:

- **Tauri** uses the WebView2 browser that Windows already has. Installer is small (about 10 to 15 MB before models). Idle RAM is lower, which matters on your low-end laptops. The backend is Rust.
- **Electron** bundles its own Chromium and Node.js. Installer is larger (about 80 to 120 MB), idle RAM is higher, and rendering is identical on every machine because the browser is bundled. It has a larger ecosystem and more examples.

Decision: **Tauri**, because your priority is a light app that runs well on weak laptops. If you prefer Electron later, the React UI can move over with small changes. The Rust core would be replaced by a Node main process. Ask before switching; do not switch on your own.

## Stack rules for the coding assistant
- Use Tauri 2 APIs (not Tauri 1).
- Keep all Tauri commands typed on both sides (Rust structs with serde, matching TypeScript types).
- Keep the Python sidecar isolated. The UI never calls Python directly, only through Rust.
- Use `tauri-plugin-single-instance` so a second launch hands its URL to the running app.
- Use `tauri-plugin-shell` (or the Rust `std::process` API) for sidecar process management.
- Do not add analytics, telemetry, or cloud SDKs.
- Pin versions in `package.json`, `Cargo.toml`, and `requirements.txt`.
