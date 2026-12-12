# 04: Link Stack, Declutter, and Clipboard Capture

## Goal
The user copies 4 or 5 links (from any browser, chat app, or notes app). The app collects them into a stack, cleans them up, and processes them in order. Nothing gets lost, and duplicates are removed automatically.

## Behavior

### Capture sources
1. **Ctrl+V on Home:** pasted text is parsed. A single link starts a job immediately. Multiple links (one per line, or separated by spaces) go into the Link Stack.
2. **Clipboard watcher (optional, off by default):** the app polls the clipboard every 700 ms (lightweight, Rust side, stops when the app is minimized to tray). New supported links are added to the stack with a small toast: "Added to stack (3)."
3. **Browser extension:** each capture from the extension is added to the same stack (see file 05).
4. **Drag and drop:** dragging a text file with links, or a text selection, onto the Home window adds all links it contains.

### Cleaning rules (run on every incoming link)
1. Trim whitespace and remove invisible characters.
2. Extract every URL with a regex. Ignore text around it.
3. Normalize YouTube:
   - `youtu.be/ID` becomes `youtube.com/watch?v=ID`
   - `youtube.com/shorts/ID` keeps its form and is treated as a video
   - Keep only the `v` parameter. Drop `si`, `feature`, `t`, `list`, `utm_*`, and other tracking parameters. Keep `t` (start time) only if you add a "start at" option later.
4. Normalize Instagram:
   - Keep `instagram.com/reel/CODE`, `/p/CODE`, or `/tv/CODE`
   - Drop the query string and trailing slash
   - Drop `igsh` and `utm_*` parameters
5. Lowercase the host. Force `https`.
6. Reject anything else with the message: "This link isn't YouTube or Instagram. Supported: youtube.com, youtu.be, instagram.com/reel, /p, /tv."
7. **Dedupe** by canonical ID (YouTube video ID, Instagram shortcode). Duplicates in the same stack are merged, and the toast says "Already in stack."
8. **Duplicate in library:** if the canonical ID already has a completed job, show a choice: "Open existing transcript" or "Process again."

### Stack UI (Reference A and B style)
- A right-side panel titled "Link Stack (5)" slides in with a spring-like ease of 200 ms (not bouncy).
- Each item is a compact card: platform chip, short title (fetched from yt-dlp metadata when available, otherwise the canonical ID), status dot (waiting, ready, duplicate, invalid).
- Actions per item: drag handle to reorder, remove (x), and "Process now" (moves this item to the front).
- Panel footer (Reference B style): total count, a "Clear" secondary button, and a primary "Process all (5)" button.
- When the user adds a new link while jobs are running, it goes into the queue at the end.
- Invalid links stay visible in the stack with the reason, so the user can fix or remove them. They never start a job.
- Stack state persists across app restarts (saved in SQLite) until processed or cleared.

### Processing order
- Jobs run one at a time, in stack order.
- Failed jobs stay in the stack marked "Failed" with a Retry button. They do not block the next job.
- Cancel stops the current job and asks: "Skip this link" or "Stop everything."

## Technical notes (for the coding assistant)
- Put URL parsing and normalization in Rust (`src-tauri/src/links.rs`) so the extension, clipboard watcher, and UI share one implementation. Expose it as a Tauri command and a unit-tested function.
- Write unit tests for at least these cases: `youtu.be` with `si` parameter, `youtube.com/shorts`, Instagram reel with `igsh`, a URL embedded in a sentence, a duplicate in the same paste, a tracking-only URL that is invalid after cleaning, and mixed-case host.
- Clipboard watcher uses `tauri-plugin-clipboard-manager`. It only reads text. It never stores clipboard history beyond the current stack.
- Show a privacy line in Settings: "Clipboard watcher reads text only when enabled. It never sends clipboard contents anywhere."
