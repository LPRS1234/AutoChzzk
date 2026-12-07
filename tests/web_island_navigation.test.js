const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("the new-tab shortcut opens and dismisses the island in the same tab", async () => {
  const root = "chrome-extension://test/";
  const updates = [];
  const chrome = {
    runtime: { getURL: file => root + file, onMessage: { addListener() {} } },
    scripting: { async executeScript() { throw new Error("Restricted page"); } },
    tabs: { async update(id, { url }) { updates.push([id, url]); } },
  };
  const context = vm.createContext({ chrome });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../autochzzk-web/web-monitor.js"), "utf8"), context);
  await context.toggleIsland({ id: 17, url: "about:blank", pendingUrl: "chrome://newtab/" });
  assert.deepEqual(updates, [[17, root + "island.html#new-tab"]]);
  await context.toggleIsland({ id: 17, url: updates[0][1] });
  assert.deepEqual(updates[1], [17, "chrome://newtab/"]);
});
