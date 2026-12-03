import type { ElectrobunConfig } from "electrobun";

export default {
  app: { name: "StandUp", identifier: "com.standup.desktop", version: "0.1.0" },
  build: {
    mainProcess: "bun",
    bun: { entrypoint: "src/bun/index.ts" },
    views: {
      mainview: { entrypoint: "src/mainview/index.ts" },
      reminderview: { entrypoint: "src/reminderview/index.ts" },
    },
    copy: {
      "src/mainview/index.html": "views/mainview/index.html",
      "src/mainview/index.css": "views/mainview/index.css",
      "src/reminderview/index.html": "views/reminderview/index.html",
      "src/reminderview/index.css": "views/reminderview/index.css",
    },
    mac: { bundleCEF: false },
    linux: { bundleCEF: false },
    win: { bundleCEF: false },
  },
  runtime: { exitOnLastWindowClosed: false, rpcTransport: "native" },
} satisfies ElectrobunConfig;
