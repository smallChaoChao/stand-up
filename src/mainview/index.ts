import { Electroview } from "electrobun/view";
import type { ConsoleRPC } from "../shared/rpc";
import { DEFAULT_SETTINGS, emptyStats, validateSettings } from "../shared/model";
import type { Snapshot, Settings, ReminderKind } from "../shared/model";

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let state: Snapshot = { settings: { ...DEFAULT_SETTINGS }, running: true, standRemaining: 2700,
  waterRemaining: 3600, stats: emptyStats(), error: null };
let draft: Settings = { ...state.settings };
let busy = false;
const rpc = Electroview.defineRPC<ConsoleRPC>({ maxRequestTime: 10000, handlers: { messages: {
  stateChanged: next => { state = next; render(); },
  navigate: page => showScreen(page),
} } });
new Electroview({ rpc });
function showError(message: string | null) {
  const banner = el("error-banner"); banner.hidden = !message; banner.textContent = message || "";
}
function showScreen(page: "console" | "settings") {
  if (page === "settings") { draft = { ...state.settings }; renderDraft(); }
  document.querySelectorAll<HTMLElement>(".screen").forEach(s => s.classList.toggle("active", s.id === `${page}-screen`));
  document.querySelectorAll<HTMLElement>(".nav-item").forEach(s => s.classList.toggle("active", s.dataset.go === page));
}
function renderDraft() {
  for (const [name, value] of [["stand", draft.standEveryMin], ["water", draft.waterEveryMin]] as const) {
    el<HTMLInputElement>(`${name}-range`).value = String(value);
    el<HTMLInputElement>(`${name}-number`).value = String(value);
    el(`${name}-value`).textContent = `${value} 分钟`;
  }
  el<HTMLInputElement>("sound-toggle").checked = draft.sound;
}
function render() {
  const stand = state.standRemaining <= state.waterRemaining;
  const seconds = stand ? state.standRemaining : state.waterRemaining;
  const interval = (stand ? state.settings.standEveryMin : state.settings.waterEveryMin) * 60;
  el("countdown").textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  el("count-ring").style.setProperty("--progress", `${Math.min(100, Math.max(0, seconds / interval * 100))}%`);
  el("next-title").textContent = stand ? "起身走动提醒" : "喝水提醒";
  el("next-desc").textContent = stand ? "到点后全屏显示 STAND UP 3 秒，站起来走动、伸展肩颈。" : "到点后全屏提醒补充水分，顺便离开座位活动一下。";
  el("stand-summary").textContent = `每 ${state.settings.standEveryMin} 分钟`;
  el("water-summary").textContent = `每 ${state.settings.waterEveryMin} 分钟`;
  el("run-chip").classList.toggle("paused", !state.running);
  el("run-text").textContent = state.running ? "计时中" : "已暂停";
  el("pause-btn").textContent = state.running ? "暂停提醒" : "继续提醒";
  el("side-sound").textContent = state.settings.sound ? "♪ 音效开启" : "音效关闭";
  el("side-sound").classList.toggle("off", !state.settings.sound);
  for (const key of ["total", "stand", "water"] as const) el(`stat-${key}`).textContent = String(state.stats[key]);
  showError(state.error);
}
async function action(fn: () => Promise<void>) {
  if (busy) return;
  busy = true;
  document.querySelectorAll<HTMLButtonElement>("button").forEach(b => b.disabled = true);
  try { await fn(); } catch (e) { showError(e instanceof Error ? e.message : "操作失败，请重试"); }
  finally { busy = false; document.querySelectorAll<HTMLButtonElement>("button").forEach(b => b.disabled = false); }
}
document.querySelectorAll<HTMLElement>("[data-go]").forEach(button => button.addEventListener("click", () => showScreen(button.dataset.go as "console" | "settings")));
for (const name of ["stand", "water"] as const) {
  for (const suffix of ["range", "number"]) el<HTMLInputElement>(`${name}-${suffix}`).addEventListener("input", event => {
    const input = event.target as HTMLInputElement;
    const value = Number(input.value);
    const min = name === "stand" ? 5 : 15;
    const max = name === "stand" ? 120 : 180;
    if (!Number.isInteger(value) || value < min || value > max) return;
    draft[name === "stand" ? "standEveryMin" : "waterEveryMin"] = value;
    el<HTMLInputElement>(`${name}-range`).value = String(value);
    el<HTMLInputElement>(`${name}-number`).value = String(value);
    el(`${name}-value`).textContent = `${value} 分钟`;
  });
}
el<HTMLInputElement>("sound-toggle").addEventListener("change", event => draft.sound = (event.target as HTMLInputElement).checked);
el("save-settings").addEventListener("click", () => void action(async () => {
  const settings = validateSettings({ standEveryMin: Number(el<HTMLInputElement>("stand-number").value),
    waterEveryMin: Number(el<HTMLInputElement>("water-number").value), sound: draft.sound });
  state = await rpc.request.saveSettings(settings); render(); showScreen("console");
}));
el("cancel-settings").addEventListener("click", () => { draft = { ...state.settings }; showScreen("console"); });
el("pause-btn").addEventListener("click", () => void action(async () => { state = await rpc.request.togglePause(); render(); }));
function test(kind: ReminderKind) { void action(async () => { if (!await rpc.request.testReminder({ kind })) showError("提醒正在显示或无法创建，请稍后再试。"); }); }
el("test-btn").addEventListener("click", () => test("stand"));
el("test-water-btn").addEventListener("click", () => test("water"));
render();
void action(async () => {
  state = await rpc.request.getState(); render();
  if (location.hash === "#settings") showScreen("settings");
});
