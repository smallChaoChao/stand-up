[English](./README.md) | [简体中文](./README.zh-CN.md)

[![macOS](https://img.shields.io/badge/macOS-14%2B-111111?logo=apple&logoColor=white)](https://docs.electrobun.dev/electrobun/guides/compatability/)
[![Windows](https://img.shields.io/badge/Windows-10%2B-0078D4?logo=windows&logoColor=white)](https://docs.electrobun.dev/electrobun/guides/compatability/)
[![Electrobun](https://img.shields.io/badge/Electrobun-2.0.8-3178C6)](./hutch.config.ts)
[![Hutch](https://img.shields.io/badge/Hutch-0.31.0-000000)](./hutch.config.ts)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](./tsconfig.json)

# StandUp

![StandUp product guide](./docs/standup-guide.png)

**StandUp** is a local-first macOS and Windows reminder app that gets you to stand up, move around, drink water and rest your eyes. On macOS it lives in the menu bar as a native **ST** item, on Windows in the system tray. It runs quietly in the background, and when a reminder is due it takes over every display with a calm, full-screen image — no buttons, no countdown, no noisy popups.

> [!NOTE]
> Release builds are not Apple Developer ID-signed/notarized and are not Windows Authenticode-signed, so the first launch needs one manual confirmation. See [Download](#download).

## Contents

- [Features](#features)
- [Reminder gallery](#reminder-gallery)
- [Tech stack](#tech-stack)
- [Project layout](#project-layout)
- [Download](#download)
- [Prerequisites](#prerequisites)
- [Install dependencies](#install-dependencies)
- [Run in development](#run-in-development)
- [Build a release package](#build-a-release-package)
- [Add your own reminder images](#add-your-own-reminder-images)
- [Where settings are stored](#where-settings-are-stored)
- [FAQ & limitations](#faq--limitations)

## Features

- **Independent reminders** — stand-up and water reminders are enabled out of the box (45 and 60 minutes). Add, edit or remove custom reminders, each with its own interval, duration, sound and image.
- **Calm full-screen breaks** — when a reminder fires, every connected display shows only the chosen artwork. Press **Space** or click the mouse (left, right or middle button) to dismiss; every other key is ignored. The window also closes automatically after the configured duration.
- **Twenty poetic backgrounds** — a curated set of STAND UP images with short poetic lines, defaulting to #9 *Amber*. Browse, select and quick-look them in the settings gallery.
- **Quick-look previews** — double-click a picture (or focus it and press Space, or use the expand button) to open a large preview. Arrow keys switch pictures; Space, Esc, the close button or an outside click closes it and returns focus.
- **Optional sound** — four built-in tones (bell, water drop, dawn, wood) with preview and per-reminder mute.
- **Background resident** — closing the settings window keeps reminders running. Pause or resume from the menu bar or tray, click "Remind me now" on any reminder row, or **reset** its countdown to the saved interval without touching any other reminder.
- **Multi-display & sleep aware** — full-screen windows appear on all displays and Spaces; simultaneous reminders queue up, and after sleep/wake the cycle restarts instead of replaying missed alerts.
- **Local and private** — all settings and history stay in a local JSON file. There is no account, no network call and no telemetry.

## Reminder gallery

A look at the bundled artwork. All twenty images live in [`assets/bg/`](./assets/bg) and are packaged into the app automatically.

<p align="center">
  <img width="380" src="./assets/bg/1.png" alt="STAND UP — Light and footsteps">
  <img width="380" src="./assets/bg/6.png" alt="STAND UP — A fall of rain">
  <img width="380" src="./assets/bg/9.png" alt="STAND UP — Amber (default)">
  <img width="380" src="./assets/bg/11.png" alt="STAND UP — The sky beyond the screen">
  <img width="380" src="./assets/bg/13.png" alt="STAND UP — A glowing square">
  <img width="380" src="./assets/bg/17.png" alt="STAND UP — Breathe">
</p>

## Tech stack

- **Language** — TypeScript, compiled and run with the Bun toolchain.
- **Desktop shell** — [Electrobun](https://github.com/blackboardsh/electrobun) 2.0.8, a lightweight native-app framework that uses WKWebView on macOS and WebView2 on Windows.
- **Toolchain manager** — [Hutch](https://docs.electrobun.dev/electrobun/guides/hutch/) 0.31.0, which resolves dependencies, projects the pinned SDK and drives builds.
- **UI** — native WKWebView on macOS and WebView2 on Windows, rendering plain HTML/CSS/TypeScript (no heavy front-end framework).
- **Process model** — a Bun main process owns the menu bar, scheduling, persistence, sounds and multi-display reminder windows; two WebViews render the settings page and the reminder screen.

## Project layout

```text
assets/bg/              # Reminder artwork — drop new images here to extend the gallery
assets/backgrounds.json # Optional labels, poetic lines and letterbox colors
assets/icon.iconset/    # App icon source (all required PNG sizes)
assets/ui/              # Wordmark icon, tray icon and built-in WAV sounds
docs/                   # Product guide image
scripts/                # Asset scanning, icon generation and macOS bundle hook
src/bun/                # Main process: menu bar, scheduler, storage, sounds, reminders
src/mainview/           # Settings window and the scrollable artwork gallery
src/reminderview/       # Full-screen multi-display reminder view
src/shared/             # Generated artwork catalog, data models and RPC contracts
electrobun.config.ts    # Electrobun build config and the icon postWrap hook
hutch.config.ts         # Pinned Hutch / Electrobun versions and run/build scripts
```

## Download

Each [release](https://github.com/smallChaoChao/stand-up/releases) contains installers built natively on macOS and Windows by GitHub Actions. Pick the file for your machine:

| Platform | Asset | How to install |
| --- | --- | --- |
| macOS 14+, Apple Silicon | `macos-arm64-StandUp.dmg` | Open the DMG, drag **StandUp** into **Applications**, then launch it. |
| macOS 14+, Intel | `macos-x64-StandUp.dmg` | Same as above. Check **Apple menu → About This Mac** if you are unsure which chip you have. |
| Windows 10/11 x64 | `win-x64-StandUp-Setup.zip` | Extract the **entire** zip, then run `Setup.exe` from inside the extracted folder. The installer reads the files next to it, so never move `Setup.exe` out on its own. |

`SHA256SUMS.txt` is published with every release. Windows requires the Microsoft Edge WebView2 Runtime. If it is missing, install the **Evergreen Standalone Installer (x64)** from [Microsoft's WebView2 download page](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) before launching StandUp.

If your machine does not match one of these assets, [build from source](#prerequisites) — it works on macOS and Windows and produces the same installers locally.

### First launch of an unsigned build

- **macOS** — right-click `StandUp.app` → **Open** → **Open**, or go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.
- **Windows** — if SmartScreen appears, click **More info** → **Run anyway**.

## Prerequisites

StandUp targets **macOS 14 or later** (Apple Silicon and Intel) and **Windows 10/11 x64**. Electrobun compiles the native main process for the host system, so build on the platform you are targeting — there is no cross-compilation.

### macOS

#### 1. Xcode Command Line Tools

```bash
xcode-select --install
```

Click **Install** in the dialog and accept the license. Verify with:

```bash
pkgutil --pkg-info=com.apple.pkg.CLTools_Executables
```

#### 2. Hutch (the Electrobun toolchain)

Hutch is the build, run and packaging tool for Electrobun. If you don't have it, install it with the official script:

```bash
curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh
```

Reopen your terminal (or run `export PATH="$HOME/.hutch/bin:$PATH"` in the current one) and verify:

```bash
hutch --version   # should print 0.31.0 or newer
```

Hutch downloads and manages the Bun runtime and the pinned Electrobun SDK itself, so you do **not** need to install Bun separately to run or build this project.

#### 3. The source code

```bash
git clone https://github.com/smallChaoChao/stand-up.git
cd stand-up
```

> Optional — if you prefer the `bun run ...` shortcuts in `package.json`, install Bun directly with `curl -fsSL https://bun.com/install | bash`. The Hutch commands below work without it.

### Windows

1. Install [Visual Studio Build Tools](https://visualstudio.microsoft.com/downloads/) with the **Desktop development with C++** workload, which provides `link.exe` and the Windows SDK.
2. Install Hutch in PowerShell:

```powershell
& ([scriptblock]::Create((irm https://hutch.blackboard.sh/hutch/install.ps1)))
```

Reopen PowerShell, or add `$HOME\.hutch\bin` to `PATH`, then verify with `hutch --version`. Install [Git for Windows](https://git-scm.com/downloads/win) if `git` is unavailable, then clone the repository exactly as on macOS. Install Bun only if you want the `bun run ...` shortcuts.

## Install dependencies

From the repository root, resolve the JavaScript dependencies into `hutch.lock`:

```bash
hutch install
```

Then project the pinned Electrobun 2.0.8 SDK into `.hutch/`. This is required once before the first run or build; the folder is generated and git-ignored:

```bash
hutch electrobun prepare
```

## Run in development

Start the app in watch mode — edits reload automatically:

```bash
hutch run dev
```

This runs the project's `dev` script (`hutch electrobun dev --watch`). On macOS, the **ST** item appears in the menu bar; on Windows, StandUp appears in the system tray. Choose **设置 (Settings)** to open the settings window.

## Build a release package

Build a stable, distributable app for **the operating system you are running on**:

```bash
hutch run build
```

This is equivalent to `hutch electrobun build --env=stable`. When it finishes you will find, under the repository:

- the application bundle in `build/` (for example `build/stable-macos-arm64/StandUp.app`, or the Windows equivalent);
- the installer in `artifacts/`: `macos-arm64-StandUp.dmg` or `macos-x64-StandUp.dmg` on macOS, `win-x64-StandUp-Setup.zip` on Windows;
- an update archive (`*.tar.zst`) and its `update.json` manifest beside it.

To build all three assets at once, push a tag such as `v0.6.0` or run the **release** workflow manually from the Actions tab. Three native runners build in parallel, and the `publish` job creates the GitHub Release only after every installer exists.

The macOS icon comes from `assets/icon.iconset`: before signing and packaging, the `postWrap` hook writes it to `Contents/Resources/StandUp.icns` and verifies `CFBundleIconFile` in `Info.plist`. Windows uses `assets/ui/app-icon.png`, validated by `scripts/verify-release.cjs`. A missing or malformed icon fails the build instead of producing an iconless app.

### Opening an unsigned app

Release builds are neither signed nor notarized. On macOS, right-click `StandUp.app` → **Open** → **Open**, or use **System Settings → Privacy & Security → Open Anyway**. On Windows, click **More info → Run anyway** if SmartScreen appears. The OS remembers the exception afterwards.

## Add your own reminder images

The gallery is discovered at build time — there is no list to edit by hand. Drop an image into `assets/bg/` and rebuild:

```bash
cp /path/to/new-picture.webp "assets/bg/21 - new-scene.webp"
hutch run build
```

- Supported formats: PNG, JPG, JPEG, WebP and AVIF (case-insensitive). SVG, GIF, subfolders and remote URLs are not supported.
- No resizing or renaming convention is required. Numeric names use natural ordering; other names sort alphabetically. Images are letterboxed with `object-fit: contain`, so unusual aspect ratios keep their text intact.
- The filename without its extension is the stable id. Two files with the same stem but different extensions (for example `21.png` and `21.jpg`) cannot coexist.
- Optional display metadata — `label`, `poem` and the `base` letterbox color — goes in [`assets/backgrounds.json`](./assets/backgrounds.json). New images work without it.
- The generated catalog `src/shared/background-catalog.generated.json` is produced automatically; don't edit it by hand. Refresh it on its own with `bun run generate:backgrounds` (requires Bun).

## Where settings are stored

All preferences and daily history live in a single local file, created on first save:

```text
macOS:   ~/Library/Application Support/StandUp/state.json
Windows: %LOCALAPPDATA%\StandUp\state.json
```

Deleting it resets the app to defaults. Back it up if you want to move your configuration between machines.

## FAQ & limitations

- **macOS and Windows.** Linux is not shipped; the `linux` build field exists so the shared source can be built there for development.
- **No code signing.** Installers are unsigned, so the first launch needs the manual confirmation above. Apple notarization and Windows Authenticode need certificates that are not configured here.
- **No auto-update or telemetry.** The app is fully offline; updating means downloading a newer release or rebuilding.
- **Reminders need the app running.** Closing the settings window is fine — the menu bar or tray process keeps scheduling. Quitting StandUp stops reminders until the next launch.
- **Full-screen dismissal is deliberate.** Only Space or a mouse click exits a reminder, so an accidental key press can't cut a break short. The configured duration still closes it automatically.
