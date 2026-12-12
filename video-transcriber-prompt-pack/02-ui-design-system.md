# 02: UI Design System (Premium, Reference-Driven)

The UI is the most important part of this product. Build it to match the two reference images below. Do not design a generic dashboard.

## 1. Reference analysis

### Reference A: Discord "Discover" screen (dark)
What to take from it:
- A narrow icon rail on the far left with circular or rounded-square icons, active state, and small notification badges.
- A secondary sidebar with a clear list, section headers, and a selected row highlighted with a saturated accent fill.
- A large hero banner with a soft illustration and a centered search field. Use this for the Home paste screen ("Paste a link to start").
- Grid of rich cards: thumbnail on top, title, one-line description, and a small status line with dot indicators at the bottom. Use this for Library and Discover-style job cards.
- A user or status panel at the bottom-left of the sidebar. Use it for "Model: Whisper small, LLM: Qwen 3B, GPU: RTX 3050" status.
- Deep charcoal surfaces, subtle borders, and generous internal padding.

### Reference B: Event registration dashboard (light)
What to take from it:
- Clean white surface, light grey sidebar, and a large rounded active pill in the navigation with a short accent bar on the right.
- Horizontal stepper tabs at the top with an icon above each label and a thin accent underline under the active step. Use this for the Processing stages: Download, Audio, Transcribe, Speakers, Summary, Save.
- Pill filter chips in a row (All, Monday, Tuesday, and so on). Use these for Calendar day filters and Library platform filters (All, YouTube, Instagram).
- Collapsible cards with a title, a small outlined time chip ("8 AM, Oct 24"), and a right-side summary value. Use these for job rows in Library and for each segment group in Job View.
- Overlapping avatar stacks with a "+1" overflow chip. Use these for speakers (Person A, Person B, and so on) on each job, and for the speaker strip in Processing.
- Bottom footer with a short progress bar and "Step 2 of 7" text, plus totals on the right and a secondary outlined button ("Save & Exit") next to a solid primary button ("Next →"). Use this pattern for the Processing footer and the Speakers and Summary review steps.
- Large, readable type with strong heading weight and a muted grey secondary text color.

Note: the second reference is a different product (event registration). Only its visual language and layout patterns matter. Do not copy its content, colors, or branding exactly.

## 2. Theme

Two themes, both polished. Dark is the default and is styled like Reference A. Light is styled like Reference B.

### Dark tokens (default)
- `--bg-rail`: #1E1F22
- `--bg-sidebar`: #2B2D31
- `--bg-main`: #313338
- `--bg-card`: #2B2D31
- `--bg-elevated`: #383A40
- `--border`: #3F4147
- `--text-primary`: #F2F3F5
- `--text-secondary`: #B5BAC1
- `--text-muted`: #80848E
- `--accent`: #F0325A (hot rose, from Reference B, used for primary actions)
- `--accent-hover`: #D82B4F
- `--accent-soft`: rgba(240, 50, 90, 0.15)
- `--success`: #23A55A
- `--warning`: #F0B232
- `--danger`: #F23F43
- `--youtube`: #FF4E45
- `--instagram`: #E1306C

### Light tokens
- `--bg-rail`: #F4F5F7
- `--bg-sidebar`: #FAFAFB
- `--bg-main`: #FFFFFF
- `--bg-card`: #FFFFFF
- `--border`: #E5E7EB
- `--text-primary`: #111827
- `--text-secondary`: #4B5563
- `--text-muted`: #9CA3AF
- `--accent`: #F0325A (same accent in both themes)

### Shared rules
- Spacing on an 8 px grid (4, 8, 12, 16, 24, 32, 48).
- Radii: 8 px for inputs and chips, 12 px for cards, 999 px for pills and avatars.
- Shadows: soft and low (for example `0 1px 2px rgba(0,0,0,.2)`). No heavy drop shadows.
- Type: Inter for Latin text. Nirmala UI for Devanagari fallback. Scale: 12, 13, 14, 16, 20, 24, 32.
- Focus ring: 2 px accent outline with 2 px offset. Visible in both themes.
- Motion: 150 to 250 ms ease-out. No bounce. Respect Windows "Reduce motion."

## 3. Screen specifications

### Shell (every screen)
- Left icon rail (72 px wide): Home, Library, Calendar, Model Hub, Settings at the top; Help at the bottom. Active item has an accent pill behind it.
- Secondary sidebar (260 px, collapsible): context list. On Library, it lists jobs grouped by "Today, This week, Earlier". On Model Hub, it lists categories.
- Bottom status strip inside the sidebar: GPU name, active speech model, active LLM, and a green or grey status dot.
- Main area: scrolls independently. Header with page title on the left, actions on the right.
- Window minimum: 960 by 600. Below 1100 px, the secondary sidebar collapses to icons.

### 1. Welcome (first run)
- Centered card on a soft gradient background with a short animated intro.
- Step 1: "Scanning your PC..." with a live checklist (GPU, VRAM, RAM, disk space). Results appear one by one.
- Step 2: Result card: "RTX 3050 detected, 4 GB VRAM. We recommend: Whisper medium, Qwen 2.5 3B."
- Step 3: One primary button "Install recommended" and a secondary "Choose my own."
- Step 4: Sample link input prefilled with a public reel the user can test.
- Stepper at the top in the Reference B style.

