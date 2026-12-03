# StandUp

基于 Electrobun 2.0.8 的 macOS 健康提醒应用。菜单栏显示文字 **ST**，点击后只有「设置」「暂停 / 继续」「退出」。App 图标使用 **StandUP** 字标。关闭设置窗口后，提醒仍在后台运行。

## 使用

- 默认提供**起立**和**喝水**两个提醒，间隔分别为 45 和 60 分钟，可分别开启或关闭。
- 点击「添加提醒」创建自定义提醒，设置名称和展示内容；自定义提醒可编辑或删除。
- 每条提醒后都有「立即提醒」和「设置」按钮。立即提醒使用该项当前设置，不计入今日记录。
- 每项可独立设置间隔（1–1440 分钟）、持续时间（1–300 秒，默认 **10 秒**）和音效。
- 设置窗口分为「提醒设置」和「提醒图片」两个页签，可通过大缩略图选择 **12 张提醒图片**。每项分别保存自己的选择。
- 内置 4 款原创提示音：**轻铃、水滴、清晨、木音**。每款均可试听，也可选择静音。
- 到点后在每个显示器上**只展示所选图片**，没有文字覆盖、按钮或可见倒计时。按任意键，或在任一提醒窗口内点击鼠标左键、右键、中键，即可关闭所有显示器上的提醒；也会在设定持续时间后自动关闭。
- 图片保持原始比例；加载、解码完成后才展示窗口。加载失败会关闭窗口并报错，避免显示错误图片或空白窗口。
- 同时到期的提醒依次展示，使用各自的图片、音效与持续时间；暂停会关闭正在展示的提醒并清空队列。
- 睡眠唤醒后重启计时周期，不补发积压提醒。

设置和今日记录保存在应用数据目录的 `StandUp/state.json` 中。版本 0.4.0 兼容旧版间隔、静音与自定义提醒；旧默认背景迁移为第一张图片。损坏的配置在用户主动保存前不会被覆盖。

## 开发与构建

需要 macOS、Bun 1.3.3+、Hutch 0.31.0 和 macOS Command Line Tools。

```bash
hutch install
hutch electrobun sync
bun run dev
```

项目锁定 Electrobun 2.0.8。Hutch 会下载该版本配套的运行时与原生组件。使用当前项目内已安装的 Hutch 时，可先设置：

```bash
export HUTCH_HOME="$PWD/.hutch/tools"
export PATH="$HUTCH_HOME/bin:$PATH"
```

```bash
bun run check                       # 类型检查与 25 个核心 / 窗口生命周期测试
hutch electrobun build --env=dev     # 生成开发应用
bun run test:e2e                     # 构建后 UI 的 13 组集成测试，覆盖全部图片
bun run test:native                  # macOS 原生 WKWebView：保存、加载 12 张图片及键盘 / 鼠标退出
bun run build                       # 生产 .app、DMG 和更新归档
```

生产应用在 `build/stable-macos-arm64/StandUp.app`，DMG 默认在 `artifacts/macos-arm64-StandUp.dmg`。安装时打开 DMG，将 StandUp 拖到「应用程序」。当前未配置 Apple Developer ID 签名和公证。

UI 测试使用 Playwright 和模拟的 Electrobun RPC，自动发现开发应用并优先使用本机 Google Chrome。也可使用 `PLAYWRIGHT_CHROMIUM` 指定浏览器，或通过 `bunx playwright install chromium` 安装 Playwright 浏览器。`E2E_APP_ROOT` 可指定解压后的生产应用 `Contents/Resources/app`，用于验证生产资源。截图位于 `tests/e2e/screenshots/`。

App 字标图标使用 Playwright 渲染为 macOS iconset，菜单栏直接使用原生文字。图片来自 `assets/bg/1.png` 至 `12.png`；参考图片不参与打包。音效使用 Python 标准库生成。缩略图使用 macOS `sips` 生成：

```bash
bun run generate:assets
bun run generate:icons
```

## 工程结构

```text
assets/                 # 12 张提醒图片、图库缩略图、StandUP 字标 / iconset 及 WAV 音效
scripts/                # 字标、缩略图与提示音生成脚本，原生验证启动器
src/bun/                # 窗口、菜单栏、调度、持久化、提醒队列与原生音效
src/mainview/           # 提醒列表与每项设置弹窗
src/reminderview/       # 多显示器全屏提醒
src/shared/             # 提醒模型、校验、旧配置迁移与类型化 RPC
tests/                  # 核心 / 窗口生命周期回归、构建后 UI 测试与原生 WKWebView 验证
```

类型检查及自动化测试不能替代多显示器、多个 Space、Stage Manager 和系统睡眠等 macOS 场景的人工验证。

原生验证使用 `.hutch/native-verification/` 内的独立应用副本和设置文件，在隐藏窗口中读取实际 WebView 的图片与键盘、鼠标响应，不修改日常使用的提醒配置。
