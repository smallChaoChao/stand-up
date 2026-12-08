import type { ElectrobunConfig } from "electrobun";
import { prepareBackgrounds } from "./scripts/background-catalog";

const { copy: backgrounds } = prepareBackgrounds();
export default {
  app: { name: "StandUp", identifier: "com.standup.desktop", version: "0.6.0" },
  build: {
    mainProcess: "bun",
    bun: { entrypoint: "src/bun/index.ts" },
    views: {
      mainview: { entrypoint: "src/mainview/index.ts" },
      reminderview: { entrypoint: "src/reminderview/index.ts" },
    },
    copy: {
      "assets/ui/sounds": "views/assets/sounds",
      "assets/ui/app-icon.png": "views/assets/app-icon.png",
      ...backgrounds,
      "src/mainview/index.html": "views/mainview/index.html",
      "src/mainview/index.css": "views/mainview/index.css",
      "src/reminderview/index.html": "views/reminderview/index.html",
      "src/reminderview/index.css": "views/reminderview/index.css",
    },
    mac: { bundleCEF: false, icons: "assets/icon.iconset" },
    linux: { bundleCEF: false },
    win: { bundleCEF: false, icon: "assets/ui/app-icon.png" },
  },
  runtime: { exitOnLastWindowClosed: false, rpcTransport: "native" },
  // Bind the existing artwork before signing/packaging; do not rely on an implicit icon name.
  scripts: { postWrap: "scripts/standup-icon-bundle.cjs" },
} satisfies ElectrobunConfig;
