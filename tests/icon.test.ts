import { describe, test, expect } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const { createIcns, findBundle, bindIcon, iconEntries } = require("../scripts/standup-icon-bundle.cjs");
const iconset = resolve(import.meta.dir, "../assets/icon.iconset");

describe("existing StandUP app icon packaging", () => {
  test("Hutch can invoke the CommonJS hook's default function export", () => {
    // ESM interop maps module.exports of a .cjs hook to its default export.
    const hook = require("../scripts/standup-icon-bundle.cjs");
    expect(typeof hook).toBe("function");
    expect(typeof hook.createIcns).toBe("function");
  });
  test("ICNS contains every original PNG byte-for-byte at its declared size", () => {
    const bytes = createIcns(iconset);
    expect(bytes.toString("ascii", 0, 4)).toBe("icns");
    expect(bytes.readUInt32BE(4)).toBe(bytes.length);
    let offset = 8;
    for (const [type, filename] of iconEntries) {
      expect(bytes.toString("ascii", offset, offset + 4)).toBe(type);
      const length = bytes.readUInt32BE(offset + 4);
      expect(bytes.subarray(offset + 8, offset + length).equals(readFileSync(join(iconset, filename)))).toBe(true);
      offset += length;
    }
    expect(offset).toBe(bytes.length);
  });
  test("invalid or missing icons fail rather than silently shipping an empty icon", () => {
    const dir = mkdtempSync(join(tmpdir(), "standup-invalid-icon-"));
    try {
      expect(() => createIcns(dir)).toThrow();
      writeFileSync(join(dir, "icon_16x16.png"), Buffer.alloc(40));
      expect(() => createIcns(dir)).toThrow("Invalid app icon PNG");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  test("postWrap resolves the bundle, writes Resources/StandUp.icns and verifies its plist declaration", () => {
    const dir = mkdtempSync(join(tmpdir(), "standup-bundle-icon-"));
    const bundle = join(dir, "StandUp.app");
    const resources = join(bundle, "Contents/Resources");
    const plist = join(bundle, "Contents/Info.plist");
    mkdirSync(resources, { recursive: true });
    writeFileSync(plist, "test plist placeholder");
    try {
      expect(findBundle({ ELECTROBUN_BUILD_DIR: dir })).toBe(bundle);
      expect(findBundle({ ELECTROBUN_WRAPPER_BUNDLE_PATH: bundle })).toBe(bundle);
      const calls: string[][] = [];
      const bytes = createIcns(iconset);
      bindIcon(bundle, bytes, (command: string, args: string[]) => {
        expect(command).toBe("/usr/bin/plutil");
        calls.push(args);
        return args[0] === "-extract" ? "StandUp.icns\n" : "";
      });
      expect(readFileSync(join(resources, "StandUp.icns")).equals(bytes)).toBe(true);
      expect(calls).toEqual([
        ["-replace", "CFBundleIconFile", "-string", "StandUp.icns", plist],
        ["-extract", "CFBundleIconFile", "raw", "-o", "-", plist],
      ]);
      expect(() => bindIcon(bundle, bytes, () => "wrong.icns")).toThrow("binding verification failed");
      mkdirSync(join(dir, "Other.app"));
      expect(() => findBundle({ ELECTROBUN_BUILD_DIR: dir })).toThrow("exactly one");
      expect(() => findBundle({})).toThrow("Missing macOS bundle location");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
