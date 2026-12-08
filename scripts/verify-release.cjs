/** Validate the Windows release icon so a missing or placeholder ICO cannot ship. */
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function readPngHeader(buffer) {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(pngSignature) ||
      buffer.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), bitDepth: buffer[24], colorType: buffer[25] };
}

/** ICO directory: reserved 0, type 1, then 16-byte entries with a 0 meaning 256px. */
function readIco(buffer) {
  if (buffer.length < 6 || buffer.readUInt16LE(0) !== 0 || buffer.readUInt16LE(2) !== 1) return null;
  const count = buffer.readUInt16LE(4);
  if (!count || buffer.length < 6 + 16 * count) return null;
  const entries = [];
  for (let index = 0; index < count; index++) {
    const at = 6 + 16 * index;
    const size = buffer.readUInt32LE(at + 8);
    const offset = buffer.readUInt32LE(at + 12);
    if (!size || !offset || offset + size > buffer.length) return null;
    entries.push({ width: buffer[at] === 0 ? 256 : buffer[at], height: buffer[at + 1] === 0 ? 256 : buffer[at + 1], size, offset });
  }
  return entries;
}

function resolveInside(rootDir, relative) {
  const absolute = path.resolve(rootDir, relative);
  if (!absolute.startsWith(rootDir + path.sep)) throw new Error("Path escapes the project: " + relative);
  if (!fs.existsSync(absolute)) throw new Error("Missing file: " + relative);
  return absolute;
}

function verifyIcon(rootDir, relative, icoRelative) {
  const file = resolveInside(rootDir, relative);
  const header = readPngHeader(fs.readFileSync(file));
  if (!header) throw new Error("Windows icon must be a PNG: " + relative);
  if (header.width !== header.height || header.width < 256)
    throw new Error("Windows icon must be a square PNG of at least 256px: " + relative);
  if (header.bitDepth !== 8) throw new Error("Windows icon PNG must use 8-bit channels: " + relative);
  const result = { png: header, ico: null };
  if (icoRelative) {
    const entries = readIco(fs.readFileSync(resolveInside(rootDir, icoRelative)));
    if (!entries) throw new Error("Windows icon is not a valid ICO: " + icoRelative);
    if (!entries.some(entry => entry.width >= 256 && entry.height >= 256))
      throw new Error("Windows ICO is missing a 256px image: " + icoRelative);
    result.ico = entries.map(entry => entry.width + "x" + entry.height);
  }
  return result;
}

function main() {
  if (process.platform !== "win32") {
    console.log("StandUp Windows icon verification: Windows-only, skipped on " + process.platform);
    return;
  }
  const ico = process.argv[2] || (fs.existsSync(path.join(root, "build", "StandUp.ico")) ? "build/StandUp.ico" : null);
  const result = verifyIcon(root, "assets/ui/app-icon.png", ico);
  console.log("StandUp Windows icon verified: " + result.png.width + "px PNG" +
    (result.ico ? ", ICO " + result.ico.join("/") : " (ico conversion not present)"));
}

module.exports = Object.assign(main, { readPngHeader, readIco, verifyIcon, resolveInside });
if (require.main === module) main();
