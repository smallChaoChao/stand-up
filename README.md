# StandUp

基于 Electrobun 2.0.8 的 macOS 健康提醒应用。菜单栏显示原生文字 **ST**，菜单保持「设置」「暂停 / 继续」「退出」。现有 StandUP App 字标保留。关闭设置窗口后，提醒仍在后台运行。

产品介绍一图流：[核心功能与三步使用说明](docs/standup-guide.png)。

## 使用

- 默认提供起立和喝水两个提醒，间隔分别为 45 和 60 分钟，可分别开启或关闭。
- 可添加、编辑和删除自定义提醒；每项独立保存间隔（1–1440 分钟）、持续时间（1–300 秒，默认 10 秒）、音效和图片。
- 设置分为「节奏与音效」「提醒画面」，新图库收录 20 张 STAND UP 诗句背景，默认使用第 9 张「琥珀」。旧 12 张背景与其缩略图已移除。
- 图片画廊自动换列，内容独立纵向滚动，保存和取消始终留在底部；图片保持比例，按需加载原图，无需生成或维护缩略图。
- 单击选择图片；双击、聚焦图片后按空格，或点击图片上的放大按钮进入大图预览。预览中用左右方向键或箭头切换，空格 / Esc / 关闭按钮 / 点击外侧关闭并恢复焦点；「设为提醒画面」更新当前设置草稿，点击保存后生效。界面不再展示图库数量与添加图片的说明。主页页脚提示「全屏提醒时，键盘空格或鼠标点击可立即退出提醒」。
- 设置界面使用暖白、炭黑、琥珀与细线分隔；起立、喝水、自定义提醒采用统一线性图标。
- 设置窗口恢复 macOS 原生标题栏，拖动顶端「StandUp」标题栏移动窗口；打开设置弹窗后仍可拖动。此行为需要在真实 macOS 上验收。
- 每行「立即提醒」使用已保存设置，不计入今日记录。
- 内置轻铃、水滴、清晨、木音，支持试听和静音。
- 到点后所有显示器只展示所选图片，不叠加文字、按钮或倒计时。按键盘空格或点击任一提醒窗口内鼠标左键、右键、中键，关闭所有提醒窗口；其他按键（包括 Esc、Enter 和字母键）不会退出。设定持续时间后仍自动关闭。
- 图片解码后才展示窗口，加载失败关闭并报错。同时到期的提醒排队，暂停关闭当前提醒并清空队列。睡眠唤醒后重启周期，不补发积压提醒。

## 添加图片

将图片直接放入 `assets/bg/`，再执行原来的构建命令：

```bash
# 文件名可以是中文、带空格或非连续数字
cp /path/to/new-image.webp "assets/bg/21 - 新画面.webp"
bun run build
```

支持 PNG、JPG、JPEG、WebP、AVIF，扩展名不区分大小写；实际解码支持取决于目标 macOS WebView。无需统一尺寸、手工剪裁、改编号列表或更改布局。画廊和全屏提醒均使用 `object-fit: contain`，异形比例显示留边，不裁掉文字。

- 构建读取 `electrobun.config.ts` 时自动扫描目录，生成共享目录与资源复制映射；原图只打包一次。
- 数字名称按自然数字顺序排列，非数字名称按名称排序。文件名去扩展名是稳定 ID，不能有同名主干的不同格式，例如 `21.png` 与 `21.jpg` 不可同时存在。
- `assets/backgrounds.json` 是可选展示元信息：`label`、`poem`、`base`（留边底色）。新图不必填，默认显示文件名、留边使用炭黑。
- 不支持 SVG、GIF、子目录或联网图片；构建只收录当前目录中的上述静态图片格式。
- 删除图片后重新构建，下一次读取设置时仅将失效选择回退为第 9 张，其余提醒配置保留；如果第 9 张也被删除，则采用目录第一张。
- `src/shared/background-catalog.generated.json` 由构建自动生成，不要手改。可运行 `bun run generate:backgrounds` 单独刷新。

## 升级与配置

