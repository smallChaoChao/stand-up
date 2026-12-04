import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from "bun:test";
import type { ReminderDefinition } from "../src/shared/model";
import { defaultSettings } from "../src/shared/model";

type RPC = { handlers: { requests: { ready: (p: { id: string }) => boolean; dismiss: (p: { id: string }) => boolean; loadFailed: (p: { id: string }) => boolean; getReminder: () => unknown } } };
class FakeWindow {
  static windows: FakeWindow[] = [];
  id = FakeWindow.windows.length + 1;
  rpc: RPC;
  visible = false;
  closed = false;
  messages: unknown[] = [];
  handlers = new Map<string, (event: unknown) => void>();
  webview = { rpc: { send: { started: (session: unknown) => { this.messages.push(structuredClone(session)); } } } };
  constructor(options: { rpc: RPC }) { this.rpc = options.rpc; FakeWindow.windows.push(this); }
  on(name: string, handler: (event: unknown) => void) { this.handlers.set(name, handler); }
  setAlwaysOnTop() {}
  setVisibleOnAllWorkspaces() {}
  showInactive() { this.visible = true; }
  activate() {}
  hide() { this.visible = false; }
  close() { this.closed = true; }
}
const bounds = { x: 0, y: 0, width: 1440, height: 900 };
mock.module("electrobun/main", () => ({ BrowserWindow: FakeWindow, BrowserView: { defineRPC: (value: unknown) => value },
  Screen: { getAllDisplays: () => [{ bounds }, { bounds: { ...bounds, x: 1440 } }], getPrimaryDisplay: () => ({ bounds }) } }));
const { ReminderWindows } = await import("../src/bun/reminder");
const { SoundPlayer } = await import("../src/bun/sounds");
let windows: InstanceType<typeof ReminderWindows>;
let sounds: InstanceType<typeof SoundPlayer>;
let shown: Array<[string, boolean]>;
let errors: string[];
beforeEach(() => {
  FakeWindow.windows = []; shown = []; errors = [];
  sounds = new SoundPlayer(message => errors.push(message));
  spyOn(sounds, "play").mockReturnValue(true);
  windows = new ReminderWindows((id, isTest) => shown.push([id, isTest]), message => errors.push(message), sounds);
});
afterEach(() => { windows.closeAll(); mock.restore(); });
function readyAll(offset = 0) {
  for (const win of FakeWindow.windows.slice(offset)) {
    const session = win.rpc.handlers.requests.getReminder() as { id: string };
    win.rpc.handlers.requests.ready({ id: session.id });
  }
}
function remind(id = "stand", durationSec = 10): ReminderDefinition {
  return { ...defaultSettings().reminders[0]!, id, durationSec };
}
describe("Reminder window lifecycle", () => {
  test("non-Space native keys and repeated Space never dismiss reminder windows", () => {
    windows.show(remind(), true); readyAll();
    const handler = FakeWindow.windows[0]!.handlers.get("keyDown")!;
    for (const keyCode of [0, 36, 48, 53, 123, 124]) handler({ data: { keyCode, isRepeat: false } });
    handler({ data: { keyCode: 49, isRepeat: true } });
    expect(FakeWindow.windows.every(win => !win.closed && win.visible)).toBeTrue();
  });
  test("Space dismissal request closes all display windows", () => {
    windows.show(remind(), true); readyAll();
    const win = FakeWindow.windows[0]!;
    const session = win.rpc.handlers.requests.getReminder() as { id: string };
    expect(win.rpc.handlers.requests.dismiss({ id: session.id })).toBeTrue();
    expect(FakeWindow.windows.every(win => win.closed)).toBeTrue();
  });
  test("automatically closes image reminders after their duration without a web countdown", async () => {
    windows.show(remind("stand", 1), true); readyAll();
    expect(FakeWindow.windows[0]!.visible).toBeTrue();
    await Bun.sleep(1100);
    expect(FakeWindow.windows.every(win => win.closed)).toBeTrue();
  });
  test("image load errors close every window and report the problem", () => {
    windows.show(remind(), true);
    const win = FakeWindow.windows[0]!;
    const session = win.rpc.handlers.requests.getReminder() as { id: string };
    expect(win.rpc.handlers.requests.loadFailed({ id: "stale" })).toBeFalse();
    expect(win.rpc.handlers.requests.loadFailed({ id: session.id })).toBeTrue();
    expect(FakeWindow.windows.every(item => item.closed)).toBeTrue();
    expect(errors[0]).toContain("图片加载失败");
    expect(shown).toEqual([]);
  });
  test("waits for every display and uses the configured duration for its close deadline", () => {
    windows.show(remind("stand", 25), true);
    const [first, second] = FakeWindow.windows;
    const session = first!.rpc.handlers.requests.getReminder() as { id: string };
    expect(first!.rpc.handlers.requests.ready({ id: "stale" })).toBeFalse();
    first!.rpc.handlers.requests.ready({ id: session.id });
    expect(first!.visible).toBeFalse(); expect(shown).toEqual([]);
    const before = Date.now(); second!.rpc.handlers.requests.ready({ id: session.id });
    const started = first!.messages[0] as { expiresAt: number; reminder: ReminderDefinition };
    expect(started.expiresAt).toBeGreaterThanOrEqual(before + 25000);
    expect(started.expiresAt).toBeLessThanOrEqual(Date.now() + 25000);
    expect(first!.visible && second!.visible).toBeTrue();
    expect(shown).toEqual([["stand", true]]); expect(errors).toEqual([]);
  });
  test("scheduled reminders queue and display separately with their own settings", async () => {
    windows.schedule([remind("stand", 10), remind("water", 20)]); readyAll();
    expect(FakeWindow.windows.length).toBe(2);
    const first = FakeWindow.windows[0]!;
    const session = first.rpc.handlers.requests.getReminder() as { id: string };
    first.rpc.handlers.requests.dismiss({ id: session.id }); await Promise.resolve();
    expect(first.closed).toBeTrue(); expect(FakeWindow.windows.length).toBe(4);
    readyAll(2);
    const second = FakeWindow.windows[2]!.messages[0] as { reminder: ReminderDefinition };
    expect(second.reminder.id).toBe("water"); expect(second.reminder.durationSec).toBe(20);
    expect(shown).toEqual([["stand", false], ["water", false]]);
  });
  test("disabling a scheduled reminder removes it from the queue and pause clears everything", async () => {
    windows.schedule([remind(), remind("water")]); readyAll();
    windows.synchronize([remind(), { ...remind("water"), enabled: false }]);
    windows.closeAll(); await Promise.resolve();
    expect(FakeWindow.windows.length).toBe(2);
    expect(FakeWindow.windows.every(win => win.closed)).toBeTrue();
  });
  test("repeated immediate clicks do not create overlapping reminder windows", () => {
    expect(windows.show(remind(), true)).toBeTrue();
    expect(windows.show(remind("water"), true)).toBeFalse();
    expect(FakeWindow.windows.length).toBe(2);
    readyAll(); expect(shown).toEqual([["stand", true]]);
  });
});
