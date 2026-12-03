# StandUp

基于 [Electrobun](https://github.com/blackboardsh/electrobun) 2.0.8 的 macOS 本地健康提醒应用：定时提醒起立走动和喝水，到点后在所有显示器上置顶展示全屏 **STAND UP**，3 秒后自动关闭，也可以主动关闭。

## 功能

- **双周期调度**：起身间隔 5–120 分钟（默认 45），喝水间隔 15–180 分钟（默认 60），两个周期独立计时，同时到期合并为一次提醒。
- **全屏抢屏**：每个显示器创建一个无边框、置顶、跨工作区窗口，不触发 macOS 原生全屏 Space 动画；3 秒自动关闭，支持按钮或 `Esc` 主动关闭。
- **音效开关**：开启时通过原生 `afplay` 播放系统音效，绕开 WKWebView 自动播放限制；关闭后只保留视觉提醒。
- **常驻菜单栏**：关闭控制台后 Bun 主进程和定时器继续运行，菜单栏 `SU` 托盘可重新打开窗口、暂停或测试提醒。
- **本地持久化**：设置和今日统计保存在 `~/Library/Application Support/StandUp/state.json`，临时文件 + 原子 rename 写入，文件权限 `0600`。
- **睡眠保护**：检测到超过 10 秒的 tick 间隔（合盖睡眠、时钟回退）后重置周期，不补发积压提醒。

## 环境要求

- macOS（主目标平台；Linux 下可构建并跑 WebView 层自动化测试）
- [Bun](https://bun.sh) 1.3.3+（本次验证版本为 1.3.3）
- Hutch 0.31.x（Electrobun 的工作区编排工具，安装方式见 [Electrobun 文档](https://framework.blackboard.sh/electrobun/)）

## 快速开始

```bash
# 1. 安装 package.json 依赖（使用 hutch.lock）
hutch install

# 2. 同步 Electrobun 2.0.8 devkit 到 .hutch/（已被 git 忽略）
hutch electrobun sync

# 3. 开发模式（带 watch）
bun run dev

# 4. 生产构建，产物在 build/ 下
bun run build
```

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `bun run dev` | Hutch 开发模式，文件变更自动重建 |
| `bun run start` | 不带 watch 的开发运行 |
| `bun run build` | 生产构建（`hutch electrobun build --env=stable`） |
| `bun run typecheck` | TypeScript 严格检查 |
| `bun test` | Bun 单元测试（调度器、存储、校验） |
| `bun run check` | 类型检查 + 单元测试 |
| `bun run test:e2e` | 构建产物的 Playwright UI 集成测试（需先执行 dev 构建） |

完整的沙箱回归流程：

```bash
bun run check
hutch electrobun build --env=dev
# 首次运行 UI 测试时安装浏览器
bunx playwright install chromium
bun run test:e2e
```

`test:e2e` 会自动发现 `build/` 下的应用包（兼容 Linux 平铺目录与 macOS `Contents/Resources` 结构），用 Mock 的 Electrobun 桥接层驱动构建后的真实 HTML/JS，覆盖控制台、设置、RPC、提醒握手、主动关闭等 11 条路径。静态文件服务由 Node 内置模块提供，无需 Python；Playwright 已固定为开发依赖，浏览器可用 `bunx playwright install chromium` 安装，也可通过 `PLAYWRIGHT_CHROMIUM` 指定路径、`E2E_PORT` 指定端口。此测试不替代 macOS 原生窗口与音频验证。

## 工程结构

```
src/
├── bun/                  # Bun 主进程
│   ├── index.ts          # 窗口、托盘、菜单组装与每秒 tick
│   ├── scheduler.ts      # 墙钟调度器：暂停、睡眠保护、周期重启
│   ├── store.ts          # state.json 原子读写、损坏回退、跨天重置
│   └── reminder.ts       # 多显示器提醒窗口生命周期与原生音效
├── mainview/             # 控制台 + 设置页 WebView
│   ├── index.html
│   ├── index.css
│   └── index.ts          # Electroview RPC 客户端与页面状态
├── reminderview/         # 独立全屏提醒 WebView
│   ├── index.html
│   ├── index.css
│   └── index.ts
└── shared/
    ├── model.ts          # 类型、默认值、范围校验
    └── rpc.ts            # 主进程 / WebView 类型化 RPC schema
tests/
├── core.test.ts          # 调度器与存储单元测试
└── e2e/verify-ui.cjs     # 构建产物 UI 集成测试
electrobun.config.ts      # Electrobun 构建与 runtime 配置
hutch.config.ts           # Hutch 脚本与 Electrobun 版本锁定
```

## 关键设计

- **调度权在主进程**：WebView 只负责展示，刷新或关闭窗口不影响计时；`runtime.exitOnLastWindowClosed = false` 保证关窗后常驻。
- **类型化 RPC**：`BrowserView.defineRPC` 与 `Electroview.defineRPC` 共享 `src/shared/rpc.ts` 的 schema，请求和消息在编译期校验。
- **提醒窗口 fail-closed**：WebView 5 秒内未完成 ready 握手则自动关闭并报错，不会留下阻塞的空白置顶窗。
- **配置损坏不覆盖**：`state.json` 解析失败时回退默认设置并展示错误条，在用户主动保存成功前不重写原文件。

## macOS 真机验证清单

沙箱内已通过类型检查、10 个单元测试和 11 条 UI 集成路径；以下行为依赖系统能力，需在 macOS 真机确认：

- [ ] 首次启动默认进入控制台，关闭窗口后托盘常驻且计时继续
- [ ] 设置保存后重启应用，间隔与音效开关正确恢复
- [ ] 暂停 / 恢复后剩余时间不丢失
- [ ] 起身、喝水、同时到期三种提醒内容正确，测试提醒不计入今日统计
- [ ] 全屏层 3 秒自动关闭，按钮和 `Esc` 可主动关闭
- [ ] 音效开启时播放 Glass 提示音，关闭后静音且视觉提醒不受影响
- [ ] 多显示器、多 Space、Stage Manager 下置顶抢屏符合预期
- [ ] 合盖睡眠唤醒后不补发积压提醒
- [ ] 生产 `.app` 启动正常（DMG 打包、签名与公证待接入）

## 已知限制

- 托盘当前使用文字标题 `SU`，后续可替换为 template icon。
- 暂未接入应用签名、公证和 DMG 分发流程。
- 提醒音效固定使用系统自带的 `/System/Library/Sounds/Glass.aiff`，暂不支持自定义音频。
