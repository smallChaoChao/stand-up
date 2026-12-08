import Electrobun, { BrowserWindow, BrowserView, Tray, ApplicationMenu, Utils } from "electrobun/main";
import { join } from "node:path";
import { Scheduler } from "./scheduler";
import { Store } from "./store";
import { ReminderWindows } from "./reminder";
import { SoundPlayer } from "./sounds";
import type { Snapshot } from "../shared/model";
import type { ConsoleRPC } from "../shared/rpc";

const store = new Store(join(Utils.paths.appData, "StandUp"));
const scheduler = new Scheduler(store.settings);
let runtimeError: string | null = null;
let mainWindow: BrowserWindow<ReturnType<typeof BrowserView.defineRPC<ConsoleRPC>>> | null = null;
let quitting = false;
const snapshot = (): Snapshot => ({ settings: structuredClone(store.settings), running: scheduler.running,
  remaining: scheduler.remaining(), stats: { ...store.stats }, error: runtimeError || store.error });
function broadcast() { void mainWindow?.webview.rpc?.send.stateChanged(snapshot()); }
function reportError(message: string) { runtimeError = message; broadcast(); }
const sound = new SoundPlayer(reportError);
const preview = new SoundPlayer(reportError);
const reminders = new ReminderWindows((id, isTest) => {
  preview.stop();
  if (!isTest) store.record(id);
  broadcast();
}, reportError, sound);

function togglePause() {
  scheduler.toggle();
  if (!scheduler.running) reminders.closeAll();
  updateTray(); broadcast(); return snapshot();
}
function openMain() {
  if (mainWindow) { mainWindow.unminimize(); mainWindow.show(); mainWindow.activate(); return; }
  const rpc = BrowserView.defineRPC<ConsoleRPC>({ handlers: { requests: {
    getState: () => snapshot(),
    saveSettings: input => {
      store.saveSettings(input);
      scheduler.update(store.settings);
      reminders.synchronize(store.settings.reminders);
      runtimeError = null;
      broadcast(); return snapshot();
    },
    togglePause,
    testReminder: ({ id }) => {
      const reminder = store.settings.reminders.find(r => r.id === id);
      if (!reminder) throw new Error("提醒不存在");
      preview.stop(); runtimeError = null;
      return reminders.show(reminder, true);
    },
    resetReminder: ({ id }) => {
      if (!store.settings.reminders.some(r => r.id === id)) throw new Error("提醒不存在");
      scheduler.reset(id);
      broadcast(); return snapshot();
    },
    previewSound: ({ sound: value }) => { runtimeError = null; return preview.play(value); },
    stopPreview: () => { preview.stop(); return true; },
  } } });
  mainWindow = new BrowserWindow({
    title: "StandUp", url: "views://mainview/index.html", frame: { width: 920, height: 720 },
    // A native titlebar stays draggable even while the HTML editor is modal.
    renderer: "native", titleBarStyle: "default", rpc,
    allowedProtocols: { views: true, appData: false },
  });
  mainWindow.on("close", () => { preview.stop(); mainWindow = null; });
}
const tray = new Tray(process.platform === "darwin"
  ? { title: "ST" }
  : { title: "StandUp", image: "views://assets/app-icon.png", template: false });
function updateTray() {
  tray.setMenu([
    { type: "normal", label: "设置", action: "settings" },
    { type: "normal", label: scheduler.running ? "暂停" : "继续", action: "pause" },
    { type: "normal", label: "退出", action: "quit" },
  ]);
}
function menuAction(event: unknown) {
  const action = (event as { data: { action: string } }).data.action;
  if (action === "settings") openMain();
  else if (action === "pause") togglePause();
  else if (action === "quit") Utils.quit();
}
tray.on("tray-clicked", menuAction);
ApplicationMenu.setApplicationMenu([
  { label: "StandUp", submenu: [
    { label: "设置…", action: "settings", accelerator: "CommandOrControl+," },
    { label: "隐藏 StandUp", role: "hide" },
    { label: "退出 StandUp", action: "quit", accelerator: "CommandOrControl+Q" },
  ] },
  { label: "编辑", submenu: [{ role: "undo" }, { role: "redo" }, { type: "divider" },
    { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
]);
ApplicationMenu.on("application-menu-clicked", menuAction);
Electrobun.events.on("reopen", openMain);
const tick = setInterval(() => {
  if (quitting) return;
  store.rollover();
  const ids = scheduler.tick();
  if (ids) {
    runtimeError = null;
    reminders.schedule(store.settings.reminders.filter(r => ids.includes(r.id)));
  }
  broadcast();
}, 1000);
Electrobun.events.on("before-quit", () => { quitting = true; clearInterval(tick); reminders.closeAll(); preview.stop(); });
updateTray(); openMain();
