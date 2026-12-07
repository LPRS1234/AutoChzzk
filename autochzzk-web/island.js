globalThis.toggleAutoChzzkIsland = () => {
  if (globalThis.closeAutoChzzkIsland) return globalThis.closeAutoChzzkIsland();
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>
    :host{all:initial}*{box-sizing:border-box}section{color-scheme:dark;position:fixed;z-index:2147483647;top:10px;left:50%;transform:translateX(-50%);width:min(480px,calc(100vw - 20px));max-height:85vh;overflow:auto;background:#0c100f;color:#f0f5f3;border:1px solid #34413b;border-radius:26px;box-shadow:0 18px 55px #0008;padding:20px;font:14px/1.5 system-ui,"Malgun Gothic",sans-serif;animation:appear .27s ease-out}
    header,form,li,footer{display:flex;align-items:center;gap:8px}header{justify-content:space-between}h1{font-size:21px;margin:0;letter-spacing:-.6px}small{color:#8ee0b9}form{margin:20px 0 12px}input,button{font:inherit;border-radius:12px;padding:8px 12px;border:1px solid #34413b}input{min-width:0;flex:1;color:#fff;background:#171e1b}button{cursor:pointer;background:#202923;color:#eef6f1}form button{background:#a7edc9;color:#11291b;font-weight:bold}ul{padding:0;margin:0;list-style:none}li{background:#18201c;border-radius:14px;padding:10px 12px;margin:6px 0}li a{flex:1;color:inherit;text-decoration:none;overflow-wrap:anywhere}li span{font-size:12px;color:#adb9b2}li .live{color:#88f4b7}footer{justify-content:space-between;margin-top:15px;color:#a8b7af}footer span{font-size:12px}p:empty{display:none}@keyframes appear{from{opacity:0;transform:translate(-50%,-12px) scale(.96)}}@media(prefers-reduced-motion:reduce){section{animation:none}}
    </style><section role="dialog" aria-label="AutoChzzk 방송 메뉴"><header><div><small>치지직 방송</small><h1>AutoChzzk</h1></div><button id="close" aria-label="메뉴 닫기">닫기</button></header><form><input aria-label="치지직 채널 주소 또는 ID" placeholder="채널 주소 또는 ID" required><button>추가</button></form><p role="status"></p><ul></ul><footer><span></span><button id="options">연결 · 음량 설정</button></footer></section>`;
  (document.body || document.documentElement).append(host);
  const find = selector => root.querySelector(selector);
  const request = async (type, id) => {
    const result = await chrome.runtime.sendMessage({ type: "island-" + type, id });
    if (result.error) throw new Error(result.error);
    return result.value;
  };
  let last = "";
  async function refresh() {
    try {
      const state = await request("state");
      if (last === JSON.stringify(state)) return;
      last = JSON.stringify(state);
      find("footer span").textContent = state.desktop ? "데스크톱 앱이 탭 제어 중" : "웹 확장이 탭 제어 중";
      const list = find("ul");
      list.replaceChildren();
      if (!state.channels.length) list.textContent = "감지할 채널을 추가하세요.";
      for (const channel of state.channels) {
        const row = document.createElement("li");
        const link = document.createElement("a");
        link.textContent = channel.name;
        link.href = "https://chzzk.naver.com/live/" + channel.id;
        link.target = "_blank";
        link.rel = "noopener";
        const status = document.createElement("span");
        status.textContent = ({OPEN:"● 방송 중", CLOSE:"오프라인"})[channel.status] || "확인 중";
        if (channel.status === "OPEN") status.className = "live";
        row.append(link, status);
        if (!channel.inherited) {
          const remove = document.createElement("button");
          remove.textContent = "삭제";
          remove.onclick = async () => {
            try { await request("remove", channel.id); await refresh(); }
            catch (error) { find("p").textContent = error.message; }
          };
          row.append(remove);
        }
        list.append(row);
      }
    } catch { find("p").textContent = "확장 연결을 확인해 주세요."; }
  }
  find("form").onsubmit = async event => {
    event.preventDefault();
    const input = find("input");
    const id = input.value.trim().match(/^(?:https?:\/\/chzzk\.naver\.com\/(?:live\/)?)?([a-f\d]{32})(?:[/?#].*)?$/i)?.[1];
    try {
      await request("add", id?.toLowerCase());
      input.value = "";
      find("p").textContent = "";
      await refresh();
    } catch (error) { find("p").textContent = error.message; }
  };
  const previous = document.activeElement;
  const timer = setInterval(refresh, 3000);
  const close = () => {
    clearInterval(timer);
    host.remove();
    document.removeEventListener("keydown", escape, true);
    delete globalThis.closeAutoChzzkIsland;
    if (location.href === chrome.runtime.getURL("island.html") + "#new-tab") {
      chrome.tabs.getCurrent().then(tab => chrome.tabs.update(tab.id, { url: "chrome://newtab/" }));
    } else if (location.href === chrome.runtime.getURL("island.html")) window.close();
    else previous?.focus();
  };
  const escape = event => { if (event.key === "Escape") close(); };
  globalThis.closeAutoChzzkIsland = close;
  document.addEventListener("keydown", escape, true);
  find("#close").onclick = close;
  find("#options").onclick = () => request("options");
  find("input").focus();
  refresh();
};
