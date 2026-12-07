[English](./README.md) | [简体中文](./README.zh-CN.md)

[![macOS](https://img.shields.io/badge/macOS-14%2B-111111?logo=apple&logoColor=white)](https://docs.electrobun.dev/electrobun/guides/compatability/)
[![Electrobun](https://img.shields.io/badge/Electrobun-2.0.8-3178C6)](./hutch.config.ts)
[![Hutch](https://img.shields.io/badge/Hutch-0.31.0-000000)](./hutch.config.ts)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](./tsconfig.json)

# StandUp

![StandUp 功能一图流](./docs/standup-guide.png)

**StandUp** 是一款本地优先的 macOS 提醒应用，提醒你起身走动、喝水、看看远方。它常驻菜单栏，以原生文字 **ST** 出现，平时安静地在后台运行；到点后用一张干净的全屏图片接管所有显示器——没有按钮、没有倒计时、没有弹窗打扰。

> [!NOTE]
> 项目暂未配置 Apple Developer ID 签名与公证。自行构建的 App 首次打开可能被 Gatekeeper 拦截，处理方式见[打开未签名应用](#打开未签名应用)。

## 目录

- [功能特性](#功能特性)
- [提醒画面](#提醒画面)
- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [下载](#下载)
- [环境准备](#环境准备)
- [安装依赖](#安装依赖)
- [开发运行](#开发运行)
- [打包发布](#打包发布)
- [添加自己的提醒图片](#添加自己的提醒图片)
- [配置存放位置](#配置存放位置)
- [常见问题与限制](#常见问题与限制)

## 功能特性

- **提醒彼此独立**：内置起立与喝水两个提醒，默认间隔 45 和 60 分钟。可新增、编辑、删除自定义提醒，每项单独保存间隔、持续时长、音效和图片。
- **安静的全屏休息**：到点后所有显示器只显示所选画面。按**键盘空格**或**鼠标左键 / 右键 / 中键**即可退出，其余按键不会误触关闭；到设定时长也会自动关闭。
- **20 张诗句画面**：一组带有短句的 STAND UP 背景图，默认第 9 张「琥珀」。可在设置页浏览、选择并放大预览。
- **快速预览**：双击图片，或聚焦后按空格，或点击放大按钮，打开大图预览；左右方向键切换，空格 / Esc / 关闭按钮 / 点击外侧退出并恢复焦点。
- **可选音效**：内置轻铃、水滴、清晨、木音四种音效，可试听、可静音。
- **后台常驻**：关闭设置窗口后提醒照常运行；菜单栏可暂停 / 继续，设置页每行还有「立即提醒」按钮。
- **多显示器与睡眠感知**：全屏窗口覆盖所有显示器与 Space；多个提醒同时到期会排队；睡眠唤醒后重新计时，不补发积压提醒。
- **本地私密**：所有配置与今日记录只存在本机 JSON 文件，无账号、无联网、无遥测。

## 提醒画面

以下为内置画面节选。全部 20 张位于 [`assets/bg/`](./assets/bg)，构建时自动打包进应用。

<p align="center">
  <img width="380" src="./assets/bg/1.png" alt="STAND UP — 光与脚步">
  <img width="380" src="./assets/bg/6.png" alt="STAND UP — 一场雨">
  <img width="380" src="./assets/bg/9.png" alt="STAND UP — 琥珀（默认）">
  <img width="380" src="./assets/bg/11.png" alt="STAND UP — 屏幕之外">
  <img width="380" src="./assets/bg/13.png" alt="STAND UP — 方寸">
  <img width="380" src="./assets/bg/17.png" alt="STAND UP — 呼吸">
</p>

## 技术栈

- **语言**：TypeScript，使用 Bun 工具链编译与运行。
- **桌面壳**：[Electrobun](https://github.com/blackboardsh/electrobun) 2.0.8，在 macOS 上使用系统 WKWebView 的轻量原生应用框架。
- **工具链管理**：[Hutch](https://docs.electrobun.dev/electrobun/guides/hutch/) 0.31.0，负责依赖解析、SDK 投影与构建。
- **界面**：WKWebView 渲染原生 HTML / CSS / TypeScript，不引入重型前端框架。
- **进程模型**：Bun 主进程管理菜单栏、调度、持久化、音效与多屏提醒窗口；两个 WebView 分别渲染设置页与提醒页。

## 项目结构

```text
assets/bg/              # 提醒原图，放入新图片即可扩展图库
assets/backgrounds.json # 可选的标题、诗句与留边底色
assets/icon.iconset/    # App 图标源文件（含全部尺寸）
assets/ui/              # 字标图标、菜单栏图标与内置 WAV 音效
docs/                   # 产品一图流
scripts/                # 素材扫描、图标生成与 macOS 打包钩子
src/bun/                # 主进程：菜单栏、调度、存储、音效、提醒窗口
src/mainview/           # 设置窗口与可滚动图库
src/reminderview/       # 多显示器全屏提醒页
src/shared/             # 自动生成的图库目录、数据模型与 RPC 契约
electrobun.config.ts    # Electrobun 构建配置与图标 postWrap 钩子
hutch.config.ts         # 锁定 Hutch / Electrobun 版本与运行、打包脚本
```

## 下载

目前 [Releases](https://github.com/smallChaoChao/stand-up/releases) 还没有发布预编译 DMG。在上传发布包之前，推荐的方式是在 Mac 上[从源码构建](#环境准备)，工具链全部免费，本地即可产出可用的 `.app` 与 DMG。

## 环境准备

StandUp 支持 **macOS 14 及以上**（Apple Silicon 与 Intel 均可）。一台干净的 Mac 只需要装好三样东西。

### 1. Xcode Command Line Tools

```bash
xcode-select --install
```

在弹窗中点击 **Install** 并同意协议。检查是否安装成功：

```bash
pkgutil --pkg-info=com.apple.pkg.CLTools_Executables
```

### 2. Hutch（Electrobun 工具链）

Hutch 是 Electrobun 的构建、运行与打包工具。没有安装时，用官方脚本安装：

```bash
curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh
```

重新打开终端（或在当前终端执行 `export PATH="$HOME/.hutch/bin:$PATH"`），然后确认：

```bash
hutch --version   # 应输出 0.31.0 或更高
```

Hutch 会自行下载并管理 Bun 运行时和锁定的 Electrobun SDK，因此运行和打包本项目**不需要**单独安装 Bun。

### 3. 获取源码

```bash
git clone https://github.com/smallChaoChao/stand-up.git
cd stand-up
```

> 可选：如果你想直接用 `package.json` 里的 `bun run ...` 快捷命令，可用 `curl -fsSL https://bun.com/install | bash` 安装 Bun。下面的 Hutch 命令无需 Bun 也能工作。

## 安装依赖

在仓库根目录解析 JavaScript 依赖并写入 `hutch.lock`：

```bash
hutch install
```

然后把锁定的 Electrobun 2.0.8 SDK 投影到 `.hutch/`。首次运行或打包前需要执行一次；该目录为生成产物，已被 git 忽略：

```bash
hutch electrobun prepare
```

## 开发运行

以监听模式启动应用，改动会自动重载：

```bash
hutch run dev
```

它执行项目里的 `dev` 脚本（`hutch electrobun dev --watch`）。启动后菜单栏出现 **ST**，选择「设置」即可打开控制台。

## 打包发布

构建可分发的稳定版 macOS 应用：

```bash
hutch run build
```

等价于 `hutch electrobun build --env=stable`。完成后可在仓库中得到：

- 应用包位于 `build/`（例如 `build/stable-macos-arm64/StandUp.app`）；
- 可安装的磁盘映像 `artifacts/macos-arm64-StandUp.dmg`；
- 更新归档（`*.tar.zst`）与 `update.json` 清单，同在 `artifacts/`。

打开 DMG，把 **StandUp** 拖入**应用程序**文件夹即可安装；首次启动按下一节处理 Gatekeeper 提示。

如需面向 Intel Mac，请在该架构上构建，或使用同架构参数（产物名会变为 `macos-x64`）：

```bash
hutch electrobun build --env=stable --arch=x64
```

应用图标来自 `assets/icon.iconset`。在签名与打包之前，`postWrap` 钩子会把它写入 `Contents/Resources/StandUp.icns`，并在 `Info.plist` 中校验 `CFBundleIconFile`。图标文件缺失或不合法会导致构建失败，而不是产出没有图标的安装包。

### 打开未签名应用

由于 App 未签名、未公证，首次启动可能出现「无法验证开发者」提示。可以右键 `StandUp.app` → **打开** → 再点**打开**；或进入**系统设置 → 隐私与安全性**，滚动到底部点**仍要打开**。之后 macOS 会记住这次例外，双击即可正常启动。

## 添加自己的提醒图片

图库在构建时自动扫描目录，没有需要手改的清单。把图片放进 `assets/bg/` 后重新打包即可：

```bash
cp /path/to/new-picture.webp "assets/bg/21 - 新画面.webp"
hutch run build
```

- 支持 PNG、JPG、JPEG、WebP、AVIF（扩展名不区分大小写）。不支持 SVG、GIF、子目录或网络图片。
- 不需要统一尺寸，也不用重命名编号。数字文件名按自然顺序排列，其他名称按字母排序。图片以 `object-fit: contain` 显示，异形比例会留边，不会裁掉文字。
- 文件名去除扩展名后是稳定 id。同名主干、不同扩展名的文件不能共存（例如 `21.png` 与 `21.jpg`）。
- 可选的展示信息——`label`、`poem` 与留边底色 `base`——写在 [`assets/backgrounds.json`](./assets/backgrounds.json) 中；新图不填也能用。
- 生成文件 `src/shared/background-catalog.generated.json` 由构建自动产出，不要手工修改。可单独用 `bun run generate:backgrounds` 刷新（需要 Bun）。

## 配置存放位置

所有偏好与今日记录都保存在一个本地文件中，首次保存时创建：

```text
~/Library/Application Support/StandUp/state.json
```

删除该文件即可恢复默认设置。如需在多台机器间迁移配置，直接备份这个文件即可。

## 常见问题与限制

- **仅支持 macOS**。构建配置里的 Linux / Windows 字段只是占位；原生菜单栏、多屏窗口与 WKWebView 行为均依赖 macOS。
- **未签名、未公证**。要在自己 Mac 之外分发，需要 Apple Developer ID 以及额外的公证步骤，项目当前未配置。
- **无自动更新、无遥测**。应用完全离线；升级需要重新构建或安装更新的 DMG。
- **提醒依赖应用运行**。关闭设置窗口不影响提醒；退出 StandUp 后提醒停止，直到下次启动。
- **退出全屏提醒的方式是刻意的**。只有空格或鼠标点击能退出，避免误按按键中断休息；到设定时长仍会自动关闭。
