/** Verify the bundled UI using a mocked native RPC bridge. Native window/audio checks remain separate. */
const { chromium } = require("playwright");
const { createServer } = require("node:http");
const { existsSync, readdirSync, mkdirSync, readFileSync } = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const repoRoot = path.resolve(__dirname, "../..");
const screenshotDir = path.join(__dirname, "screenshots");
const catalog = JSON.parse(readFileSync(path.join(repoRoot, "src/shared/background-catalog.generated.json"), "utf8"));
function resolveAppRoot() {
  if (process.env.E2E_APP_ROOT) return path.resolve(process.env.E2E_APP_ROOT);
  const buildDir = path.join(repoRoot, "build");
  for (const platform of readdirSync(buildDir)) {
    if (!platform.startsWith("dev-")) continue;
    for (const entry of readdirSync(path.join(buildDir, platform))) {
      for (const parts of [["Contents", "Resources", "app"], ["Resources", "app"]]) {
        const app = path.join(buildDir, platform, entry, ...parts);
        if (existsSync(path.join(app, "views"))) return app;
      }
    }
  }
  throw new Error("Build a dev app first: hutch electrobun build --env=dev");
}
const root = resolveAppRoot();
const server = createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = path.resolve(root, "." + pathname);
    if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
    const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".wav": "audio/wav" };
    const data = readFileSync(file);
    response.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    response.end(data);
  } catch { response.writeHead(404).end(); }
});
function bridge({ mode, reminderId = "stand", background }) {
  window.__electrobun = {};
  window.testRequests = [];
  const defaults = [
    { id: "stand", title: "起立", message: "站起来，舒展一下身体。", intervalMin: 45, durationSec: 10, enabled: true, sound: "bell", background: "9" },
    { id: "water", title: "喝水", message: "喝一口水，补充一点能量。", intervalMin: 60, durationSec: 10, enabled: true, sound: "ripple", background: "9" },
  ];
  const state = { settings: JSON.parse(localStorage.getItem("test-settings") || "null") || { reminders: defaults },
    running: true, remaining: { stand: 2700, water: 3600 }, stats: { date: "2026-12-03", total: 0, stand: 0, water: 0 }, error: null };
  for (const r of state.settings.reminders) state.remaining[r.id] = r.enabled ? r.intervalMin * 60 : null;
  const reminder = defaults.find(r => r.id === reminderId) || { id: "eyes", title: "休息眼睛", message: "看向远处，让眼睛休息一下。", intervalMin: 20, durationSec: 25, enabled: true, sound: "dawn", background: "1" };
  if (background !== undefined) reminder.background = background;
  const session = { id: "test-session", reminder, isTest: true, expiresAt: null };
  const send = value => window.__electrobun.receiveMessageFromHost(value);
  window.testHost = {
    state,
    broadcast: () => send({ type: "message", id: "stateChanged", payload: structuredClone(state) }),
    finishSoon: () => { session.expiresAt = Date.now() + 500; send({ type: "message", id: "started", payload: structuredClone(session) }); },
  };
  window.__electrobunHostBridge = {
    postMessage(raw) {
      const p = JSON.parse(raw); window.testRequests.push(p);
      if (p.type !== "request") return;
      let payload;
      switch (p.method) {
        case "getState": payload = state; break;
        case "saveSettings":
          state.settings = p.params;
          localStorage.setItem("test-settings", JSON.stringify(p.params));
          for (const r of state.settings.reminders) state.remaining[r.id] = r.enabled ? r.intervalMin * 60 : null;
          payload = state; break;
        case "togglePause": state.running = !state.running; payload = state; break;
        case "resetReminder": {
          const target = state.settings.reminders.find(r => r.id === p.params.id);
          if (!target) throw new Error("提醒不存在");
          state.remaining[target.id] = target.enabled ? target.intervalMin * 60 : null;
          payload = state; break;
        }
        case "testReminder": case "previewSound": case "stopPreview": case "dismiss": case "loadFailed": payload = true; break;
        case "getReminder": payload = session; break;
        case "ready": payload = true; break;
        default: throw new Error("Unexpected request: " + p.method);
      }
      setTimeout(() => {
        send({ type: "response", id: p.id, success: true, payload: structuredClone(payload) });
        if (mode === "reminder" && p.method === "ready") {
          session.expiresAt = Date.now() + session.reminder.durationSec * 1000;
          send({ type: "message", id: "started", payload: structuredClone(session) });
        }
      }, 0);
    },
  };
}
async function assertNoHorizontalOverflow(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}
(async () => {
  let browser;
  const errors = [], passed = [];
  mkdirSync(screenshotDir, { recursive: true });
  try {
    await new Promise((resolve, reject) => { server.once("error", reject); server.listen(Number(process.env.E2E_PORT || 0), "127.0.0.1", resolve); });
    const base = "http://127.0.0.1:" + server.address().port;
    const localChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM || (existsSync(localChrome) ? localChrome : chromium.executablePath()) });
    const page = await browser.newPage({ viewport: { width: 920, height: 700 } });
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(bridge, { mode: "console" });
    await page.goto(base + "/views/mainview/index.html");
    await page.waitForFunction(() => !document.getElementById("add-reminder").disabled);
    assert.equal(await page.locator(".page-head h1").innerText(), "STAND UP");
    assert.equal(await page.locator(".page-head h1").evaluate(e => e.getBoundingClientRect().width > 80), true);
    assert.equal(await page.getByText("提醒", { exact: true }).filter({ has: page.locator(".page-head") }).count(), 0);
    assert.equal(await page.locator(".reminder-row").count(), 2);
    assert.equal(await page.locator("#countdown").innerText(), "45:00");
    assert.equal(await page.locator(".sidebar").count(), 0);
    assert.equal(await page.getByText("立即测试全屏提醒").count(), 0);
    assert.equal(await page.getByText(/点击任意位置或按任意键/).count(), 0);
    assert.equal(await page.locator(".app-foot .reminder-hint").innerText(), "全屏提醒时，键盘空格或鼠标点击可立即退出提醒");
    assert.equal(await page.locator(".app-foot").innerText(), "全屏提醒时，键盘空格或鼠标点击可立即退出提醒\nSTAND UP");
    await page.screenshot({ path: path.join(screenshotDir, "reminders.png") });
    passed.push("two defaults and simplified interface");

    await page.getByRole("button", { name: "暂停", exact: true }).click();
    await page.getByRole("button", { name: "继续", exact: true }).waitFor();
    assert.equal(await page.locator("#run-state").innerText(), "已暂停");
    await page.getByRole("button", { name: "继续", exact: true }).click();
    await page.getByRole("button", { name: "暂停", exact: true }).waitFor();
    passed.push("pause/resume button changes label");

    await page.getByRole("switch", { name: "关闭起立提醒" }).click();
    await page.getByRole("switch", { name: "开启起立提醒" }).waitFor();
    assert.equal(await page.locator("#next-title").innerText(), "喝水");
    await page.getByRole("switch", { name: "关闭喝水提醒" }).click();
    await page.getByRole("switch", { name: "开启喝水提醒" }).waitFor();
    assert.equal(await page.locator("#countdown").innerText(), "--:--");
    await page.getByRole("switch", { name: "开启起立提醒" }).click();
    await page.getByRole("switch", { name: "关闭起立提醒" }).waitFor();
    await page.getByRole("switch", { name: "开启喝水提醒" }).click();
    await page.getByRole("switch", { name: "关闭喝水提醒" }).waitFor();
    passed.push("disable defaults, all-disabled state and re-enable");

    await page.getByRole("button", { name: "设置：起立", exact: true }).click();
    await page.locator("#interval-number").fill("30");
    await page.locator("#duration-number").fill("25");
    await page.evaluate(() => { window.testHost.state.remaining.stand = 2699; window.testHost.broadcast(); });
    assert.equal(await page.locator("#interval-number").inputValue(), "30");
    await page.getByRole("button", { name: "取消", exact: true }).click();
    assert.match(await page.locator('[data-id="stand"] .reminder-meta').innerText(), /45 分钟 · 10 秒/);
    passed.push("cancel draft and keep edits across host broadcasts");

    await page.getByRole("button", { name: "设置：起立", exact: true }).click();
    await page.locator("#interval-number").fill("30");
    await page.locator("#duration-number").fill("25");
    await page.getByLabel("清晨", { exact: true }).check();
    await page.getByRole("tab", { name: "提醒画面", exact: true }).click();
    assert.equal(await page.getByRole("radio").count(), catalog.length);
    assert.equal(await page.locator('[data-background="9"]').getAttribute("aria-checked"), "true");
    const savesBeforePreview = await page.evaluate(() => window.testRequests.filter(r => r.method === 'saveSettings').length);
    for (let offset = 0; offset < catalog.length; offset++) {
      const button = page.locator('[data-background]').nth(offset);
      await button.scrollIntoViewIfNeeded();
      await button.locator('img').evaluate(image => new Promise((resolve, reject) => {
        if (image.complete && image.naturalWidth > 0) resolve();
        else { image.addEventListener('load', resolve, {once:true}); image.addEventListener('error', reject, {once:true}); }
      }));
    }
    assert.equal(await page.locator('.dialog-content').evaluate(e => e.scrollHeight > e.clientHeight), true);
    assert.equal(await page.getByText(/新增图片放入/).count(), 0);
    assert.equal(await page.locator('.gallery-note').count(), 0);
    assert.equal(await page.locator('.background-expand').count(), catalog.length);
    assert.equal(await page.locator('.background-expand').nth(0).evaluate(e => getComputedStyle(e).opacity), '0');
    await page.locator('.background-card').nth(0).hover();
    assert.equal(await page.locator('.background-expand').nth(0).evaluate(e => getComputedStyle(e).opacity), '1');
    assert.equal(await page.locator('.background-expand').nth(0).getAttribute('aria-label'), '放大预览：' + catalog[0].label);
    await page.locator('[data-background="5"]').dblclick();
    await page.waitForFunction(() => document.getElementById('image-preview').open);
    assert.equal(await page.locator('#preview-title').innerText(), '5 / ' + catalog.length + ' · ' + catalog[4].label);
    assert.equal(await page.locator('#preview-image').evaluate(e => e.naturalWidth > 0 && !e.hidden), true);
    assert.equal(await page.locator('#preview-status').isVisible(), false);
    assert.equal(await page.locator('#preview-image').evaluate(e => getComputedStyle(e).objectFit), 'contain');
    assert.equal(await page.evaluate(() => {
      const prev = document.getElementById('preview-previous').getBoundingClientRect();
      const next = document.getElementById('preview-next').getBoundingClientRect();
      const image = document.getElementById('preview-image').getBoundingClientRect();
      return prev.right <= image.left && next.left >= image.right;
    }), true);
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#preview-title').innerText(), '6 / ' + catalog.length + ' · ' + catalog[5].label);
    assert.equal(await page.locator('[data-background="5"]').getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('[data-background="6"]').getAttribute('aria-checked'), 'false');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.locator('#preview-title').innerText(), '5 / ' + catalog.length + ' · ' + catalog[4].label);
    await page.screenshot({ path: path.join(screenshotDir, 'image-preview.png') });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => !document.getElementById('image-preview').open);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.background), '5');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.getElementById('image-preview').open);
    assert.equal(await page.locator('#image-preview').evaluate(e => e === document.activeElement), true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('image-preview').open);
    assert.equal(await page.locator('[data-background="5"]').getAttribute('aria-checked'), 'true');
    assert.equal(await page.evaluate(() => window.testRequests.filter(r => r.method === 'saveSettings').length), savesBeforePreview);
    await page.locator('.background-card').nth(4).hover();
    await page.locator('.background-expand').nth(4).click();
    await page.waitForFunction(() => document.getElementById('image-preview').open);
    await page.locator('#preview-next').click();
    assert.equal(await page.locator('#preview-title').innerText(), '6 / ' + catalog.length + ' · ' + catalog[5].label);
    assert.equal(await page.locator('#preview-use').innerText(), '设为提醒画面');
    await page.locator('#preview-use').click();
    await page.waitForFunction(() => !document.getElementById('image-preview').open);
    assert.equal(await page.locator('[data-background="6"]').getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('[data-background="5"]').getAttribute('aria-checked'), 'false');
    await page.locator('.background-card').nth(5).hover();
    await page.locator('.background-expand').nth(5).click();
    await page.waitForFunction(() => document.getElementById('image-preview').open);
    assert.equal(await page.locator('#preview-use').innerText(), '已选择');
    await page.locator('#preview-close').click();
    await page.waitForFunction(() => !document.getElementById('image-preview').open);
    await page.setViewportSize({ width: 560, height: 700 });
    await page.locator('.background-card').nth(0).hover();
    await page.locator('.background-expand').nth(0).click();
    await page.waitForFunction(() => document.getElementById('image-preview').open);
    await assertNoHorizontalOverflow(page);
    await page.locator('#preview-close').click();
    await page.setViewportSize({ width: 920, height: 700 });
    await page.locator('[data-background="20"]').click();
    assert.equal(await page.locator('[data-background="20"]').getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('#save-settings').isVisible(), true);
    await page.locator('[data-background="3"]').click();
    await page.locator('.dialog-content').evaluate(e => e.scrollTop = 0);
    await page.screenshot({ path: path.join(screenshotDir, "background-picker.png") });
    passed.push('dynamic gallery count, default 9, lazy images, scroll to final artwork and visible save controls; helper text removed; double-click, Space, arrows, expand button and set-as-artwork preview');
    await page.getByRole("tab", { name: "节奏与音效", exact: true }).click();
    for (const sound of ["轻铃", "水滴", "清晨", "木音"]) await page.getByRole("button", { name: "试听" + sound, exact: true }).click();
    await page.waitForFunction(() => !document.getElementById("save-settings").disabled);
    await page.locator(".sound-option").last().scrollIntoViewIfNeeded();
    assert.equal(await page.locator(".sound-option").last().evaluate(e => e.getBoundingClientRect().bottom <= document.querySelector(".dialog-content").getBoundingClientRect().bottom), true);
    assert.equal(await page.getByLabel("静音", { exact: true }).isVisible(), true);
    assert.equal(await page.locator("#save-settings").isVisible(), true);
    await page.screenshot({ path: path.join(screenshotDir, "settings.png") });
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await page.waitForFunction(() => !document.getElementById("reminder-dialog").open);
    assert.match(await page.locator('[data-id="stand"] .reminder-meta').innerText(), /30 分钟 · 25 秒/);
    assert.equal(await page.evaluate(() => window.testHost.state.settings.reminders[0].background), "3");
    assert.equal(await page.evaluate(() => window.testHost.state.settings.reminders[1].background), "9");
    await page.getByRole("button", { name: "设置：起立", exact: true }).click();
    await page.getByRole("tab", { name: "提醒画面", exact: true }).click();
    assert.equal(await page.getByRole("radio", { name: "向上生长", exact: true }).getAttribute("aria-checked"), "true");
    await page.getByRole("radio", { name: "傍晚", exact: true }).click();
    await page.getByRole("button", { name: "取消", exact: true }).click();
    assert.equal(await page.evaluate(() => window.testHost.state.settings.reminders[0].background), "3");
    assert.deepEqual(await page.evaluate(() => window.testRequests.filter(r => r.method === "previewSound").map(r => r.params.sound)), ["bell", "ripple", "dawn", "wood"]);
    passed.push("per-reminder interval, custom duration and four sound previews");

    await page.getByRole("button", { name: "设置：喝水", exact: true }).click();
    await page.getByLabel("静音", { exact: true }).check();
    await page.getByRole("button", { name: "20 秒", exact: true }).click();
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await page.waitForFunction(() => !document.getElementById("reminder-dialog").open);
    assert.equal(await page.evaluate(() => window.testHost.state.settings.reminders[1].sound), "none");
    assert.equal(await page.evaluate(() => window.testHost.state.settings.reminders[0].sound), "dawn");
    passed.push("independent mute and duration presets");

    await page.getByRole("button", { name: "添加提醒", exact: true }).click();
    await page.locator("#reminder-name").fill("休息眼睛");
    await page.locator("#interval-number").fill("20");
    await page.getByRole("button", { name: "添加", exact: true }).click();
    await page.waitForFunction(() => !document.getElementById("reminder-dialog").open);
    assert.equal(await page.locator(".reminder-row").count(), 3);
    assert.equal(await page.evaluate(() => window.testHost.state.settings.reminders[0].background), "3");
    await page.screenshot({ path: path.join(screenshotDir, "custom-reminders.png") });
    await page.reload(); await page.waitForFunction(() => !document.getElementById("add-reminder").disabled);
    assert.equal(await page.locator(".reminder-row").count(), 3);
    passed.push("add custom reminder and reload persisted settings");

    for (const name of ["起立", "喝水", "休息眼睛"]) await page.getByRole("button", { name: "立即提醒：" + name, exact: true }).click();
    assert.equal(await page.evaluate(() => window.testRequests.filter(r => r.method === "testReminder").length), 3);
    passed.push("immediate reminder on every row");

    const beforeReset = await page.evaluate(() => ({
      settings: structuredClone(window.testHost.state.settings), stats: structuredClone(window.testHost.state.stats),
      saves: window.testRequests.filter(r => r.method === "saveSettings").length,
      immediate: window.testRequests.filter(r => r.method === "testReminder").length,
    }));
    for (const name of ["起立", "喝水", "休息眼睛"]) {
      const row = page.locator(".reminder-row").filter({ has: page.getByRole("heading", { name, exact: true }) });
      assert.deepEqual(await row.locator(".button").allTextContents(), ["立即提醒", "重置时间", "设置"]);
      await page.evaluate(title => {
        const target = window.testHost.state.settings.reminders.find(r => r.title === title);
        for (const item of window.testHost.state.settings.reminders) window.testHost.state.remaining[item.id] = item.id === target.id ? 5 : 120;
        window.testHost.broadcast();
      }, name);
      await page.waitForFunction(title => document.getElementById("next-title").textContent === title && document.getElementById("countdown").textContent === "00:05", name);
      const reset = row.getByRole("button", { name: "重置时间：" + name, exact: true });
      await reset.focus(); await page.keyboard.press("Enter");
      await page.waitForFunction(() => !document.querySelector(".reset-time").disabled);
      assert.equal(await page.locator("#countdown").innerText(), "02:00");
      const result = await page.evaluate(title => {
        const target = window.testHost.state.settings.reminders.find(r => r.title === title);
        return { interval: target.intervalMin * 60, remaining: window.testHost.state.remaining[target.id],
          others: window.testHost.state.settings.reminders.filter(r => r.id !== target.id).map(r => window.testHost.state.remaining[r.id]) };
      }, name);
      assert.equal(result.remaining, result.interval); assert.deepEqual(result.others, [120, 120]);
      assert.equal(await reset.evaluate(e => e === document.activeElement), true);
    }
    assert.equal(await page.evaluate(() => window.testRequests.filter(r => r.method === "resetReminder").length), 3);
    await page.getByRole("button", { name: "暂停", exact: true }).click();
    await page.getByRole("button", { name: "继续", exact: true }).waitFor();
    await page.evaluate(() => { window.testHost.state.remaining.stand = 5; window.testHost.broadcast(); });
    await page.getByRole("button", { name: "重置时间：起立", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".reset-time").disabled);
    assert.equal(await page.locator("#run-state").innerText(), "已暂停");
    assert.equal(await page.evaluate(() => window.testHost.state.remaining.stand), 1800);
    await page.getByRole("button", { name: "继续", exact: true }).click();
    await page.getByRole("button", { name: "暂停", exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => ({ settings: window.testHost.state.settings, stats: window.testHost.state.stats,
      saves: window.testRequests.filter(r => r.method === "saveSettings").length,
      immediate: window.testRequests.filter(r => r.method === "testReminder").length })), beforeReset);
    await page.getByRole("switch", { name: "关闭起立提醒" }).click();
    await page.getByRole("switch", { name: "开启起立提醒" }).waitFor();
    await page.getByRole("button", { name: "重置时间：起立", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".reset-time").disabled);
    assert.equal(await page.evaluate(() => window.testHost.state.remaining.stand), null);
    assert.equal(await page.getByRole("switch", { name: "开启起立提醒" }).getAttribute("aria-checked"), "false");
    await page.getByRole("switch", { name: "开启起立提醒" }).click();
    await page.getByRole("switch", { name: "关闭起立提醒" }).waitFor();
    passed.push("reset on every row, exact action order, returned countdown, keyboard focus, independent timers, unchanged settings/stats and pause/enable status");

    await page.getByRole("button", { name: "设置：休息眼睛", exact: true }).click();
    await page.locator("#duration-number").fill("0"); await page.getByRole("button", { name: "保存", exact: true }).click();
    assert.match(await page.locator("#dialog-error").innerText(), /1–300/);
    await page.locator("#duration-number").fill("10"); await page.locator("#interval-number").fill("1441");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    assert.match(await page.locator("#dialog-error").innerText(), /1–1440/);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("reminder-dialog").open);
    passed.push("invalid values do not save and Escape dismisses editor");

    for (const width of [920, 740, 560, 420, 320]) {
      await page.setViewportSize({ width, height: 700 }); await assertNoHorizontalOverflow(page);
      assert.equal(await page.locator("main").evaluate(e => e.scrollWidth <= e.clientWidth), true);
      assert.equal(await page.locator(".row-actions").evaluateAll(rows => rows.every(row => {
        const boxes = [...row.children].map(e => e.getBoundingClientRect());
        return boxes.every((box, i) => box.left >= 0 && box.right <= innerWidth && (!i || boxes[i - 1].right <= box.left));
      })), true);
      await page.getByRole("button", { name: "重置时间：休息眼睛", exact: true }).click();
      await page.waitForFunction(() => !document.querySelector(".reset-time").disabled);
      if (width === 560) await page.screenshot({ path: path.join(screenshotDir, "compact.png") });
    }
    await page.setViewportSize({ width: 920, height: 700 });
    await page.getByRole("button", { name: "设置：休息眼睛", exact: true }).click();
    await page.getByRole("button", { name: "删除提醒", exact: true }).click();
    await page.waitForFunction(() => !document.getElementById("reminder-dialog").open);
    assert.equal(await page.locator(".reminder-row").count(), 2);
    passed.push("compact layout and delete custom reminder");

    for (const [offset, option] of catalog.entries()) {
      const index = offset + 1;
      const id = index % 3 === 0 ? "water" : index % 3 === 1 ? "stand" : "eyes";
      const reminderPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      reminderPage.on("pageerror", e => errors.push(e.message));
      await reminderPage.addInitScript(bridge, { mode: "reminder", reminderId: id, background: option.id });
      await reminderPage.goto(base + "/views/reminderview/index.html");
      await reminderPage.waitForFunction(() => window.testRequests.some(r => r.method === "ready"));
      assert.equal(await reminderPage.locator("body").getAttribute("data-background"), option.id);
      assert.equal(await reminderPage.locator("#background-image").evaluate(image => image.naturalWidth > 0), true);
      assert.equal(await reminderPage.locator("button, h1, p, .countdown").count(), 0);
      assert.equal((await reminderPage.locator("body").innerText()).trim(), "");
      await reminderPage.screenshot({ path: path.join(screenshotDir, "background-" + index + ".png") });
      if (index === 1) {
        await reminderPage.setViewportSize({ width: 1920, height: 720 });
        await assertNoHorizontalOverflow(reminderPage);
        assert.equal(await reminderPage.locator("#background-image").evaluate(image => getComputedStyle(image).objectFit), "contain");
        await reminderPage.screenshot({ path: path.join(screenshotDir, "background-ultrawide.png") });
      }
      await reminderPage.mouse.move(30, 30);
      assert.equal(await reminderPage.evaluate(() => window.testRequests.some(r => r.method === "dismiss")), false);
      if (index % 4 === 0) {
        await reminderPage.keyboard.press("Space");
      } else {
        const button = ["left", "right", "middle"][(index % 4) - 1];
        // The first image uses an ultrawide viewport: click its letterbox margin as well.
        await reminderPage.mouse.click(index === 1 ? 15 : 720, index === 1 ? 180 : 450, { button });
      }
      await reminderPage.waitForFunction(() => window.testRequests.some(r => r.method === "dismiss"));
      assert.equal(await reminderPage.evaluate(() => window.testRequests.filter(r => r.method === "dismiss").length), 1);
      await reminderPage.close();
    }
    passed.push("all " + catalog.length + " images close by Space or left/right/middle mouse clicks, including image margins");
    for (const [label, key] of [["letter key", "a"], ["Escape", "Escape"], ["Enter", "Enter"], ["arrow key", "ArrowRight"], ["Tab", "Tab"]]) {
      const keysPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      keysPage.on("pageerror", e => errors.push(e.message));
      await keysPage.addInitScript(bridge, { mode: "reminder", background: "3" });
      await keysPage.goto(base + "/views/reminderview/index.html");
      await keysPage.waitForFunction(() => window.testRequests.some(r => r.method === "ready"));
      assert.equal(await keysPage.evaluate(() => window.testRequests.some(r => r.method === "dismiss")), false);
      await keysPage.keyboard.press(key);
      await keysPage.waitForTimeout(120);
      assert.equal(await keysPage.evaluate(() => window.testRequests.some(r => r.method === "dismiss")), false);
      await keysPage.keyboard.press("Space");
      await keysPage.waitForFunction(() => window.testRequests.some(r => r.method === "dismiss"));
      await keysPage.close();
      passed.push("non-Space key does not dismiss, Space still does: " + label);
    }
    const pausedFrames = await browser.newPage();
    await pausedFrames.addInitScript(() => { window.requestAnimationFrame = () => 0; });
    await pausedFrames.addInitScript(bridge, { mode: "reminder", background: "3" });
    await pausedFrames.goto(base + "/views/reminderview/index.html");
    await pausedFrames.waitForFunction(() => window.testRequests.some(r => r.method === "ready"), undefined, { polling: 100 });
    assert.equal(await pausedFrames.locator("body").getAttribute("data-background"), "3");
    await pausedFrames.close();
    passed.push("image readiness does not depend on animation frames in hidden windows");
    const broken = await browser.newPage();
    await broken.route("**/assets/backgrounds/8.png", route => route.abort());
    await broken.addInitScript(bridge, { mode: "reminder", background: "8" });
    await broken.goto(base + "/views/reminderview/index.html");
    await broken.waitForFunction(() => window.testRequests.some(r => r.method === "loadFailed"));
    assert.equal(await broken.evaluate(() => window.testRequests.some(r => r.method === "ready")), false);
    assert.equal(await broken.locator("#background-image").isVisible(), false);
    await broken.close();
    passed.push("image errors report failure without showing an incorrect reminder");
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed, errors }, null, 2));
  } finally { if (browser) await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
