# Third-Party Licenses & Notices

Video Transcriber is licensed under the MIT License (`LICENSE`). The application uses or interacts with the following third-party software and models, each governed by its own license:

| Component | Version | License | Notes |
|---|---|---|---|
| Tauri | 2.x | MIT / Apache-2.0 | Desktop shell and Rust core |
| React | 18.x | MIT | UI library |
| Tailwind CSS / Radix UI / Lucide | 3.x / 1.x / 0.475 | MIT / ISC | UI styling, accessible primitives, icons |
| Python Runtime | 3.11.9 | PSF-2.0 | Embedded / sidecar runtime |
| faster-whisper | 1.1.0 | MIT | Local speech-to-text inference |
| CTranslate2 | 4.x | MIT | Inference engine for Whisper |
| yt-dlp | 2026.10.21 | Unlicense | Media URL extraction and download |
| FFmpeg (LGPL build) | 7.1 | LGPL-2.1-or-later | Audio extraction and 16 kHz WAV normalization (`BtbN/FFmpeg-Builds` win64-lgpl) |
| OpenAI Whisper Models | tiny / base / small / medium / large-v3-turbo | MIT | Downloaded on demand by user from Hugging Face (`Systran/faster-whisper-*`) |
| Pyannote Speaker Diarization 3.1 | 3.1 | MIT (gated access) | Optional; requires user-accepted license & Hugging Face token |
| Qwen 2.5 Instruct | 1.5B / 3B / 7B | Apache-2.0 | Optional local summarization via Ollama |
| Ollama | — | MIT | Optional external local LLM runner |
| WebView2 Runtime | Evergreen | Microsoft Proprietary | Provided by Windows 10/11 / Microsoft Edge WebView2 |
