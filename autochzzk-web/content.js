// Runs inside each CHZZK live page and wakes the service worker while the tab exists.
// A tab can temporarily retain an old script after the extension is reloaded.
// In that case Chrome invalidates its runtime context before the tab refreshes.
const heartbeat = () => {
  try {
    if (!chrome.runtime?.id) return;
    const request = chrome.runtime.sendMessage({ type: "live-tab-heartbeat" });
    request?.catch(() => {});
  } catch {
    // The old extension context is gone; the refreshed script will reconnect.
  }
};
heartbeat();
setInterval(() => {
  heartbeat();
  if (!monitorPlayer || !chrome.runtime?.id || !location.pathname.startsWith("/live/")) return;
  applyStartVolume(document.querySelector("video"));
  const skip = findPlayerButton(/^(?:광고\s*)?건너뛰기$|^skip ads?$/i);
  if (skip) {
    if (skip !== lastSkipButton) {
      lastSkipButton = skip;
      skip.click();
      requestAutoplay();
    }
  } else {
    lastSkipButton = null;
    if (!playbackStarted && !autoplayRequested) tryAutoplay();
  }
}, 2000);

let monitorPlayer = false;
let startVolume;
const initializedVideos = new WeakSet();

function applyStartVolume(video) {
  if (!video || startVolume === undefined || initializedVideos.has(video)) return;
  video.volume = startVolume / 100;
  video.muted = startVolume === 0;
  initializedVideos.add(video);
}
let playbackStarted = false;
let lastSkipButton = null;
let autoplayRequested = false;
let autoplayRetryTimer = null;
let autoplayStopTimer = null;

const AUTOPLAY_RETRY_INTERVAL_MS = 1_000;
const AUTOPLAY_RETRY_DURATION_MS = 30_000;

function findPlayerButton(pattern) {
  return [...document.querySelectorAll('button, [role="button"]')].find((button) =>
    !button.disabled && button.getAttribute("aria-disabled") !== "true" &&
    button.getClientRects().length > 0 &&
    getComputedStyle(button).visibility === "visible" &&
    [button.getAttribute("aria-label"), button.getAttribute("title"), button.textContent]
      .some((label) => label && pattern.test(label.trim()))
  );
}

function tryAutoplay() {
  const video = document.querySelector("video");
  applyStartVolume(video);
  if (video && !video.paused) {
    playbackStarted = true;
    return;
  }
  const playButton = findPlayerButton(/^(?:재생(?:하기)?|(?:방송|라이브|동영상)\s*(?:시작|재생)(?:하기)?|play)$/i);
  if (!video) {
    playButton?.click();
    return;
  }

  // Chrome always permits muted autoplay, including in a background tab.
  // Keep all three values aligned because the CHZZK player may inspect either
  // the DOM attribute or the current/default media properties while mounting.
  if (startVolume === undefined) {
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("muted", "");
  }
  video.autoplay = true;

  playButton?.click();
  const playRequest = video.play();
  playRequest?.catch((error) => {
    if (error?.name === "NotAllowedError" && video.paused && !video.muted) {
      video.muted = true;
      video.play()?.catch(() => {});
    }
  });
}

function stopAutoplayRetries() {
  if (autoplayRetryTimer !== null) clearInterval(autoplayRetryTimer);
  if (autoplayStopTimer !== null) clearTimeout(autoplayStopTimer);
  autoplayRetryTimer = null;
  autoplayStopTimer = null;
  autoplayRequested = false;
}

function requestAutoplay() {
  monitorPlayer = true;
  if (autoplayRequested) return;
  autoplayRequested = true;
  autoplayRetryTimer = setInterval(tryAutoplay, AUTOPLAY_RETRY_INTERVAL_MS);
  autoplayStopTimer = setTimeout(stopAutoplayRetries, AUTOPLAY_RETRY_DURATION_MS);
  tryAutoplay();
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "attempt-autoplay") return;
  if (!monitorPlayer && Number.isInteger(message.startVolume) && message.startVolume >= 0 && message.startVolume <= 100) {
    startVolume = message.startVolume;
  }
  requestAutoplay();
});
