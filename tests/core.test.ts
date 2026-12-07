import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Scheduler } from "../src/bun/scheduler.ts";
import { Store } from "../src/bun/store.ts";
import { defaultSettings, localDate, validateSettings, validateReminder, validateSound } from "../src/shared/model.ts";
import type { Settings, ReminderDefinition } from "../src/shared/model.ts";
import { BACKGROUND_OPTIONS, validateBackground, backgroundImage } from "../src/shared/backgrounds.ts";

const tempDirs: string[] = [];
function makeTempDir() {
  const dir = join(import.meta.dir, ".tmp-" + crypto.randomUUID());
  mkdirSync(dir, { recursive: true }); tempDirs.push(dir); return dir;
}
afterEach(() => { for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function tickTo(scheduler: Scheduler, start: number, end: number, step = 5000) {
  let result: ReturnType<Scheduler["tick"]> = null;
  for (let now = start + step; now <= end; now += step) result = scheduler.tick(now);
  return result;
}
function settings(stand = 45, water = 60): Settings {
  const value = defaultSettings(); value.reminders[0]!.intervalMin = stand; value.reminders[1]!.intervalMin = water; return value;
}
function custom(overrides: Partial<ReminderDefinition> = {}): ReminderDefinition {
  return { id: "eyes", title: "休息眼睛", message: "看向远处。", intervalMin: 20, durationSec: 15, sound: "dawn", enabled: true, background: "1", ...overrides };
}

describe("Scheduler", () => {
  test("fires independent reminders and returns simultaneous deadlines without dropping either", () => {
    const start = 1000000, scheduler = new Scheduler(settings(1, 2), start);
    expect(tickTo(scheduler, start, start + 30000)).toBeNull();
    expect(tickTo(scheduler, start + 30000, start + 60000)).toEqual(["stand"]);
    expect(scheduler.remaining(start + 60000).stand).toBe(60);
    expect(tickTo(scheduler, start + 60000, start + 120000)).toEqual(["stand", "water"]);
  });
  test("preserves remaining time across pause and resume", () => {
    const start = 2000000, scheduler = new Scheduler(settings(), start);
    tickTo(scheduler, start, start + 60000); scheduler.toggle(start + 60000);
    expect(scheduler.running).toBeFalse();
    expect(scheduler.remaining(start + 3600000).stand).toBe(44 * 60);
    scheduler.toggle(start + 3600000);
    expect(tickTo(scheduler, start + 3600000, start + 3600000 + 44 * 60000)).toEqual(["stand"]);
  });
  test("resets after sleep and clock rollback without emitting accumulated reminders", () => {
    const start = 3000000, scheduler = new Scheduler(settings(), start);
    expect(scheduler.tick(start + 3600000)).toBeNull();
    expect(scheduler.remaining(start + 3600000).stand).toBe(45 * 60);
    expect(scheduler.tick(start)).toBeNull();
    expect(scheduler.remaining(start).water).toBe(60 * 60);
  });
  test("disabled reminders stop firing; re-enabling starts a fresh cycle", () => {
    const start = 4000000, value = settings(1, 2), scheduler = new Scheduler(value, start);
    value.reminders[0]!.enabled = false; scheduler.update(value, start + 30000);
    expect(scheduler.remaining(start + 30000).stand).toBeNull();
    expect(tickTo(scheduler, start, start + 60000)).toBeNull();
    value.reminders[0]!.enabled = true; scheduler.update(value, start + 60000);
    expect(scheduler.remaining(start + 60000).stand).toBe(60);
  });
  test("all reminders can be disabled", () => {
    const value = settings(1, 1); value.reminders.forEach(r => { r.enabled = false; });
    const scheduler = new Scheduler(value, 0);
    expect(tickTo(scheduler, 0, 120000)).toBeNull();
    expect(scheduler.remaining(120000)).toEqual({ stand: null, water: null });
  });
  test("editing one interval preserves other timers and editing sound preserves its own timer", () => {
    const start = 5000000, value = settings(), scheduler = new Scheduler(value, start);
    value.reminders[0]!.intervalMin = 10; scheduler.update(value, start + 30000);
    expect(scheduler.remaining(start + 30000)).toEqual({ stand: 600, water: 3570 });
    value.reminders[0]!.sound = "wood"; value.reminders[0]!.durationSec = 25;
    scheduler.update(value, start + 45000);
    expect(scheduler.remaining(start + 45000).stand).toBe(585);
  });
  test("custom reminders schedule independently and disappear when deleted", () => {
    const start = 6000000, value = settings(2, 3), scheduler = new Scheduler(value, start);
    value.reminders.push(custom({ intervalMin: 1 })); scheduler.update(value, start);
    expect(tickTo(scheduler, start, start + 60000)).toEqual(["eyes"]);
    value.reminders.pop(); scheduler.update(value, start + 60000);
    expect(scheduler.remaining(start + 60000).eyes).toBeUndefined();
    expect(tickTo(scheduler, start + 60000, start + 120000)).toEqual(["stand"]);
  });
  test("adding and changing intervals while paused creates paused timers", () => {
    const start = 7000000, value = settings(), scheduler = new Scheduler(value, start);
    scheduler.toggle(start); value.reminders.push(custom({ intervalMin: 1 }));
    value.reminders[0]!.intervalMin = 2; scheduler.update(value, start + 10000);
    expect(scheduler.remaining(start + 100000).eyes).toBe(60);
    scheduler.toggle(start + 100000);
    expect(tickTo(scheduler, start + 100000, start + 160000)).toEqual(["eyes"]);
  });
  test("reset restarts only the target timer and waits a full interval before firing", () => {
    const value = settings(1, 2), original = structuredClone(value), scheduler = new Scheduler(value, 0);
    tickTo(scheduler, 0, 30000); scheduler.reset("stand", 30000);
    expect(scheduler.remaining(30000)).toEqual({ stand: 60, water: 90 });
    expect(scheduler.running).toBeTrue(); expect(value).toEqual(original);
    expect(tickTo(scheduler, 30000, 60000)).toBeNull();
    expect(scheduler.remaining(60000)).toEqual({ stand: 30, water: 60 });
    expect(tickTo(scheduler, 60000, 90000)).toEqual(["stand"]);
    expect(tickTo(scheduler, 90000, 120000)).toEqual(["water"]);
  });
  test("reset uses the latest saved interval and works repeatedly for custom reminders", () => {
    const value = settings(3, 4); value.reminders.push(custom({ intervalMin: 1 }));
    const scheduler = new Scheduler(value, 0); tickTo(scheduler, 0, 20000);
    value.reminders[2]!.intervalMin = 2; scheduler.update(value, 20000);
    tickTo(scheduler, 20000, 30000); scheduler.reset("eyes", 30000);
    expect(scheduler.remaining(30000)).toEqual({ stand: 150, water: 210, eyes: 120 });
    tickTo(scheduler, 30000, 40000); scheduler.reset("eyes", 40000);
    expect(scheduler.remaining(40000)).toEqual({ stand: 140, water: 200, eyes: 120 });
    expect(tickTo(scheduler, 40000, 155000)).toBeNull();
    expect(tickTo(scheduler, 155000, 160000)).toEqual(["eyes"]);
  });
  test("reset while paused replaces only the target frozen time without resuming", () => {
    const scheduler = new Scheduler(settings(1, 2), 0);
    tickTo(scheduler, 0, 30000); scheduler.toggle(30000); scheduler.reset("stand", 45000);
    expect(scheduler.running).toBeFalse();
    expect(scheduler.remaining(100000)).toEqual({ stand: 60, water: 90 });
    expect(tickTo(scheduler, 30000, 100000)).toBeNull();
    scheduler.toggle(100000);
    expect(tickTo(scheduler, 100000, 155000)).toBeNull();
    expect(tickTo(scheduler, 155000, 160000)).toEqual(["stand"]);
    expect(scheduler.remaining(160000).water).toBe(30);
  });
  test("reset does not enable a disabled reminder", () => {
    const value = settings(1, 3); value.reminders[0]!.enabled = false;
    const scheduler = new Scheduler(value, 0); tickTo(scheduler, 0, 30000);
    scheduler.reset("stand", 30000);
    expect(scheduler.remaining(30000)).toEqual({ stand: null, water: 150 });
    expect(value.reminders[0]!.enabled).toBeFalse();
    expect(tickTo(scheduler, 30000, 120000)).toBeNull();
    value.reminders[0]!.enabled = true; scheduler.update(value, 120000);
    expect(scheduler.remaining(120000).stand).toBe(60);
    expect(tickTo(scheduler, 120000, 180000)).toEqual(["stand", "water"]);
  });
  test("reset rejects unknown or deleted IDs without altering other timers", () => {
    const value = settings(); value.reminders.push(custom());
    const scheduler = new Scheduler(value, 0); value.reminders.pop(); scheduler.update(value, 20000);
    const before = scheduler.remaining(20000);
    for (const id of ["missing", "eyes"]) expect(() => scheduler.reset(id, 20000)).toThrow("提醒不存在");
    expect(scheduler.remaining(20000)).toEqual(before); expect(scheduler.running).toBeTrue();
  });
  test("reset leaves global sleep detection intact for all timers", () => {
    const scheduler = new Scheduler(settings(1, 2), 0);
    scheduler.tick(5000); scheduler.reset("stand", 60000);
    expect(scheduler.tick(60000)).toBeNull();
    expect(scheduler.remaining(60000)).toEqual({ stand: 60, water: 120 });
  });
});
describe("Settings validation", () => {
  test("older per-item settings migrate to an image without losing their intervals", () => {
    const value = { reminders: defaultSettings().reminders.map(({ background: _background, ...r }) => r) };
    expect(validateSettings(value).reminders.map(r => r.background)).toEqual(["9", "9"]);
    expect(validateBackground("classic")).toBe("9");
    expect(validateBackground("12")).toBe("12");
    expect(() => validateBackground("../ref/icon.png")).toThrow("提醒图片");
  });
  test("background assets resolve correctly across native views hosts and web previews", () => {
    expect(new URL(backgroundImage("1", false, "views://reminderview/index.html"), "views://reminderview/index.html").href).toBe("views://assets/backgrounds/1.png");
    expect(new URL(backgroundImage("12", true, "views://mainview/index.html"), "views://mainview/index.html").href).toBe("views://assets/backgrounds/12.png");
    expect(new URL(backgroundImage("12", false, "http://127.0.0.1/views/mainview/index.html"), "http://127.0.0.1/views/mainview/index.html").href).toBe("http://127.0.0.1/views/assets/backgrounds/12.png");
    expect(BACKGROUND_OPTIONS.length).toBeGreaterThanOrEqual(20);
    expect(defaultSettings().reminders.map(r => r.background)).toEqual(["9", "9"]);
  });
  test("ships two enabled defaults with independent audio and a ten-second duration", () => {
    expect(defaultSettings().reminders.map(r => [r.id, r.enabled, r.durationSec])).toEqual([["stand", true, 10], ["water", true, 10]]);
    expect(validateSettings(defaultSettings())).toEqual(defaultSettings());
    const copy = defaultSettings(); copy.reminders[0]!.enabled = false;
    expect(defaultSettings().reminders[0]!.enabled).toBeTrue();
  });
  test("rejects invalid intervals, durations, titles, sounds and duplicate IDs", () => {
    for (const intervalMin of [0, 1441, 2.5, NaN]) expect(() => validateReminder(custom({ intervalMin }))).toThrow("1–1440");
    for (const durationSec of [0, 301, 1.5]) expect(() => validateReminder(custom({ durationSec }))).toThrow("1–300");
    expect(() => validateReminder(custom({ title: "  " }))).toThrow("名称");
    expect(() => validateSound("../../sound.wav")).toThrow("音效");
    const value = settings(); value.reminders.push(custom({ id: "stand" }));
    expect(() => validateSettings(value)).toThrow("重复");
    expect(() => validateReminder(custom({ id: "__proto__" }))).toThrow("标识");
  });
  test("allows disabled defaults but prevents deleting them and caps custom reminders", () => {
    const value = settings(); value.reminders.forEach(r => { r.enabled = false; });
    expect(validateSettings(value)).toEqual(value);
    expect(() => validateSettings({ reminders: [value.reminders[0], custom()] })).toThrow("不能删除");
    for (let i = 0; i < 31; i++) value.reminders.push(custom({ id: "custom-" + i }));
    expect(() => validateSettings(value)).toThrow("30");
  });
});
describe("Store", () => {
  test("persists per-reminder edits, disabled state, custom items and stats", () => {
    const dir = makeTempDir(), store = new Store(dir), value = settings(30, 90);
    value.reminders[0]!.enabled = false; value.reminders[1]!.sound = "none";
    value.reminders[0]!.background = "4"; value.reminders[1]!.background = "8"; value.reminders.push(custom());
    store.saveSettings(value); store.record("water"); store.record("eyes");
    const reopened = new Store(dir);
    expect(reopened.settings).toEqual(value);
    expect(reopened.stats).toMatchObject({ total: 2, stand: 0, water: 1 });
    expect(JSON.parse(readFileSync(store.path, "utf8")).version).toBe(3);
  });
  test("migrates version one without overwriting the original until settings are saved", () => {
    const dir = makeTempDir(), file = join(dir, "state.json");
    const raw = JSON.stringify({ version: 1, settings: { standEveryMin: 30, waterEveryMin: 90, sound: false }, stats: { date: localDate(), total: 4, stand: 3, water: 1 } });
    writeFileSync(file, raw); const store = new Store(dir);
    expect(store.error).toBeNull();
    expect(store.settings.reminders.map(r => [r.intervalMin, r.sound, r.durationSec])).toEqual([[30, "none", 10], [90, "none", 10]]);
    expect(store.stats.total).toBe(4); expect(readFileSync(file, "utf8")).toBe(raw);
    store.saveSettings(store.settings);
    expect(new Store(dir).settings).toEqual(store.settings);
  });
  test("keeps malformed settings intact until the user saves explicitly", () => {
    const dir = makeTempDir(), file = join(dir, "state.json"); writeFileSync(file, "{not-json");
    const store = new Store(dir); expect(store.settings).toEqual(defaultSettings()); expect(store.error).toContain("默认设置");
    store.record("stand"); store.rollover(Date.now() + 86400000);
    expect(readFileSync(file, "utf8")).toBe("{not-json");
    store.saveSettings(defaultSettings()); expect(new Store(dir).error).toBeNull();
  });
  test("a failed validation leaves both memory and disk unchanged", () => {
    const dir = makeTempDir(), store = new Store(dir); store.saveSettings(defaultSettings());
    const raw = readFileSync(store.path, "utf8"), invalid = settings(); invalid.reminders[0]!.durationSec = -1;
    expect(() => store.saveSettings(invalid)).toThrow();
    expect(store.settings).toEqual(defaultSettings()); expect(readFileSync(store.path, "utf8")).toBe(raw);
  });
  test("rolls daily stats over without changing reminder settings", () => {
    const dir = makeTempDir(), store = new Store(dir); store.record("stand");
    const tomorrow = Date.now() + 86400000; store.rollover(tomorrow);
    expect(store.stats).toEqual({ date: localDate(tomorrow), total: 0, stand: 0, water: 0 });
    expect(store.settings).toEqual(defaultSettings());
  });
});
