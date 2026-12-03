/** Render the StandUP wordmark as macOS icons; the menu bar uses native ST text. */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "..");
const iconset = path.join(root, "assets/icon.iconset");
const ui = path.join(root, "assets/ui");
fs.mkdirSync(iconset, { recursive: true });
fs.mkdirSync(ui, { recursive: true });
const app = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect x="20" y="20" width="472" height="472" rx="116" fill="#25262e"/><text x="256" y="278" text-anchor="middle" font-family="Helvetica Neue,Helvetica,sans-serif" font-size="106" font-weight="700" letter-spacing="-5" fill="#f4f4fa">Stand<tspan fill="#a5a6fc">UP</tspan></text></svg>';
fs.writeFileSync(path.join(root, "assets/standup.svg"), app + "\n");
(async () => {
  const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || (fs.existsSync(chrome) ? chrome : chromium.executablePath()) });
  try {
    const page = await browser.newPage();
    async function raster(size, output) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent('<html><style>html,body{margin:0;width:100%;height:100%;background:transparent}svg{display:block;width:100%;height:100%}</style>' + app + '</html>');
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.screenshot({ path: output, omitBackground: true });
    }
    for (const logical of [16, 32, 128, 256, 512]) {
      for (const multiple of [1, 2]) await raster(logical * multiple, path.join(iconset, 'icon_' + logical + 'x' + logical + (multiple === 2 ? '@2x' : '') + '.png'));
    }
    await raster(256, path.join(ui, "app-icon.png"));
    console.log("Generated StandUP wordmark iconset.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
