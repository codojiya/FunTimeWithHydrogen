function cleanUrl(raw) {
  try {
    const u = new URL(raw);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0];
      return id ? `https://youtube.com/watch?v=${id}` : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/')[2];
        return id ? `https://youtube.com/shorts/${id}` : null;
      }
      if (u.pathname === '/watch') {
        const v = u.searchParams.get('v');
        return v ? `https://youtube.com/watch?v=${v}` : null;
      }
    }
    if (host === 'instagram.com') {
      const m = u.pathname.match(/^\/(reel|p|tv)\/([^/]+)/);
      return m ? `https://instagram.com/${m[1]}/${m[2]}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

document.addEventListener('DOMContentLoaded', async () => {
  const titleEl = document.getElementById('pageTitle');
  const urlEl = document.getElementById('pageUrl');
  const sendBtn = document.getElementById('sendBtn');
  const statusEl = document.getElementById('status');

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const cleaned = cleanUrl(tab?.url || '');

  if (!cleaned) {
    titleEl.textContent = 'Not a supported video page';
    urlEl.textContent = 'Open a YouTube video/Short or Instagram Reel.';
    return;
  }

  titleEl.textContent = tab?.title || 'Detected video';
  urlEl.textContent = cleaned;
  sendBtn.disabled = false;

  sendBtn.addEventListener('click', async () => {
    sendBtn.disabled = true;
    statusEl.textContent = 'Sending...';

    const res = await chrome.runtime.sendMessage({ type: 'SEND_LINK', url: cleaned });
    if (res?.ok) {
      statusEl.textContent = 'Sent to Video Transcriber!';
    } else {
      await navigator.clipboard.writeText(cleaned);
      statusEl.textContent = 'App not found. Copied link — paste in Video Transcriber (Ctrl+V).';
    }
    sendBtn.disabled = false;
  });
});
