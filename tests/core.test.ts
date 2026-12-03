import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Scheduler } from "../src/bun/scheduler.ts";
import { Store } from "../src/bun/store.ts";
import { DEFAULT_SETTINGS, localDate, validateSettings } from "../src/shared/model.ts";

const tempDirs: string[] = [];
function makeTempDir() {
  const dir = join(import.meta.dir, `.tmp-${crypto.randomUUID()}`);
  mkdirSync(dir, { recursive: true });
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tickTo(scheduler: Scheduler, start: number, end: number, step = 5_000) {
  let result: ReturnType<Scheduler["tick"]> = null;
  for (let now = start + step; now <= end; now += step) result = scheduler.tick(now);
  return result;
}

describe("Scheduler", () => {
  test("fires stand and water reminders at their deadlines and restarts cycles", () => {
    const start = 1_000_000;
    const scheduler = new Scheduler({ ...DEFAULT_SETTINGS, standEveryMin: 1, waterEveryMin: 2 }, start);
    expect(tickTo(scheduler, start, start + 30_000)).toBeNull();
    expect(tickTo(scheduler, start + 30_000, start + 60_000)).toBe("stand");
    expect(scheduler.remaining(start + 60_000).standRemaining).toBe(60);
    expect(tickTo(scheduler, start + 60_000, start + 120_000)).toBe("both");
    expect(scheduler.remaining(start + 120_000).waterRemaining).toBe(120);
  });

  test("preserves remaining time across pause and resume", () => {
    const start = 2_000_000;
    const scheduler = new Scheduler(DEFAULT_SETTINGS, start);
    tickTo(scheduler, start, start + 60_000);
    scheduler.toggle(start + 60_000);
    expect(scheduler.running).toBeFalse();
    expect(scheduler.remaining(start + 60_000).standRemaining).toBe(44 * 60);
    scheduler.toggle(start + 60_000);
    expect(tickTo(scheduler, start + 60_000, start + 60_000 + 44 * 60_000)).toBe("stand");
  });

  test("resets cycles after long sleep instead of emitting catch-up reminders", () => {
    const start = 3_000_000;
    const scheduler = new Scheduler(DEFAULT_SETTINGS, start);
    expect(scheduler.tick(start + 3_600_000)).toBeNull();
    expect(scheduler.remaining(start + 3_600_000).standRemaining).toBe(45 * 60);
  });

  test("reschedules both cycles when intervals are updated", () => {
    const start = 4_000_000;
    const scheduler = new Scheduler(DEFAULT_SETTINGS, start);
    scheduler.update({ ...DEFAULT_SETTINGS, standEveryMin: 10, waterEveryMin: 20 }, start);
    expect(scheduler.remaining(start)).toEqual({ standRemaining: 600, waterRemaining: 1200 });
    expect(tickTo(scheduler, start, start + 600_000)).toBe("stand");
    expect(scheduler.remaining(start + 600_000).waterRemaining).toBe(600);
  });
});

describe("Store", () => {
  test("persists validated settings and records same-day stats atomically", () => {
    const dir = makeTempDir();
    const store = new Store(dir);
    store.saveSettings({ ...DEFAULT_SETTINGS, standEveryMin: 30, sound: false });
    const reopened = new Store(dir);
    expect(reopened.settings).toEqual({ ...DEFAULT_SETTINGS, standEveryMin: 30, sound: false });
    reopened.record("both");
    expect(new Store(dir).stats).toMatchObject({ date: localDate(), total: 1, stand: 1, water: 1 });
  });

  test("falls back to defaults when persisted JSON is malformed", () => {
    const dir = makeTempDir();
    writeFileSync(join(dir, "state.json"), "{not-json");
    const store = new Store(dir);
    expect(store.settings).toEqual(DEFAULT_SETTINGS);
    expect(store.error).toContain("默认设置");
  });

  test("rejects out-of-range reminder intervals", () => {
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, standEveryMin: 1 })).toThrow("5–120");
    expect(() => validateSettings({ ...DEFAULT_SETTINGS, waterEveryMin: 5 })).toThrow("15–180");
    expect(validateSettings({ ...DEFAULT_SETTINGS, sound: true })).toEqual(DEFAULT_SETTINGS);
  });

  test("water-only record increments water without counting stand", () => {
    const dir = makeTempDir();
    const store = new Store(dir);
    store.record("water");
    expect(store.stats).toMatchObject({ total: 1, stand: 0, water: 1 });
  });

  test("rolls stats over when the local date changes", () => {
    const dir = makeTempDir();
    const store = new Store(dir);
    store.record("both");
    const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
    store.rollover(tomorrow);
    expect(store.stats).toMatchObject({ date: localDate(tomorrow), total: 0, stand: 0, water: 0 });
    // Reopening through Store intentionally ignores non-today stats; verify the disk payload directly.
    const persisted = JSON.parse(readFileSync(join(dir, "state.json"), "utf8"));
    expect(persisted.stats).toMatchObject({ date: localDate(tomorrow), total: 0, stand: 0, water: 0 });
  });

  test("keeps a malformed state file untouched until settings are saved explicitly", () => {
    const dir = makeTempDir();
    const file = join(dir, "state.json");
    writeFileSync(file, "{not-json");
    const store = new Store(dir);
    store.rollover();
    expect(readFileSync(file, "utf8")).toBe("{not-json");
    store.saveSettings(DEFAULT_SETTINGS);
    expect(store.error).toBeNull();
    const reopened = new Store(dir);
    expect(reopened.error).toBeNull();
    expect(reopened.settings).toEqual(DEFAULT_SETTINGS);
  });
});
