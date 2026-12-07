globalThis.toggleAutoChzzkIsland = () => {
  if (globalThis.closeAutoChzzkIsland) return globalThis.closeAutoChzzkIsland();
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>
    :host { all: initial; font-size: medium } * { box-sizing: border-box }
    section { position: fixed; z-index: 2147483647; top: 1%; left: 50%; transform: translateX(-50%);
      width: 27%; max-width: 28em; max-height: 66%; overflow: auto; color-scheme: dark; background: #0c100f;
      color: #f0f5f3; border: thin solid #34413b; border-radius: 1.35em; padding: min(1.25%, 1em);
      box-shadow: 0 1em 3em #0008; font: 82%/1.4 system-ui, "Malgun Gothic", sans-serif }
    @media (max-width: 64em) { section { width: 42%; padding: 1.5% } }
    @media (max-width: 40em) { section { width: 84%; padding: 3%; max-height: 72% } }
    header, form, li, footer { display: flex; align-items: center; gap: 2% }
    header, footer { justify-content: space-between } h1 { font-size: 138%; margin: 0 } small { color: #8ee0b9 }
    form { margin: 4% 0 2% } input, button { font: inherit; border-radius: .7em; padding: 1.5% 3%; border: thin solid #34413b }
    input { min-width: 0; flex: 1; color: #fff; background: #171e1b }
    button { cursor: pointer; background: #202923; color: #eef6f1 } form button { background: #a7edc9; color: #11291b; font-weight: bold }
    ul { padding: 0; margin: 0; list-style: none } li { background: #18201c; border-radius: .8em; padding: 1.5% 3%; margin: 1% 0 }
    li a, .result-name { flex: 1; color: inherit; text-decoration: none; overflow-wrap: anywhere }
    li span, footer span { font-size: 90%; color: #adb9b2 } li .live { color: #88f4b7 }
    footer { margin-top: 3% } p { margin: 2% 0 } p:empty { display: none }
    </style><section role="dialog" aria-label="AutoChzzk 방송 메뉴"><header><div><small>치지직 방송</small><h1>AutoChzzk</h1></div><button id="close" aria-label="메뉴 닫기">닫기</button></header>
    <form><input aria-label="채널명, 주소 또는 ID" placeholder="채널명, 주소 또는 ID" required><button>검색</button></form>
    <p role="status"></p><ul id="results" aria-label="채널 검색 결과"></ul><ul id="channels" aria-label="등록한 채널"></ul>
    <footer><span></span><button id="options">연결 · 음량 설정</button></footer></section>`;
  (document.body || document.documentElement).append(host);
  const find = selector => root.querySelector(selector);
  const request = async (type, fields = {}) => {
    const result = await chrome.runtime.sendMessage({ type: "island-" + type, ...fields });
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
      const list = find("#channels");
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
            try { await request("remove", { id: channel.id }); await refresh(); }
            catch (error) { find("p").textContent = error.message; }
          };
          row.append(remove);
        }
        list.append(row);
      }
    } catch { find("p").textContent = "확장 연결을 확인해 주세요."; }
  }
  const input = find("input");
  const results = find("#results");
  let revision = 0;
  function resetSearch() {
    revision++;
    results.replaceChildren();
    find("p").textContent = "";
  }
  input.oninput = resetSearch;
  async function addChannel(id, current) {
    await request("add", { id });
    if (current === revision) {
      input.value = "";
      resetSearch();
    }
    await refresh();
  }
  find("form").onsubmit = async event => {
    event.preventDefault();
    resetSearch();
    const current = revision;
    const id = input.value.trim().match(/^(?:https?:\/\/chzzk\.naver\.com\/(?:live\/)?)?([a-f\d]{32})(?:[/?#].*)?$/i)?.[1];
    try {
      if (id) {
        await addChannel(id.toLowerCase(), current);
        return;
      }
      find("p").textContent = "검색 중…";
      const matches = await request("search", { keyword: input.value.trim() });
      if (current !== revision) return;
      find("p").textContent = matches.length ? "추가할 채널을 선택하세요." : "검색 결과가 없습니다.";
      for (const channel of matches) {
        const row = document.createElement("li");
        const name = document.createElement("span");
        name.className = "result-name";
        name.textContent = channel.name;
        const add = document.createElement("button");
        add.textContent = "추가";
        add.setAttribute("aria-label", channel.name + " 추가");
        add.onclick = async () => {
          add.disabled = true;
          try { await addChannel(channel.id, current); }
          catch (error) {
            if (current === revision) find("p").textContent = error.message;
            add.disabled = false;
          }
        };
        row.append(name, add);
        results.append(row);
      }
    } catch (error) { if (current === revision) find("p").textContent = error.message; }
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
