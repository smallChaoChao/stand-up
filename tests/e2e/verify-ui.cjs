/**
 * Build-artifact UI verification with a mocked Electrobun host bridge.
 *
 * Prerequisites:
 *   1. hutch electrobun build --env=dev
 *   2. Playwright plus a Chromium binary available in the environment
 *      (set PLAYWRIGHT_CHROMIUM to override the executable path).
 *
 * Run: bun run test:e2e
 */
const { chromium } = require("playwright");
const { createServer } = require("node:http");
const { existsSync, readdirSync, mkdirSync, readFileSync } = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const repoRoot = path.resolve(__dirname, "..", "..");
const PORT = Number(process.env.E2E_PORT || 0);
const screenshotDir = path.join(__dirname, "screenshots");

function resolveAppRoot() {
  const buildDir = path.join(repoRoot, "build");
  const candidates = [];
  if (existsSync(buildDir)) {
    for (const platform of readdirSync(buildDir, { withFileTypes: true })) {
      if (!platform.isDirectory() || !platform.name.startsWith("dev-")) continue;
      for (const entry of readdirSync(path.join(buildDir, platform.name), { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const packageRoot = path.join(buildDir, platform.name, entry.name);
        for (const parts of [["Resources", "app"], ["Contents", "Resources", "app"]]) {
          const app = path.join(packageRoot, ...parts);
          if (existsSync(path.join(app, "views"))) candidates.push(app);
        }
      }
    }
  }
  if (!candidates.length) throw new Error("No built app found under build/. Run: hutch electrobun build --env=dev");
  return candidates[0];
}

function resolveChromium() {
  const override = process.env.PLAYWRIGHT_CHROMIUM;
  if (override && existsSync(override)) return override;
  if (existsSync("/usr/local/bin/chromium")) return "/usr/local/bin/chromium";
  return chromium.executablePath();
}

const root = resolveAppRoot();
const server = createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
    const file = path.resolve(root, `.${pathname}`);
    if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
    const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
    const data = readFileSync(file);
    response.writeHead(200, { "Content-Type": mime[path.extname(file)] || "application/octet-stream" });
    response.end(data);
  } catch { response.writeHead(404).end(); }
});
let base;

function bridge({ mode }) {
  window.__electrobun = {};
  window.testRequests = [];
  const state = {
    settings: { standEveryMin: 45, waterEveryMin: 60, sound: true },
    running: true,
    standRemaining: 2700,
    waterRemaining: 3600,
    stats: { date: "2026-12-03", total: 2, stand: 1, water: 1 },
    error: null,
  };
  const session = { id: "test-session", kind: "stand", sound: true, isTest: false, expiresAt: null };
  window.__electrobunHostBridge = {
    postMessage(raw) {
      const p = JSON.parse(raw);
      window.testRequests.push(p);
      if (p.type !== "request") return;
      let payload;
      switch (p.method) {
        case "getState": payload = state; break;
        case "saveSettings": state.settings = p.params; payload = state; break;
        case "togglePause": state.running = !state.running; payload = state; break;
        case "testReminder": payload = true; break;
        case "getReminder": payload = session; break;
        case "ready": payload = true; break;
        case "dismiss": payload = true; break;
        default: throw new Error("Unexpected request: " + p.method);
      }
      setTimeout(() => {
        window.__electrobun.receiveMessageFromHost({ type: "response", id: p.id, success: true, payload });
        if (mode === "reminder" && p.method === "ready") {
          session.expiresAt = Date.now() + 3000;
          window.__electrobun.receiveMessageFromHost({ type: "message", id: "started", payload: session });
        }
      }, 0);
    },
  };
}

(async () => {
  let browser;
  const errors = [];
  mkdirSync(screenshotDir, { recursive: true });
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(PORT, "127.0.0.1", resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ headless: true, executablePath: resolveChromium() });
    const page = await browser.newPage({ viewport: { width: 1080, height: 760 } });
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(bridge, { mode: "console" });
    await page.goto(base + "/views/mainview/index.html");
    await page.waitForFunction(() => document.getElementById("stat-total").textContent === "2");
    assert.equal(await page.locator("#countdown").innerText(), "45:00");
    await page.screenshot({ path: path.join(screenshotDir, "console.png") });

    await page.click('.nav-item[data-go="settings"]');
    await page.fill("#stand-number", "30");
    await page.click(".switch");
    await page.click("#cancel-settings");
    assert.equal(await page.locator("#stand-summary").innerText(), "每 45 分钟");
    assert.equal(await page.locator("#side-sound").innerText(), "♪ 音效开启");

    await page.click('.nav-item[data-go="settings"]');
    assert.equal(await page.locator("#stand-number").inputValue(), "45");
    await page.fill("#stand-number", "30");
    await page.fill("#water-number", "90");
    await page.click(".switch");
    await page.screenshot({ path: path.join(screenshotDir, "settings.png") });
    await page.click("#save-settings");
    await page.waitForSelector("#console-screen.active");
    assert.equal(await page.locator("#stand-summary").innerText(), "每 30 分钟");
    assert.equal(await page.locator("#water-summary").innerText(), "每 90 分钟");
    assert.equal(await page.locator("#side-sound").innerText(), "音效关闭");

    await page.click("#pause-btn");
    await page.waitForFunction(() => document.getElementById("run-text").textContent === "已暂停");
    await page.click("#pause-btn");
    await page.waitForFunction(() => document.getElementById("run-text").textContent === "计时中");

    await page.click("#test-btn");
    await page.waitForFunction(() => window.testRequests.some(p => p.method === "testReminder"));
    await page.click("#test-water-btn");
    await page.waitForFunction(() => window.testRequests.filter(p => p.method === "testReminder").length === 2);
    const testKinds = await page.evaluate(() =>
      window.testRequests.filter(p => p.method === "testReminder").map(p => p.params.kind));
    assert.deepEqual(testKinds, ["stand", "water"]);

    await page.evaluate(() =>
      window.__electrobun.receiveMessageFromHost({ type: "message", id: "navigate", payload: "settings" }));
    await page.waitForSelector("#settings-screen.active");
    await page.fill("#stand-number", "2");
    await page.click("#save-settings");
    assert.match(await page.locator("#error-banner").innerText(), /5–120/);

    await page.reload();
    await page.waitForFunction(() => document.getElementById("stat-total").textContent === "2");
    await page.goto(base + "/views/mainview/index.html?initial=1#settings");
    await page.waitForSelector("#settings-screen.active");

    const reminder = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    reminder.on("pageerror", e => errors.push(e.message));
    await reminder.addInitScript(bridge, { mode: "reminder" });
    await reminder.goto(base + "/views/reminderview/index.html");
    await reminder.waitForFunction(() => window.testRequests.some(p => p.method === "ready"));
    assert.equal(await reminder.locator("h1").innerText(), "STAND UP");
    await reminder.screenshot({ path: path.join(screenshotDir, "reminder.png") });
    await reminder.click("#dismiss");
    await reminder.keyboard.press("Escape");
    await reminder.waitForFunction(() => window.testRequests.filter(p => p.method === "dismiss").length === 2);
    await reminder.waitForFunction(() => document.getElementById("count").textContent === "0");

    assert.deepEqual(errors, []);
    console.log(JSON.stringify({
      passed: [
        "default console",
        "cancel draft",
        "save intervals and sound",
        "pause/resume",
        "stand/water RPC",
        "native navigation",
        "validation error",
        "initial settings route",
        "reminder ready handshake",
        "button/Esc dismissal",
        "deadline countdown",
      ],
      errors,
    }, null, 2));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
