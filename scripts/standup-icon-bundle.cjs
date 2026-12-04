/** Package the existing PNG artwork, without redrawing it, and bind it to the macOS bundle. */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const iconEntries = [
  ["icp4", "icon_16x16.png", 16],
  ["icp5", "icon_32x32.png", 32],
  ["icp6", "icon_32x32@2x.png", 64],
  ["ic07", "icon_128x128.png", 128],
  ["ic08", "icon_256x256.png", 256],
  ["ic09", "icon_512x512.png", 512],
  ["ic10", "icon_512x512@2x.png", 1024],
  ["ic11", "icon_16x16@2x.png", 32],
  ["ic12", "icon_32x32@2x.png", 64],
  ["ic13", "icon_128x128@2x.png", 256],
  ["ic14", "icon_256x256@2x.png", 512],
];
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
function createIcns(iconset) {
  const chunks = iconEntries.map(([type, filename, size]) => {
    const png = fs.readFileSync(path.join(iconset, filename));
    if (png.length < 33 || !png.subarray(0, 8).equals(pngSignature) ||
        png.toString("ascii", 12, 16) !== "IHDR" ||
        png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size)
      throw new Error("Invalid app icon PNG: " + filename);
    const header = Buffer.alloc(8);
    header.write(type, 0, "ascii");
    header.writeUInt32BE(png.length + 8, 4);
    return Buffer.concat([header, png]);
  });
  const header = Buffer.alloc(8);
  header.write("icns", 0, "ascii");
  header.writeUInt32BE(8 + chunks.reduce((total, chunk) => total + chunk.length, 0), 4);
  return Buffer.concat([header, ...chunks]);
}
function findBundle(env) {
  const wrapper = env.ELECTROBUN_WRAPPER_BUNDLE_PATH;
  if (wrapper && wrapper.endsWith(".app") && fs.existsSync(wrapper)) return path.resolve(wrapper);
  const buildDir = env.ELECTROBUN_BUILD_DIR;
  if (!buildDir || !fs.existsSync(buildDir)) throw new Error("Missing macOS bundle location in postWrap hook.");
  const candidates = [];
  function scan(dir, depth) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const item = path.join(dir, entry.name);
      if (entry.name.endsWith(".app")) candidates.push(item);
      else if (depth > 0) scan(item, depth - 1);
    }
  }
  if (buildDir.endsWith(".app")) candidates.push(buildDir);
  else scan(buildDir, 1);
  if (candidates.length !== 1) throw new Error("Expected exactly one macOS app bundle, found " + candidates.length);
  return path.resolve(candidates[0]);
}
function bindIcon(bundle, bytes, run = execFileSync) {
  const plist = path.join(bundle, "Contents/Info.plist");
  const resources = path.join(bundle, "Contents/Resources");
  if (!fs.existsSync(plist) || !fs.statSync(resources).isDirectory())
    throw new Error("Incomplete macOS app bundle: " + bundle);
  const filename = "StandUp.icns";
  fs.writeFileSync(path.join(resources, filename), bytes);
  run("/usr/bin/plutil", ["-replace", "CFBundleIconFile", "-string", filename, plist]);
  const declared = String(run("/usr/bin/plutil", ["-extract", "CFBundleIconFile", "raw", "-o", "-", plist])).trim();
  if (declared !== filename || !fs.readFileSync(path.join(resources, declared)).equals(bytes))
    throw new Error("macOS app icon binding verification failed.");
}
function main() {
  if (process.platform !== "darwin") {
    console.log("StandUp app icon binding: macOS-only, skipped on " + process.platform);
    return;
  }
  const root = path.resolve(__dirname, "..");
  const bytes = createIcns(path.join(root, "assets/icon.iconset"));
  const bundle = findBundle(process.env);
  bindIcon(bundle, bytes);
  console.log("StandUp app icon bound and verified: " + bundle);
}
// Hutch imports hook modules and invokes their default function export.
module.exports = Object.assign(main, { createIcns, findBundle, bindIcon, iconEntries });
if (require.main === module) main();
