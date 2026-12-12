# 01: Product and Features

## What the app does

The user copies one or more YouTube or Instagram links. The app downloads each video or reel, converts the speech to text in English and Hindi (including Hinglish), labels who is speaking as Person A, Person B, Person C, and so on, writes a summary, and saves everything locally. The user then copies the result into ChatGPT, Claude, or Grok.

It is for personal use and will be shared with a community through GitHub. Models are downloaded from inside the app, not bundled in the installer.

## Core user journeys

1. **Single link:** Paste a link anywhere on Home (Ctrl+V). Processing starts. The Processing screen shows the stage timeline. The result opens in Job View when done.
2. **Multiple links:** Copy 4 or 5 links over time. They collect in a Link Stack (see file 04). The user reviews, removes duplicates, and presses "Process all." Jobs run one by one.
3. **Browser capture:** While browsing YouTube or Instagram in Brave, Edge, or Chrome, the user clicks the extension button. The link reaches the desktop app even if the app is closed (see file 05). If that is not possible on the user's machine, the link is copied to the clipboard and the app's clipboard watcher picks it up.
4. **First run:** Hardware scan, recommended models, one-click install, sample link.
5. **Review and reuse:** Library and Calendar show past jobs. Copy AI-Ready text into any AI app.

## Feature list

### Input
- Paste-to-process on Home (Ctrl+V)
- Link Stack: multiple links, dedupe, validation, reorder, remove, "Process all"
- Clipboard watcher (optional, off by default): detects supported links copied from any app
- Browser extension capture (Chrome, Edge, Brave)
- Platform detection: YouTube (watch, youtu.be, shorts) and Instagram (reel, p, tv). Other domains get a friendly rejection.

### Processing (one job at a time by default)
1. Download (yt-dlp, best audio, fallback to video)
2. Normalize audio (ffmpeg to 16 kHz mono WAV)
3. Transcribe (faster-whisper, VAD on, language Auto, English, or Hindi)
4. Diarize, optional (pyannote, merges speaker turns into Person A/B/C)
5. Summarize, optional (Ollama with Qwen2.5, chunked for long videos)
6. Save and index

Every stage shows progress, can be cancelled, and is saved on completion so a crash resumes from the last finished stage.

### Outputs per job
- `transcript.txt`, `transcript.md`, `transcript.srt`
- `summary.md` (overall summary, key points, per-speaker summary, action items)
- `ai_ready.txt` (instruction header, summary, full transcript)
- `meta.json` (URL, platform, title, duration, date, models used, speaker count, language)

### Model Hub
- Downloads Whisper, pyannote, and Qwen models from inside the app
- Resumable, SHA-256 verified, with disk space checks
- Hardware-aware "Recommended for your PC" badge
- Details are in file 06

### Library, Calendar, and Speakers
- Library: searchable, filterable, sortable, bulk delete, open folder
- Calendar: month grid with separate YouTube and Instagram badges per day, slide-in day panel
- Speakers: rename, merge, reassign segments. Changes regenerate outputs.

### Settings and Privacy
- Speech model, speed profile, compute device, diarization toggle, summary model and prompt, output folder, Instagram cookie source, theme, keep originals, update check toggle
- Network activity panel (lists every outbound connection)
- "Delete all data" requires typing DELETE

## Non-goals (say no to these during build)
- No cloud transcription or summarization
- No automation that types into ChatGPT, Claude, or Grok (copy and open only)
- No telemetry or crash reporting that leaves the machine
- No macOS or Linux builds in v1 (keep code portable, but only Windows is tested)
- No live microphone transcription in v1

## Legal and responsible use (show in README and first run)
Process only content you own, have permission to use, or are otherwise allowed to process. Downloading may conflict with YouTube's and Instagram's terms of service. Speaker labels are not identity; never use them to identify people.
