const channelPattern = /^[0-9a-f]{32}$/;
const leaseDuration = 15000;
let nextWebPoll = 0;

async function recordDesktop(response) {
  const selected = response.desktopChannels !== null;
  const until = selected ? Date.now() + leaseDuration : 0;
  await chrome.storage.session.set({ desktopUntil: until });
  if (selected && response.desktopChannels) {
    const { desktopChannels = {} } = await chrome.storage.local.get("desktopChannels");
    if (JSON.stringify(desktopChannels) !== JSON.stringify(response.desktopChannels)) {
      await chrome.storage.local.set({ desktopChannels: response.desktopChannels });
    }
  }
}

async function getWebState() {
  await storageReady;
  const [local, session] = await Promise.all([
    chrome.storage.local.get(null), chrome.storage.session.get(["desktopUntil", "webStatus"])
  ]);
  const channels = { ...local.desktopChannels };
  for (const [key, name] of Object.entries(local)) {
    if (key.startsWith("channel-")) channels[key.slice(8)] = name;
  }
  return {
    desktop: Date.now() < (session.desktopUntil || 0),
    channels: Object.entries(channels).filter(([id]) => channelPattern.test(id)).map(([id, name]) => ({
      id, name, inherited: Object.hasOwn(local.desktopChannels || {}, id),
      status: session.webStatus?.[id]?.status || "UNKNOWN"
    }))
  };
}

async function chzzkContent(path) {
  const response = await fetch("https://api.chzzk.naver.com/" + path, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error("치지직 응답을 받지 못했습니다.");
  const result = await response.json();
  if (result.code !== 200 || !result.content) throw new Error("채널 정보를 확인할 수 없습니다.");
  return result.content;
}

async function pollWebChannels() {
  if (Date.now() < nextWebPoll) return;
  nextWebPoll = Date.now() + 2000;
  const { channels, desktop } = await getWebState();
  const { webStatus = {} } = await chrome.storage.session.get("webStatus");
  const previousCount = Object.keys(webStatus).length;
  const ids = new Set(channels.map(channel => channel.id));
  for (const id of Object.keys(webStatus)) if (!ids.has(id)) delete webStatus[id];
  const due = channels.filter(({ id }) => Date.now() - (webStatus[id]?.checked || 0) >= 30000
    || webStatus[id]?.desktop !== desktop).slice(0, 8);
  const results = await Promise.all(due.map(async ({ id }) => {
    try { return (await chzzkContent("polling/v3.1/channels/" + id + "/live-status")).status; }
    catch { return "UNKNOWN"; }
  }));
  for (const [index, { id }] of due.entries()) {
    const status = results[index];
    const previous = webStatus[id] || {};
    if (status !== "OPEN" && status !== "CLOSE") {
      webStatus[id] = { ...previous, checked: Date.now(), status: "UNKNOWN", desktop,
        needsTakeover: previous.needsTakeover || previous.desktop };
      continue;
    }
    const url = "https://chzzk.naver.com/live/" + id;
    if (!desktop && status === "OPEN" && (previous.confirmed !== status || previous.desktop || previous.needsTakeover)) {
      if (!(await chrome.tabs.query({ url })).length) {
        const tab = await chrome.tabs.create({ url, active: false });
        await rememberAutoOpenedTab(tab.id);
        requestAutoplay(tab.id).catch(() => {});
      }
    }
    if (!desktop && status === "CLOSE") await closeAutoOpenedTabs(url);
    webStatus[id] = { status, confirmed: status, checked: Date.now(), desktop };
  }
  if (due.length || Object.keys(webStatus).length !== previousCount)
    await chrome.storage.session.set({ webStatus });
}

async function toggleIsland(tab) {
  const url = tab?.pendingUrl || tab?.url || "";
  const newTabMenu = chrome.runtime.getURL("island.html") + "#new-tab";
  if (url === newTabMenu) {
    await chrome.tabs.update(tab.id, { url: "chrome://newtab/" });
    return;
  }
  if (url === chrome.runtime.getURL("newtab.html") || /^chrome(?:-search)?:\/\/(?:newtab|new-tab-page|local-ntp)(?:[/?#]|$)/.test(url)) {
    await chrome.tabs.update(tab.id, { url: newTabMenu });
    return;
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["island.js", "toggle-island.js"] });
  } catch {
    await chrome.tabs.create({ url: chrome.runtime.getURL("island.html") });
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !message?.type?.startsWith("island-")) return;
  (async () => {
    if (message.type === "island-state") return getWebState();
    if (message.type === "island-options") return chrome.runtime.openOptionsPage();
    if (message.type === "island-search") {
      const keyword = message.keyword?.trim();
      if (!keyword) throw new Error("채널명을 입력해 주세요.");
      const query = new URLSearchParams({ keyword, offset: "0", size: "10" });
      const content = await chzzkContent("service/v1/search/channels?" + query);
      if (!Array.isArray(content.data)) throw new Error("검색 결과를 확인할 수 없습니다.");
      return content.data.map(row => row?.channel)
        .filter(channel => channelPattern.test(channel?.channelId) && typeof channel.channelName === "string")
        .map(channel => ({ id: channel.channelId, name: channel.channelName }));
    }
    const id = message.id;
    if (!channelPattern.test(id)) throw new Error("채널 주소 또는 32자리 ID를 확인해 주세요.");
    if (message.type === "island-add") {
      const channel = await chzzkContent("service/v1/channels/" + id);
      if (!channel.channelName) throw new Error("채널 이름을 확인할 수 없습니다.");
      await chrome.storage.local.set({ ["channel-" + id]: channel.channelName });
    } else if (message.type === "island-remove") {
      await chrome.storage.local.remove("channel-" + id);
    }
    nextWebPoll = 0;
    reportOpenChzzkLives().catch(() => {});
    return getWebState();
  })().then(value => reply({ value }), error => reply({ error: error.message }));
  return true;
});
