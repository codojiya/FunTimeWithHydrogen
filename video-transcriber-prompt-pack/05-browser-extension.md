# 05: Browser Extension (Brave, Edge, and Chrome)

## Goal
When the user is on a YouTube or Instagram page in Brave, Edge, or Chrome, one click sends that link to the desktop app. The app receives it even when it is closed. If that is not possible on the user's machine, fall back to copying the link to the clipboard so the app can pick it up.

## Feasibility (read this before building)
- Brave, Edge, and Chrome are all Chromium-based and support **Manifest V3** extensions. One extension works in all three.
- Extensions cannot launch arbitrary programs directly. They can talk to a **native messaging host**: a small program registered on the user's PC. The browser starts the host and passes messages over stdin and stdout.
- To register the host, write a JSON manifest and a registry key under the user's account (no admin needed):
  - Chrome: `HKCU\Software\Google\Chrome\NativeMessagingHosts\com.videotranscriber.bridge`
  - Edge: `HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.videotranscriber.bridge`
  - Brave: `HKCU\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\com.videotranscriber.bridge`
- The registry value points to the JSON manifest, which lists the host executable path and the allowed extension ID.
- Verify these paths against current browser documentation before coding. If one browser differs, state it clearly.

**Conclusion:** Possible. Implement it with the native messaging approach below. Keep the clipboard fallback as well.

## Architecture

```
[Browser extension]  --native messaging-->  [videotranscriber-bridge.exe]  --localhost IPC-->  [Desktop app]
   (MV3 popup + context menu)                 (tiny Rust binary)                               (single instance)
```

1. **Extension** (`extension/`): Manifest V3 with a toolbar button, a right-click menu item "Send to Video Transcriber," and a popup showing the current page's link.
2. **Bridge** (`bridge/`, Rust binary, under 2 MB): reads one message from stdin, validates it against the same link rules as file 04, and forwards it to the running app.
3. **App IPC:** the desktop app listens on `127.0.0.1` on a random high port written to `%APPDATA%\VideoTranscriber\ipc.json`. Requests must include a shared secret token stored in Windows Credential Manager. Only localhost connections are accepted.
4. **If the app is closed:** the bridge launches the desktop app with the link as a command-line argument (`VideoTranscriber.exe --add-link <url>`). The single-instance plugin hands it to the new process, which adds it to the stack and opens the Home screen.
5. **Response:** the bridge replies to the extension with `{ "ok": true, "queued": 3 }` or a plain-language error.

## Extension behavior
- Toolbar button shows a small badge with the number of links sent in the last few minutes.
- Popup shows: detected link, title (from the page), a "Send to app" button, and status ("Sent" or "App not found. Link copied to clipboard instead.").
- Context menu on any link to YouTube or Instagram: "Send to Video Transcriber."
- The extension requests only these permissions: `nativeMessaging`, `activeTab`, `contextMenus`, `clipboardWrite`. No `<all_urls>` and no browsing history access.
- Host permissions only for `*://*.youtube.com/*`, `*://youtu.be/*`, and `*://*.instagram.com/*`.
- The extension never reads page content beyond the URL and title of the active tab.

## Fallback (always implemented)
If native messaging is not registered or the bridge fails:
- The extension copies the cleaned link to the clipboard using `navigator.clipboard.writeText` (user-initiated click).
- It shows: "Copied. Paste it in Video Transcriber (Ctrl+V)."
- The app's clipboard watcher (if enabled) adds it to the stack automatically.

## Installation flow (put in the app's Settings and in the README)
1. Settings > Browser > "Connect browsers." The app shows a list: Chrome, Edge, Brave, each with a Connect button.
2. The app writes the native host manifest and registry keys for the chosen browsers (per-user, no admin).
3. The user loads the unpacked extension from the `extension/` folder (developer mode is required for unpacked extensions unless published to a store). Show screenshots of exactly where to click in each browser.
4. "Test connection" sends a sample link and checks for the response.
5. "Disconnect" removes the registry keys and manifests.

Note for the community release: the extension will need to be loaded in developer mode unless published to the Chrome Web Store or Edge Add-ons. Document this honestly. Publishing is optional and comes later.

## Security rules
- Native host accepts only messages from the known extension ID (set in the manifest `allowed_origins`).
- IPC requires the shared secret. Reject requests without it.
- Maximum message size of 4 KB. Reject anything larger.
- Only URLs that pass the cleaning rules in file 04 are forwarded. Other content is dropped.
- Log only the canonical link ID, not the full URL with parameters.

## Build order for this feature
1. Link cleaning and tests in Rust (file 04).
2. Single-instance plugin and the `--add-link` argument.
3. Localhost IPC with the shared secret.
4. Native host binary and stdin and stdout protocol.
5. Extension popup and context menu, with clipboard fallback working first.
6. Settings "Connect browsers" flow and registry writes.
7. Test in Chrome, then Edge, then Brave. Test with the app closed and open.
