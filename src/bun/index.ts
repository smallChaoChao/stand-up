import Electrobun, { BrowserWindow, BrowserView, Tray, ApplicationMenu, Utils } from "electrobun/main";
import { join } from "node:path";
import { Scheduler } from "./scheduler";
import { Store } from "./store";
import { ReminderWindows } from "./reminder";
import { validateKind } from "../shared/model";
import type { Snapshot } from "../shared/model";
import type { ConsoleRPC } from "../shared/rpc";

const store = new Store(join(Utils.paths.appData, "StandUp"));
const scheduler = new Scheduler(store.settings);
let runtimeError: string | null = null;
let mainWindow: BrowserWindow<ReturnType<typeof BrowserView.defineRPC<ConsoleRPC>>> | null = null;
let quitting = false;
const snapshot = (): Snapshot => ({ settings: { ...store.settings }, running: scheduler.running,
  ...scheduler.remaining(), stats: { ...store.stats }, error: runtimeError || store.error });
function broadcast() { void mainWindow?.webview.rpc?.send.stateChanged(snapshot()); }
const reminders = new ReminderWindows((kind, isTest) => {
  if (!isTest) store.record(kind);
  broadcast();
}, message => { runtimeError = message; broadcast(); });

function togglePause() {
  scheduler.toggle();
  if (!scheduler.running) reminders.closeAll();
  updateTray(); broadcast(); return snapshot();
}
function testReminder(kind: unknown) {
  runtimeError = null;
  return reminders.show(validateKind(kind), store.settings.sound, true);
}
function openMain(page: "console" | "settings" = "console") {
  if (mainWindow) {
    mainWindow.unminimize(); mainWindow.show();
    void mainWindow.webview.rpc?.send.navigate(page);
    return;
  }
  const rpc = BrowserView.defineRPC<ConsoleRPC>({ handlers: { requests: {
    getState: () => snapshot(),
    saveSettings: input => {
      store.saveSettings(input);
      scheduler.update(store.settings);
      runtimeError = null;
      broadcast(); return snapshot();
    },
    togglePause,
    testReminder: ({ kind }) => testReminder(kind),
  } } });
  mainWindow = new BrowserWindow({
    title: "StandUp", url: `views://mainview/index.html${page === "settings" ? "#settings" : ""}`, frame: { width: 1080, height: 760 },
    renderer: "native", titleBarStyle: "hiddenInset", rpc,
    allowedProtocols: { views: true, appData: false },
  });
  mainWindow.on("close", () => { mainWindow = null; });
}
const tray = new Tray({ title: "SU" });
function updateTray() {
  tray.setMenu([
    { type: "normal", label: "打开控制台", action: "open" },
    { type: "normal", label: "提醒设置…", action: "settings" },
    { type: "divider" },
    { type: "normal", label: scheduler.running ? "暂停提醒" : "继续提醒", action: "pause" },
    { type: "normal", label: "测试起身提醒", action: "test-stand" },
    { type: "normal", label: "测试喝水提醒", action: "test-water" },
    { type: "divider" },
    { type: "normal", label: "退出 StandUp", action: "quit" },
  ]);
}
function menuAction(event: unknown) {
  const action = (event as { data: { action: string } }).data.action;
  if (action === "open") openMain();
  else if (action === "settings") openMain("settings");
  else if (action === "pause") togglePause();
  else if (action === "test-stand") testReminder("stand");
  else if (action === "test-water") testReminder("water");
  else if (action === "quit") Utils.quit();
}
tray.on("tray-clicked", menuAction);
ApplicationMenu.setApplicationMenu([
  { label: "StandUp", submenu: [
    { label: "打开控制台", action: "open", accelerator: "CommandOrControl+1" },
    { label: "提醒设置…", action: "settings", accelerator: "CommandOrControl+," },
    { type: "divider" },
    { label: "隐藏 StandUp", role: "hide" },
    { label: "退出 StandUp", action: "quit", accelerator: "CommandOrControl+Q" },
  ] },
  { label: "编辑", submenu: [{ role: "undo" }, { role: "redo" }, { type: "divider" },
    { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
]);
ApplicationMenu.on("application-menu-clicked", menuAction);
Electrobun.events.on("reopen", () => openMain());
const tick = setInterval(() => {
  if (quitting) return;
  store.rollover();
  const kind = scheduler.tick();
  if (kind) { runtimeError = null; reminders.show(kind, store.settings.sound); }
  broadcast();
}, 1000);
Electrobun.events.on("before-quit", () => { quitting = true; clearInterval(tick); reminders.closeAll(); });
updateTray();
openMain();
