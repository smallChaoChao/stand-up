import type { ElectrobunConfig } from "electrobun";

export default {
  app: { name: "StandUp", identifier: "com.standup.desktop", version: "0.4.1" },
  build: {
    mainProcess: "bun",
    bun: { entrypoint: "src/bun/index.ts" },
    views: {
      mainview: { entrypoint: "src/mainview/index.ts" },
      reminderview: { entrypoint: "src/reminderview/index.ts" },
    },
    copy: {
      "assets/ui/sounds": "views/assets/sounds",
      "assets/background-previews": "views/mainview/backgrounds",
      "assets/bg/1.png": "views/reminderview/backgrounds/1.png",
      "assets/bg/2.png": "views/reminderview/backgrounds/2.png",
      "assets/bg/3.png": "views/reminderview/backgrounds/3.png",
      "assets/bg/4.png": "views/reminderview/backgrounds/4.png",
      "assets/bg/5.png": "views/reminderview/backgrounds/5.png",
      "assets/bg/6.png": "views/reminderview/backgrounds/6.png",
      "assets/bg/7.png": "views/reminderview/backgrounds/7.png",
      "assets/bg/8.png": "views/reminderview/backgrounds/8.png",
      "assets/bg/9.png": "views/reminderview/backgrounds/9.png",
      "assets/bg/10.png": "views/reminderview/backgrounds/10.png",
      "assets/bg/11.png": "views/reminderview/backgrounds/11.png",
      "assets/bg/12.png": "views/reminderview/backgrounds/12.png",
      "src/mainview/index.html": "views/mainview/index.html",
      "src/mainview/index.css": "views/mainview/index.css",
      "src/reminderview/index.html": "views/reminderview/index.html",
      "src/reminderview/index.css": "views/reminderview/index.css",
    },
    mac: { bundleCEF: false, icons: "assets/icon.iconset" },
    linux: { bundleCEF: false },
    win: { bundleCEF: false },
  },
  runtime: { exitOnLastWindowClosed: false, rpcTransport: "native" },
} satisfies ElectrobunConfig;
