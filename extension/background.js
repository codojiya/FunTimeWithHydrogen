const HOST_NAME = 'com.videotranscriber.bridge';
let sentCount = 0;

function isSupportedUrl(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') return u.pathname.length > 1;
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      return (
        (u.pathname === '/watch' && u.searchParams.has('v')) ||
        u.pathname.startsWith('/shorts/')
      );
    }
    if (host === 'instagram.com') {
      return /^\/(reel|p|tv)\/[^/]+/.test(u.pathname);
    }
  } catch {
    return false;
  }
  return false;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'send-to-video-transcriber',
    title: 'Send to Video Transcriber',
    contexts: ['link', 'page'],
    documentUrlPatterns: [
      '*://*.youtube.com/*',
      '*://youtu.be/*',
      '*://*.instagram.com/*'
    ]
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const targetUrl = info.linkUrl || info.pageUrl || tab?.url;
  if (!isSupportedUrl(targetUrl)) return;
  sendToDesktopApp(targetUrl);
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'SEND_LINK') {
    sendToDesktopApp(msg.url).then(sendResponse);
    return true;
  }
});

function sendToDesktopApp(url) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendNativeMessage(HOST_NAME, { url }, (response) => {
        if (chrome.runtime.lastError || !response?.ok) {
          resolve({
            ok: false,
            error: chrome.runtime.lastError?.message || response?.error || 'Bridge unavailable'
          });
        } else {
          sentCount += 1;
          chrome.action.setBadgeText({ text: String(sentCount) });
          chrome.action.setBadgeBackgroundColor({ color: '#F0325A' });
          resolve({ ok: true, queued: response.queued || 1 });
        }
      });
    } catch (e) {
      resolve({ ok: false, error: String(e) });
    }
  });
}
