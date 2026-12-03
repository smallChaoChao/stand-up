import { BrowserWindow, BrowserView, Screen } from "electrobun/main";
import type { ReminderRPC } from "../shared/rpc";
import type { ReminderKind, ReminderSession } from "../shared/model";
import { REMINDER_DURATION_MS } from "../shared/model";

type WindowRPC = ReturnType<typeof BrowserView.defineRPC<ReminderRPC>>;
/** One screen-sized borderless window per display; no animated macOS fullscreen Space. */
export class ReminderWindows {
  private session: ReminderSession | null = null;
  private windows: BrowserWindow<WindowRPC>[] = [];
  private ready = new Set<number>();
  private closeTimer: ReturnType<typeof setTimeout> | undefined;
  private loadTimer: ReturnType<typeof setTimeout> | undefined;
  private soundProcess: ReturnType<typeof Bun.spawn> | undefined;
  constructor(private onShown: (kind: ReminderKind, isTest: boolean) => void, private onError: (message: string) => void) {}
  show(kind: ReminderKind, sound: boolean, isTest = false): boolean {
    if (this.session) return false;
    const session: ReminderSession = { id: crypto.randomUUID(), kind, sound, isTest, expiresAt: null };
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
        win.on("keyDown", event => {
          if ((event as { data: { keyCode: number } }).data.keyCode === 53) this.dismiss(session.id);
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
    this.session.expiresAt = Date.now() + REMINDER_DURATION_MS;
    const id = this.session.id;
    this.closeTimer = setTimeout(() => this.dismiss(id), REMINDER_DURATION_MS);
    for (const win of this.windows) {
      win.showInactive();
      void win.webview.rpc?.send.started(this.session);
    }
    this.windows[0]?.activate();
    if (this.session.sound && process.platform === "darwin") {
      // Native audio avoids WKWebView autoplay restrictions; no shell interpolation.
      try { this.soundProcess = Bun.spawn(["/usr/bin/afplay", "/System/Library/Sounds/Glass.aiff"], { stdout: "ignore", stderr: "ignore" }); }
      catch { this.onError("提示音播放失败，全屏提醒仍然有效。"); }
    }
    this.onShown(this.session.kind, this.session.isTest);
  }
  dismiss(id: string): boolean {
    if (!this.session || this.session.id !== id) return false;
    this.session = null;
    clearTimeout(this.closeTimer);
    clearTimeout(this.loadTimer);
    try { this.soundProcess?.kill(); } catch { /* Audio may have already finished. */ }
    this.soundProcess = undefined;
    const windows = this.windows.splice(0);
    this.ready.clear();
    for (const win of windows) {
      try { win.hide(); win.close(); } catch { /* Native window may already be closed. */ }
    }
    return true;
  }
  closeAll() { if (this.session) this.dismiss(this.session.id); }
}
