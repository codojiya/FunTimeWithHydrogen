# 07: Build Order and Testing

Follow this order. Stop after each step, show what changed (screenshots for UI steps), and wait for approval.

## Step 1: App shell and design system
- Tauri 2 + React + TypeScript + Vite project
- Design tokens (dark and light), typography, Inter and Nirmala UI
- Icon rail, secondary sidebar, status strip, main area, and the design system components in file 02
- **Test:** Launch the app. Toggle dark and light. Resize to 960 by 600. Check focus rings with keyboard only.
- **Show:** screenshots of the shell in both themes.

## Step 2: Welcome wizard and hardware detection
- Rust hardware detection (`nvidia-smi`, `sysinfo` for RAM, disk space)
- Tier calculation and recommended models
- Welcome screens 1 to 4 from file 02
- **Test:** Run on a machine with no NVIDIA GPU and confirm the CPU tier. Run on RTX 3050 and confirm the GPU 4 GB tier.
- **Show:** detected tier and recommendation screen.

## Step 3: Model Hub
- `models.json` loading and validation
- Resumable, SHA-256 verified downloads with pause, resume, cancel
- Model cards and status states from file 02
- **Test:** Download Whisper tiny. Kill the app mid-download and confirm it resumes. Corrupt a file and confirm the hash check catches it.
- **Show:** the download in progress and the installed state.

## Step 4: Python sidecar with transcription
- Sidecar protocol, faster-whisper on CPU and GPU, streamed segments, cancel, heartbeat
- Rust supervisor (start, restart on crash, stop)
- **Test:** Transcribe one English reel, one Hindi clip, and one Hinglish clip. Confirm streamed segments appear in a debug view.
- **Show:** log output and the transcript from each test.

## Step 5: Home, Link Stack, and Processing screen
- Paste-to-process, link cleaning and tests from file 04, Link Stack panel
- Processing screen with stepper and footer from file 02 (transcription stage only for now)
- **Test:** Paste one link. Paste five mixed links with duplicates and one invalid. Confirm dedupe, cleaning, and cancel.
- **Show:** the stack with five items and the processing screen.

## Step 6: Media download and normalization
- yt-dlp for YouTube and Instagram, ffmpeg to WAV, cleanup rules
- Instagram cookie option
- **Test:** Download one YouTube video and one public Instagram reel end to end, including the transcription from step 4.
- **Show:** job folder contents.

## Step 7: Exports
- txt, md, srt, meta.json, plus the stage markers
- **Test:** Open each file. Check timestamps and Hindi characters.

## Step 8: Summary via Ollama
- Ollama detection and start, chunked summarization, pending state and retry
- **Test:** Summary with Ollama running. Stop Ollama mid-job and confirm the transcript still saves and the summary shows Pending.

## Step 9: Diarization and speaker labels
- pyannote pipeline, token setup panel (Windows Credential Manager), merge by time overlap
- Transcript-only fallback when token or license is missing
- **Test:** Two-person and three-person conversation. Confirm labels and that rename updates every output.

## Step 10: Job View, AI-Ready, and copy buttons
- Four tabs from file 02, copy action with success animation, browser open buttons
- **Test:** Copy text and paste into a text editor. Open each AI site.

## Step 11: Library and Calendar
- Library grid and list, filters, multi-select, bulk delete
- Calendar with separate YouTube and Instagram badges, day panel, keyboard navigation
- **Test:** Create jobs on two dates for both platforms. Confirm badge counts.

## Step 12: Settings, Help, and Privacy
- All settings in file 06, network panel, Delete all data with typed confirmation
- **Test:** Change each setting and confirm it persists after restart.

## Step 13: Browser extension and bridge
- Follow file 05 in its build order. Clipboard fallback first.
- **Test matrix:** Chrome, Edge, and Brave, each with the app closed and open. Confirm the link reaches the stack. Confirm the fallback when the bridge is not registered.
- **Show:** the three browsers working, or the exact limitation found on any browser.

## Step 14: Error handling and logs
- Every error path from the spec, the repair screen, and Copy error details
- **Test:** Disconnect internet mid-download. Delete ffmpeg. Stop Ollama. Force an OOM by choosing Large on a 4 GB card.

## Step 15: Polish pass
- Run the checklist at the end of file 02 on every screen
- **Test:** Long Hindi titles, 20-minute video scrolling, reduced motion setting.

## Step 16: Release
- GitHub Actions workflow for tagged NSIS builds with checksums
- README (install guide, first run, timings, known limitations, legal reminder), screenshots, LICENSE, community docs and issue templates
- SmartScreen note in README (unsigned installers show a warning; code signing can be added later)
- **Test:** Install on a clean Windows user account from the built installer.

## Final acceptance checklist
- [ ] UI matches the references in file 02 in both themes
- [ ] Pasting 5 links produces a clean stack with dedupe and invalid items marked
- [ ] Browser capture works in at least one browser, with fallback documented for the others
- [ ] Model Hub downloads, resumes, verifies, and switches models
- [ ] English, Hindi, and Hinglish transcripts are correct
- [ ] Two and three speaker videos get Person A/B/C labels, and rename updates outputs
- [ ] 20-minute video processes without UI freeze
- [ ] Calendar badges split YouTube and Instagram correctly
- [ ] Copy AI-Ready text works, and browser buttons open the sites
- [ ] No network calls other than those listed in Settings > Privacy
- [ ] Installer builds from GitHub Actions
