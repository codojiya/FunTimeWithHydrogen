"""Media download wrapper using yt-dlp with Instagram/YouTube isolation and fallbacks."""

import glob
import os
import re
import urllib.request
from typing import Any, Dict, Optional, Tuple


def _try_instagram_embed(url: str, output_dir: str) -> Optional[Tuple[str, str, float]]:
    """Best-effort fallback for public Instagram reels via the /embed/ page."""
    if "instagram.com/" not in url.lower():
        return None
    embed_url = url.rstrip("/") + "/embed/"
    req = urllib.request.Request(
        embed_url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            )
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read().decode("utf-8", errors="replace")
    except Exception:
        return None

    m = re.search(r'"video_url"\s*:\s*"([^"]+)"', body)
    if not m:
        return None

    video_url = m.group(1).replace("\\u0026", "&").replace("\\/", "/")
    out_path = os.path.join(output_dir, "source.mp4")
    vreq = urllib.request.Request(video_url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(vreq, timeout=60) as vresp, open(out_path, "wb") as out:
        while True:
            chunk = vresp.read(65536)
            if not chunk:
                break
            out.write(chunk)
    return (out_path, "Instagram Reel", 0.0)


def _resolve_downloaded_file(prepared: str, output_dir: str) -> str:
    """Locate the actual downloaded file even if yt-dlp merged to a different extension."""
    if prepared and os.path.exists(prepared) and os.path.getsize(prepared) > 0:
        return prepared
    matches = [
        p
        for p in glob.glob(os.path.join(output_dir, "source.*"))
        if not p.endswith(".part") and os.path.getsize(p) > 0
    ]
    if matches:
        return matches[0]
    raise RuntimeError("Download finished but no media file was found on disk.")


def build_ydl_opts(
    url: str,
    out_template: str,
    cookie_source: str = "none",
    cookies_file: str = "",
    hook: Optional[Any] = None,
    player_clients: Optional[list] = None,
) -> Dict[str, Any]:
    """Build yt-dlp options, isolating Instagram cookies from YouTube."""
    opts: Dict[str, Any] = {
        "format": "bestaudio*/best/bestvideo+bestaudio",
        "outtmpl": out_template,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "retries": 3,
        "fragment_retries": 3,
    }
    if hook:
        opts["progress_hooks"] = [hook]

    if "instagram.com" in url.lower():
        if cookies_file and os.path.exists(cookies_file.strip()):
            opts["cookiefile"] = cookies_file.strip()
        elif cookie_source and cookie_source != "none":
            opts["cookiesfrombrowser"] = (cookie_source,)
    elif player_clients:
        opts["extractor_args"] = {"youtube": {"player_client": player_clients}}

    return opts


def download_media(
    url: str,
    output_dir: str,
    cookie_source: str = "none",
    cookies_file: str = "",
    progress_cb: Optional[Any] = None,
) -> Tuple[str, str, float]:
    """Download media with yt-dlp and return (file_path, title, duration_seconds)."""
    import yt_dlp  # type: ignore

    os.makedirs(output_dir, exist_ok=True)
    out_template = os.path.join(output_dir, "source.%(ext)s")

    def hook(d: Dict[str, Any]) -> None:
        if progress_cb and d.get("status") == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            downloaded = d.get("downloaded_bytes") or 0
            if total > 0:
                pct = (downloaded / total) * 100.0
                progress_cb(pct, d.get("eta"))

    ydl_opts = build_ydl_opts(url, out_template, cookie_source, cookies_file, hook=hook)

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            filename = _resolve_downloaded_file(ydl.prepare_filename(info), output_dir)
            title = info.get("title") or "Untitled Video"
            duration = float(info.get("duration") or 0.0)
            return (filename, title, duration)
    except Exception as exc:
        msg = str(exc)
        if "dpapi" in msg.lower():
            raise RuntimeError(
                "Windows Chrome/Edge/Brave encrypts cookies with App-Bound Encryption (DPAPI). "
                "Please export cookies.txt and select it in Settings -> Storage, or use Firefox."
            ) from exc
        if "cookie database" in msg.lower():
            browser_name = cookie_source.capitalize() if cookie_source != "none" else "Browser"
            raise RuntimeError(
                f"{browser_name} is currently open and locking its cookies on Windows. "
                f"Close {browser_name} completely and retry, or use cookies.txt in Settings -> Storage."
            ) from exc

        if "instagram.com" in url.lower():
            fallback = _try_instagram_embed(url, output_dir)
            if fallback:
                return fallback
        else:
            # YouTube fallback client retry if default web client hits a format/reload error
            for clients in (["android", "web"], ["tv"]):
                try:
                    retry_opts = build_ydl_opts(
                        url, out_template, cookie_source, cookies_file, hook=hook, player_clients=clients
                    )
                    with yt_dlp.YoutubeDL(retry_opts) as ydl:
                        info = ydl.extract_info(url, download=True)
                        filename = _resolve_downloaded_file(ydl.prepare_filename(info), output_dir)
                        title = info.get("title") or "Untitled Video"
                        duration = float(info.get("duration") or 0.0)
                        return (filename, title, duration)
                except Exception:
                    continue

        raise