### 2. Model Hub
- Header: "Models" with a short line: "Everything runs on your PC. Download once."
- Three sections: Speech to text, Speaker detection, Summary (LLM). Each section is a horizontal row of model cards.
- Model card: name, one-line description, size on disk, speed and accuracy bars, RAM and VRAM needs, language chips (English, Hindi), and a status button.
- Status button states: Download (accent outline), Downloading (progress bar with speed and ETA, plus pause and cancel icons), Installed (check icon and "Use this" or "Active" badge), Failed (warning color with "Retry").
- "Recommended for your PC" badge on one card per section, with a tooltip explaining why.
- Active model has an accent left border on its card.
- Downloads continue when the user leaves this screen. A small download indicator appears in the icon rail.

### 3. Home (paste)
- Reference A hero banner, shortened to about 240 px tall, with a soft illustration.
- Centered large input: "Paste a YouTube or Instagram link (Ctrl+V)".
- Platform chip appears inside the input when a link is recognized (YouTube red, Instagram gradient).
- Below the banner: "Recent jobs" as a horizontal card row (Reference A card style).
- Right-side Link Stack panel slides in when there are 2 or more links (see file 04).
- Empty state: an illustration and "Paste your first link to get a transcript."

### 4. Processing
- Reference B stepper at the top: Download, Audio, Transcribe, Speakers, Summary, Save. Active step has accent underline. Completed steps show a check.
- Main card: current stage name, a determinate progress bar, ETA, and a Cancel button.
- Live transcript preview below the card: text streams in with a soft fade. Speaker avatars appear as speakers are detected.
- Footer (Reference B style): "Step 3 of 6" with a thin accent progress bar, and totals on the right: video title, duration, and elapsed time. Buttons: "Cancel" (outlined) and "Open when done" (primary, disabled until finished).
- Queue preview on the right when more jobs are waiting.

### 5. Job View
- Header: thumbnail, title, platform chip, date, duration, language chip, speaker count.
- Tabs (Reference B pill style): Transcript, Summary, Speakers, AI-Ready.
- Transcript tab: speaker-colored message blocks. Each block has an avatar, speaker label, and timestamp. Virtualized list for long videos. Search within transcript (Ctrl+F). Hindi text uses Nirmala UI with correct line height.
- Summary tab: sections for overall summary, key points, per-speaker summaries, action items. Each section is a collapsible card.
- Speakers tab: avatar stack at top. Table below with Person A/B/C, segment count, talk-time bar, and inline rename field. Merge and reassign actions in a row menu.
- AI-Ready tab: preview box with a large primary "Copy AI-Ready text" button, then three buttons: Open ChatGPT, Open Claude, Open Grok. Show a green success animation after copy.

### 6. Library (Discord layout)
- Icon rail and secondary sidebar listing jobs grouped by date.
- Main area: search bar, filter pills (All, YouTube, Instagram, English, Hindi), sort dropdown, and a grid of job cards (Reference A card style: thumbnail, title, status dot, speaker count, date).
- List toggle for dense view (table with the same columns).
- Multi-select with checkboxes. Bulk action bar slides up from the bottom with Delete and Open folder.
- Empty state: "No transcripts yet. Paste a link to start."

### 7. Calendar
- Month grid with pill navigation (previous, next, today) at the top.
- Each day cell: day number, and two small badges: a red YouTube dot with count, and a pink-gradient Instagram dot with count.
- Days with jobs have a subtle accent background.
- Clicking a day opens a slide-in right panel (Reference B collapsible cards) with that day's jobs.
- Keyboard: arrow keys move between days, PageUp and PageDown change months.

### 8. Settings
- Left sub-navigation (Reference B grey panel): Transcription, Summary, Speakers, Storage, Browser, Privacy, Appearance, About.
- Each setting has a title, a one-line plain-language description, and a control (toggle, segmented control, select, or input).
- Privacy panel: list of network connections with a green "local only" badge for each safe item.
- Danger zone at the bottom: "Delete all data" in red with a confirmation dialog that requires typing DELETE.

### 9. Help and Logs
- Help: First Run guide (cards with screenshots), links to README, community, and report-an-issue.
- Logs: list of recent errors with timestamp, stage, and a "Copy error details" button. "Open logs folder" button.

## 4. Components to build once (design system)
- Button (primary, secondary, ghost, danger; sizes sm, md, lg; loading state)
- Input and search field (with platform chip slot)
- Pill and chip (filter, status, platform, language)
- Card (default, interactive, selected)
- Avatar and avatar stack (with overflow chip)
- Progress bar (determinate, indeterminate, with speed and ETA label)
- Stepper (horizontal, Reference B style)
- Tabs (pill style)
- Toast (success, error, info) with auto-dismiss
- Dialog and confirmation dialog (Radix)
- Slide-in panel (Radix Dialog as a side sheet)
- Skeleton loader
- Empty state (illustration slot, title, body, action)
- Tooltip (Radix)
- Toggle, segmented control, select

## 5. Polish checklist (must pass before release)
- No layout shift when content loads (reserve space with skeletons)
- No truncated Hindi text (test long Devanagari titles)
- Smooth scrolling in long transcripts at 60 fps
- Every interactive element has hover, pressed, focus, and disabled states
- Icon-only buttons have accessible labels
- Contrast at least WCAG AA in both themes
- Empty, loading, error, and success state for every screen
- Consistent 8 px spacing (no odd margins)
- Custom app icon, splash screen, and window title bar that matches the theme
