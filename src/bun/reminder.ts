import { BrowserWindow, BrowserView, Screen } from "electrobun/main";
import type { ReminderRPC } from "../shared/rpc";
import type { ReminderDefinition, ReminderSession } from "../shared/model";
import type { SoundPlayer } from "./sounds";

type WindowRPC = ReturnType<typeof BrowserView.defineRPC<ReminderRPC>>;
/** One screen-sized borderless window per display; no animated macOS fullscreen Space. */
export class ReminderWindows {
  private session: ReminderSession | null = null;
  private windows: BrowserWindow<WindowRPC>[] = [];
  private ready = new Set<number>();
  private closeTimer: ReturnType<typeof setTimeout> | undefined;
  private loadTimer: ReturnType<typeof setTimeout> | undefined;
  private queue: ReminderDefinition[] = [];
  constructor(private onShown: (id: string, isTest: boolean) => void, private onError: (message: string) => void,
    private sound: SoundPlayer) {}
  schedule(items: ReminderDefinition[]) {
    for (const item of items) {
      if (this.session?.reminder.id === item.id || this.queue.some(r => r.id === item.id)) continue;
      this.queue.push(structuredClone(item));
    }
    this.drain();
  }
  private drain() {
    if (this.session) return;
    const next = this.queue.shift();
    if (next) this.show(next);
  }
  synchronize(items: ReminderDefinition[]) {
    const enabled = new Set(items.filter(r => r.enabled).map(r => r.id));
    this.queue = this.queue.filter(r => enabled.has(r.id)).map(r => structuredClone(items.find(item => item.id === r.id)!));
    if (this.session && !this.session.isTest && !enabled.has(this.session.reminder.id)) this.dismiss(this.session.id);
  }
  show(reminder: ReminderDefinition, isTest = false): boolean {
    if (this.session) return false;
    const session: ReminderSession = { id: crypto.randomUUID(), reminder: structuredClone(reminder), isTest, expiresAt: null };
    this.session = session;
    try {
      const displays = Screen.getAllDisplays();
      const frames = (displays.length ? displays : [Screen.getPrimaryDisplay()])
        .map(d => d.bounds).filter(b => b.width > 0 && b.height > 0);
      if (!frames.length) {
        this.dismiss(session.id);
        this.onError("未能获取显示器信息，提醒窗口未显示。");
        return false;
      }
      for (const frame of frames) {
        let win: BrowserWindow<WindowRPC>;
        const rpc = BrowserView.defineRPC<ReminderRPC>({
          handlers: { requests: {
            getReminder: () => this.session,
            ready: ({ id }) => {
              if (id !== this.session?.id) return false;
              this.ready.add(win.id);
              if (this.ready.size === this.windows.length) this.start();
              return true;
            },
            dismiss: ({ id }) => this.dismiss(id),
            loadFailed: ({ id }) => {
              if (id !== this.session?.id) return false;
              this.dismiss(id);
              this.onError("提醒图片加载失败，请重新安装应用后再试。");
              return true;
            },
          } },
        });
        win = new BrowserWindow({
          title: "StandUp Reminder", url: "views://reminderview/index.html", frame,
          renderer: "native", titleBarStyle: "hidden", hidden: true, activate: false,
          styleMask: { Borderless: true, Resizable: false, Miniaturizable: false }, rpc,
          allowedProtocols: { views: true, appData: false },
        });
        this.windows.push(win);
        win.setAlwaysOnTop(true);
        win.setVisibleOnAllWorkspaces(true);
        // Native key codes are platform-specific: macOS Space is kVK_Space (49).
        // Other platforms rely on the focused WebView's code/key-based handler.
        win.on("keyDown", event => {
          const key = (event as { data?: { keyCode?: number; isRepeat?: boolean } }).data;
          if (process.platform === "darwin" && key?.keyCode === 49 && !key.isRepeat) this.dismiss(session.id);
        });
        win.on("close", () => { if (this.session?.id === session.id) this.dismiss(session.id); });
      }
      // Fail closed if a WebView cannot load; never leave a blocking blank window.
      this.loadTimer = setTimeout(() => {
        if (this.session?.id !== session.id) return;
        this.dismiss(session.id);
        this.onError("提醒页面加载超时，请重启应用后再试。");
      }, 5000);
      return true;
    } catch {
      this.dismiss(session.id);
      this.onError("提醒窗口创建失败，请重启应用后再试。");
      return false;
    }
  }
  private start() {
    if (!this.session || this.session.expiresAt !== null) return;
    clearTimeout(this.loadTimer);
    const duration = this.session.reminder.durationSec * 1000;
    this.session.expiresAt = Date.now() + duration;
    const id = this.session.id;
    this.closeTimer = setTimeout(() => this.dismiss(id), duration);
    for (const win of this.windows) {
      win.showInactive();
      void win.webview.rpc?.send.started(this.session);
    }
    this.windows[0]?.activate();
    this.sound.play(this.session.reminder.sound);
    this.onShown(this.session.reminder.id, this.session.isTest);
  }
  dismiss(id: string): boolean {
    if (!this.session || this.session.id !== id) return false;
    this.session = null;
    clearTimeout(this.closeTimer);
    clearTimeout(this.loadTimer);
    this.sound.stop();
    const windows = this.windows.splice(0);
    this.ready.clear();
    for (const win of windows) {
      try { win.hide(); win.close(); } catch { /* Native window may already be closed. */ }
    }
    queueMicrotask(() => this.drain());
    return true;
  }
  closeAll() { this.queue = []; if (this.session) this.dismiss(this.session.id); }
}
