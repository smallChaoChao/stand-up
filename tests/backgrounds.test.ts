import { afterEach, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { prepareBackgrounds } from "../scripts/background-catalog";
import { Store } from "../src/bun/store";
import { defaultSettings, emptyStats } from "../src/shared/model";
const dirs: string[] = [];
function temp() {
  const dir = mkdtempSync(join(tmpdir(), "standup-catalog-"));
  dirs.push(dir);
  return dir;
}
afterEach(() =>
  dirs
    .splice(0)
    .forEach((dir) => rmSync(dir, { recursive: true, force: true })),
);
test("discovers arbitrary supported filenames, uses numeric order and packages each original once", () => {
  const dir = temp();
  mkdirSync(join(dir, "assets/bg"), { recursive: true });
  mkdirSync(join(dir, "src/shared"), { recursive: true });
  for (const file of [
    "10.png",
    "2.png",
    "9.png",
    "傍晚 #21.JPG",
    "a.webp",
    ".DS_Store",
    "notes.txt",
  ])
    writeFileSync(join(dir, "assets/bg", file), "fixture");
  const initial = prepareBackgrounds(dir);
  expect(initial.options.map((o) => o.file).slice(0, 3)).toEqual([
    "2.png",
    "9.png",
    "10.png",
  ]);
  expect(initial.options).toHaveLength(5);
  expect(initial.copy["assets/bg/傍晚 #21.JPG"]).toBe(
    "views/assets/backgrounds/傍晚 #21.JPG",
  );
  writeFileSync(join(dir, "assets/bg", "21.avif"), "fixture");
  expect(prepareBackgrounds(dir).options).toHaveLength(6);
  rmSync(join(dir, "assets/bg/2.png"));
  const rebuilt = prepareBackgrounds(dir);
  expect(rebuilt.options).toHaveLength(5);
  expect(rebuilt.copy["assets/bg/2.png"]).toBeUndefined();
  expect(
    JSON.parse(
      readFileSync(
        join(dir, "src/shared/background-catalog.generated.json"),
        "utf8",
      ),
    ),
  ).toEqual(rebuilt.options);
});
test("duplicate filename stems fail with a helpful build error", () => {
  const dir = temp();
  mkdirSync(join(dir, "assets/bg"), { recursive: true });
  writeFileSync(join(dir, "assets/bg/a.png"), "fixture");
  writeFileSync(join(dir, "assets/bg/a.jpg"), "fixture");
  expect(() => prepareBackgrounds(dir)).toThrow("Duplicate");
});
test("version two migrates only retired artwork, keeping timers, audio, switches and custom reminders", () => {
  const dir = temp(),
    settings = defaultSettings();
  settings.reminders[0]!.intervalMin = 31;
  settings.reminders[0]!.enabled = false;
  settings.reminders[0]!.background = "4";
  settings.reminders[1]!.sound = "none";
  settings.reminders.push({
    ...settings.reminders[1]!,
    id: "eyes",
    title: "休息眼睛",
    message: "look far",
    background: "12",
  });
  const raw = JSON.stringify({ version: 2, settings, stats: emptyStats() });
  writeFileSync(join(dir, "state.json"), raw);
  const store = new Store(dir);
  expect(store.error).toBeNull();
  expect(store.settings.reminders.map((r) => r.background)).toEqual([
    "9",
    "9",
    "9",
  ]);
  expect(store.settings.reminders[0]).toMatchObject({
    intervalMin: 31,
    enabled: false,
  });
  expect(store.settings.reminders[2]).toMatchObject({
    title: "休息眼睛",
    message: "look far",
    sound: "none",
  });
  expect(readFileSync(store.path, "utf8")).toBe(raw);
  store.saveSettings(store.settings);
  expect(JSON.parse(readFileSync(store.path, "utf8")).version).toBe(3);
});
test("deleted image falls back to 9 without discarding the rest of saved settings", () => {
  const dir = temp(),
    settings = defaultSettings();
  settings.reminders[0]!.background = "deleted-photo";
  settings.reminders[0]!.intervalMin = 83;
  writeFileSync(
    join(dir, "state.json"),
    JSON.stringify({ version: 3, settings, stats: emptyStats() }),
  );
  const store = new Store(dir);
  expect(store.error).toBeNull();
  expect(store.settings.reminders[0]).toMatchObject({
    intervalMin: 83,
    background: "9",
  });
});
