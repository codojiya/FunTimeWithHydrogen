# START HERE: Video Transcriber (Windows Desktop App)

You are building a premium, fully offline Windows desktop application. Read the files in this order before writing any code:

1. `01-product-and-features.md`: what the app does, end to end
2. `02-ui-design-system.md`: the UI rules, based on the reference screenshots. The UI is a hard requirement.
3. `03-tech-stack-decision.md`: the approved stack and why
4. `04-link-queue-and-clipboard.md`: multi-link stack, declutter, and clipboard capture
5. `05-browser-extension.md`: Chrome, Edge, and Brave extension with native messaging
6. `06-engine-models-and-outputs.md`: the Python speech engine, model hub, outputs, and data model
7. `07-build-order-and-testing.md`: the exact build sequence and test checklist

## Ground rules for you (the coding assistant)

- Follow the stack in file 03 exactly. Do not switch to Electron, PySide6, or a web server.
- Never call a cloud AI API for transcription, diarization, or summarization. Everything runs locally.
- The UI is judged first. Match the visual references in file 02 before adding features.
- Build in the order in file 07. After each step, stop, show what changed (screenshots for UI steps), and give the test commands. Wait for approval before the next step.
- If a requirement is impossible on Windows (for example, a browser API limit), do not silently skip it. State the limit, implement the fallback described in the file, and explain it.
- Write clean, commented code. Keep components small and reusable. Use TypeScript strictly (no `any` without a comment).
- Log every error to `%APPDATA%\VideoTranscriber\logs` and show a friendly message in the UI.

## Deliverables

- Source code in the structure described in file 06
- `README.md` with install steps, first-run guide, timings, and known limitations
- `models/models.json` manifest
- GitHub Actions workflow that builds the NSIS installer on tagged releases
- Browser extension folder (`extension/`) with install instructions for Chrome, Edge, and Brave