设置和今日记录保存在应用数据目录的 `StandUp/state.json`。

0.5.0 将磁盘配置升级为 version 3。version 1 的间隔和静音偏好保留；version 2 的旧图片选择统一迁移为第 9 张，以免相同数字 ID 错指新图。间隔、持续时间、音效、开关、自定义名称与内容、今日记录保留。迁移读取本身不写盘，后续保存或正常统计持久化时写入新版配置。损坏文件在用户主动保存前不覆盖。

## 开发与验证

macOS 打包需要 macOS、Bun 1.3.3+、Hutch 0.31.0 和 macOS Command Line Tools。

```bash
hutch install
hutch electrobun sync
bun run dev
bun run check                       # 类型检查与核心 / 窗口 / 目录 / 迁移测试
hutch electrobun build --env=dev
bun run test:e2e                     # 构建产物的 UI 测试，自动遍历图库
bun run test:native                  # 只能在 macOS 运行实际 WKWebView 验证
bun run build                       # 生产 .app、DMG 和更新归档
```

项目锁定 Electrobun 2.0.8。生产 App 在 `build/stable-macos-arm64/StandUp.app`，DMG 在 `artifacts/macos-arm64-StandUp.dmg`。未配置 Apple Developer ID 签名和公证。Linux 环境可验证编译、资源打包与模拟桥接 UI，不能替代 macOS 安装、窗口拖动和 WKWebView 实测。

macOS `postWrap` 钩子将现有 iconset 的 PNG 原样封装为 `Contents/Resources/StandUp.icns`，显式写入并校验 `Info.plist` 的 `CFBundleIconFile`，在签名和生成安装包前执行。原字标与配色不重绘；图标文件缺失、尺寸不合法或绑定失败会中止构建。`tests/icon.test.ts` 验证封装字节、尺寸和绑定逻辑，真实 Finder / Dock 显示仍需在 macOS 重新构建安装后确认。

UI 测试使用 Playwright 和模拟 Electrobun RPC，自动发现开发产物并优先使用本机 Google Chrome。`PLAYWRIGHT_CHROMIUM` 可指定浏览器；`E2E_APP_ROOT` 可指定解压后的生产应用 `Contents/Resources/app`。截图保存在 `tests/e2e/screenshots/`。

```bash
bun run generate:assets             # 音效、现有 App 字标图标与图片目录
bun run generate:icons              # 重新生成现有 App 字标 iconset
```

## macOS 验收

1. 启动新开发 App，拖动原生标题栏，确认窗口移动；打开任一提醒设置弹窗再次拖动，确认仍可移动，输入框与按钮正常响应。
2. 打开「提醒画面」，向下滚动到第 20 张并选择；双击和空格放大预览，用左右方向键切换，空格 / Esc 关闭；确认「设为提醒画面」仅更新草稿，保存后重新打开选择保留，取消不写入。
3. 添加不同尺寸的新 PNG/JPEG/WebP 图片到 `assets/bg`，重新构建安装，确认图片自动出现、全屏显示不变形或裁字。
4. 验证多显示器、多个 Space、Stage Manager、睡眠唤醒与键盘 / 左右中键退出。`test:native` 验证实际 WKWebView 图片解码和 DOM 退出事件，但不模拟物理标题栏拖动或系统全屏管理。

原生自动验证在 `.hutch/native-verification/` 创建独立应用副本与设置，不修改日常配置。

## 工程结构

```text
assets/bg/              # 提醒原图，添加图片即可扩展
assets/backgrounds.json # 可选标题、诗句和留边底色
assets/ui/              # 保留的 App 字标及 WAV 音效
scripts/                # 自动目录扫描、图标 / 音效生成与原生验证
src/bun/                # 窗口、菜单栏、调度、持久化、提醒队列与音效
src/mainview/           # 新设置界面与滚动图库
src/reminderview/       # 多显示器图片提醒
src/shared/             # 自动图片目录、模型、迁移与 RPC
tests/                 # 核心、窗口、目录、UI 与 macOS 原生测试
```
