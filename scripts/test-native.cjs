const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
if (process.platform !== "darwin") throw new Error("This verification requires native macOS WKWebView.");
const root = path.resolve(__dirname, "..");
const base = path.join(root, ".hutch/native-verification");
const source = path.join(root, "build/dev-macos-arm64/StandUp-dev.app");
const app = path.join(base, "StandUpNativeCheck.app");
if (!fs.existsSync(source)) throw new Error("Build the dev app before running test:native.");
fs.mkdirSync(base, { recursive: true });
const reportPath = path.join(base, "report.json");
if (fs.existsSync(reportPath)) fs.unlinkSync(reportPath);
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) throw new Error(command + " failed");
}
run("ditto", [source, app]);
run("bun", ["build", "tests/native/verify-images.ts", "--target=bun", "--outfile=" + path.join(app, "Contents/Resources/app/bun/index.js")]);
const child = spawn("./launcher", [], { cwd: path.join(app, "Contents/MacOS"),
  env: { ...process.env, STANDUP_NATIVE_CHECK_DIR: base }, stdio: "inherit", detached: true });
const timeout = setTimeout(() => { try { process.kill(-child.pid, "SIGTERM"); } catch {} }, 30000);
child.on("exit", code => {
  clearTimeout(timeout);
  try {
    assert.equal(code, 0);
    const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
    assert.deepEqual(report.errors, []);
    assert.equal(report.results.length, 12);
    assert.equal(report.results.every(result => result.dismissedBy === "key" || result.dismissedBy === "mouse"), true);
    assert.equal(report.results.filter(result => result.dismissedBy === "mouse").length, 6);
    console.log("Verified all 12 images and keyboard/mouse dismissal in native WKWebView using isolated settings.");
  } catch (error) { console.error(error); process.exitCode = 1; }
});
