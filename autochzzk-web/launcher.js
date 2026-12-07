(() => {
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>
    :host { all: initial }
    button { position: fixed; z-index: 2147483646; top: 0; left: 50%; transform: translateX(-50%);
      display: flex; align-items: center; gap: 6px; height: 32px; padding: 2px 14px;
      background: #101613; color: #eef6f1; border: 1px solid #45574c; border-top: 0;
      border-radius: 0 0 16px 16px; box-shadow: 0 3px 12px #0004; cursor: pointer;
      font: 650 12px/1 system-ui, sans-serif }
    button:hover, button:focus-visible { background: #24332a }
    img { width: 24px; height: 24px; object-fit: contain }
  </style><button type="button" aria-label="AutoChzzk 섬 메뉴 열기" title="AutoChzzk 섬 메뉴 (Alt+M)"><img alt=""><span>AutoChzzk</span></button>`;
  root.querySelector("img").src = chrome.runtime.getURL("logo.png");
  root.querySelector("button").onclick = () => {
    if (location.href === chrome.runtime.getURL("newtab.html")) {
      location.replace(chrome.runtime.getURL("island.html") + "#new-tab");
    } else {
      globalThis.toggleAutoChzzkIsland();
    }
  };
  (document.body || document.documentElement).append(host);
})();
