/** Runs inside an isolated app bundle against actual WKWebView and the native RPC transport. */
import { BrowserWindow, BrowserView, Utils } from "electrobun/main";
import { join } from "node:path";
import { writeFileSync } from "node:fs";
import { Store } from "../../src/bun/store";
import { BACKGROUND_OPTIONS } from "../../src/shared/backgrounds";
import type { ReminderRPC } from "../../src/shared/rpc";
import type { ReminderSession } from "../../src/shared/model";

const directory = process.env.STANDUP_NATIVE_CHECK_DIR;
if (!directory) throw new Error("Native check requires an isolated data directory");
const dataDirectory = join(directory, "state");
const reportPath = join(directory, "report.json");
const results: Array<{ background: string; source: string; width: number; dismissedBy: "key" | "mouse" | null }> = [];
const errors: string[] = [];
let currentWindow: BrowserWindow | undefined;
let finished = false;
function finish(error?: string) {
  if (finished) return;
  finished = true;
  if (error) errors.push(error);
  writeFileSync(reportPath, JSON.stringify({ results, errors }, null, 2));
  currentWindow?.close(); Utils.quit();
}
const timeout = setTimeout(() => finish("Native image verification timed out"), Math.max(20000, BACKGROUND_OPTIONS.length * 2000));
function next(index: number) {
  if (index >= BACKGROUND_OPTIONS.length) { clearTimeout(timeout); finish(); return; }
  const option = BACKGROUND_OPTIONS[index]!;
  const store = new Store(dataDirectory);
  const settings = structuredClone(store.settings);
  settings.reminders[0]!.background = option.id;
  store.saveSettings(settings);
  const persisted = new Store(dataDirectory).settings.reminders[0]!;
  const session: ReminderSession = { id: crypto.randomUUID(), reminder: persisted, isTest: true, expiresAt: null };
  let win: BrowserWindow;
  let spaceSent = false;
  const rpc = BrowserView.defineRPC<ReminderRPC>({ handlers: { requests: {
    getReminder: () => session,
    ready: ({ id }) => {
      if (id !== session.id) return false;
      // Read the actual native DOM through the existing bridge; keep the test window hidden.
      setTimeout(() => win.webview.executeJavascript("window.__electrobunHostBridge.postMessage(JSON.stringify({type:'request',id:'inspect',method:'dismiss',params:{id:'inspect:'+JSON.stringify({source:document.getElementById('background-image').src,width:document.getElementById('background-image').naturalWidth,hidden:document.getElementById('background-image').hidden,background:document.body.dataset.background,overlays:document.querySelectorAll('button,h1,p,.countdown').length})}}))"), 0);
      return true;
    },
    dismiss: ({ id }) => {
      if (id.startsWith("inspect:")) {
        const info = JSON.parse(id.slice(8)) as { source: string; width: number; hidden: boolean; background: string; overlays: number };
        if (info.width <= 0 || info.hidden || info.background !== option.id || info.overlays !== 0 || !decodeURIComponent(info.source).endsWith("/backgrounds/" + option.file)) {
          finish("Wrong native image: " + JSON.stringify(info)); return false;
        }
        results.push({ background: option.id, source: info.source, width: info.width, dismissedBy: null });
        if (index % 2 === 0) {
          win.webview.executeJavascript("document.getElementById('background-image').dispatchEvent(new MouseEvent('mousedown',{button:" + (index / 2 % 3) + ",bubbles:true,cancelable:true}))");
        } else {
          // Prove other keys are ignored before the Space key that should dismiss.
          win.webview.executeJavascript("for (const key of ['a','Escape','Enter','ArrowRight','Tab']) document.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));");
          setTimeout(() => {
            spaceSent = true;
            win.webview.executeJavascript("document.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true,cancelable:true}))");
          }, 150);
        }
        return true;
      }
      if (id !== session.id) return false;
      if (index % 2 === 1 && !spaceSent) {
        finish("Native reminder " + option.id + " dismissed before the Space key was sent");
        return false;
      }
      results[results.length - 1]!.dismissedBy = index % 2 === 0 ? "mouse" : "key";
      console.log("Native image " + option.id + ": saved, loaded and dismissed by " + (index % 2 === 0 ? "mouse" : "key") + ".");
      setTimeout(() => { win.close(); next(index + 1); }, 0);
      return true;
    },
    loadFailed: () => { finish("Native image " + option.id + " failed to load"); return true; },
  } } });
  win = new BrowserWindow({ title: "StandUp Native Image Check", url: "views://reminderview/index.html",
    frame: { width: 360, height: 225 }, renderer: "native", hidden: true, activate: false, rpc,
    allowedProtocols: { views: true, appData: false } });
  currentWindow = win;
}
next(0);
