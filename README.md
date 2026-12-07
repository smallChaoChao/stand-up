[English](./README.md) | [简体中文](./README.zh-CN.md)

[![macOS](https://img.shields.io/badge/macOS-14%2B-111111?logo=apple&logoColor=white)](https://docs.electrobun.dev/electrobun/guides/compatability/)
[![Electrobun](https://img.shields.io/badge/Electrobun-2.0.8-3178C6)](./hutch.config.ts)
[![Hutch](https://img.shields.io/badge/Hutch-0.31.0-000000)](./hutch.config.ts)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](./tsconfig.json)

# StandUp

![StandUp product guide](./docs/standup-guide.png)

**StandUp** is a local-first macOS reminder app that gets you to stand up, move around, drink water and rest your eyes. It lives in the menu bar as a native **ST** item, runs quietly in the background, and when a reminder is due it takes over every display with a calm, full-screen image — no buttons, no countdown, no noisy popups.

> [!NOTE]
> This project does not ship an Apple Developer ID signature or notarization yet. The first time you open a self-built app, macOS Gatekeeper may block it. See [Opening an unsigned app](#opening-an-unsigned-app).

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
- **Background resident** — closing the settings window keeps reminders running. Pause or resume from the menu bar, and use "Remind me now" on any reminder row in settings.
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
- **Desktop shell** — [Electrobun](https://github.com/blackboardsh/electrobun) 2.0.8, a lightweight native-app framework using the system WKWebView on macOS.
- **Toolchain manager** — [Hutch](https://docs.electrobun.dev/electrobun/guides/hutch/) 0.31.0, which resolves dependencies, projects the pinned SDK and drives builds.
- **UI** — native WKWebView rendering plain HTML/CSS/TypeScript (no heavy front-end framework).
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

No prebuilt DMG has been published to [Releases](https://github.com/smallChaoChao/stand-up/releases) yet. Until a release is uploaded, the supported way to get StandUp is to [build it from source](#prerequisites) on a Mac. The whole toolchain is free and the build produces a ready-to-use `.app` and DMG locally.

## Prerequisites

StandUp targets **macOS 14 or later** (both Apple Silicon and Intel). You only need three things on a clean Mac.

### 1. Xcode Command Line Tools

```bash
xcode-select --install
```

Click **Install** in the dialog and accept the license. Verify with:

```bash
pkgutil --pkg-info=com.apple.pkg.CLTools_Executables
```

### 2. Hutch (the Electrobun toolchain)

Hutch is the build, run and packaging tool for Electrobun. If you don't have it, install it with the official script:

```bash
curl -fsSL https://hutch.blackboard.sh/hutch/install.sh | sh
```

Reopen your terminal (or run `export PATH="$HOME/.hutch/bin:$PATH"` in the current one) and verify:

```bash
hutch --version   # should print 0.31.0 or newer
```

Hutch downloads and manages the Bun runtime and the pinned Electrobun SDK itself, so you do **not** need to install Bun separately to run or build this project.

### 3. The source code

```bash
git clone https://github.com/smallChaoChao/stand-up.git
cd stand-up
```

> Optional — if you prefer the `bun run ...` shortcuts in `package.json`, install Bun directly with `curl -fsSL https://bun.com/install | bash`. The Hutch commands below work without it.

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

This runs the project's `dev` script (`hutch electrobun dev --watch`). The StandUp **ST** item appears in the menu bar; choose **Settings** to open the console.

## Build a release package

Build a stable, distributable macOS app:

```bash
hutch run build
```

This is equivalent to `hutch electrobun build --env=stable`. When it finishes you will find, under the repository:

- the application bundle in `build/` (e.g. `build/stable-macos-arm64/StandUp.app`);
- the installable disk image `artifacts/macos-arm64-StandUp.dmg`;
- an update archive (`*.tar.zst`) and its `update.json` manifest in `artifacts/`.

Open the DMG and drag **StandUp** into **Applications**. The first launch needs the Gatekeeper step described below.

To target Intel Macs instead of Apple Silicon, build on that architecture or pass the same-OS flag (the artifact is then named `macos-x64`):

```bash
hutch electrobun build --env=stable --arch=x64
```

The app icon comes from `assets/icon.iconset`. Before signing and packaging, the `postWrap` hook writes it to `Contents/Resources/StandUp.icns` and verifies `CFBundleIconFile` in `Info.plist`. A missing or malformed icon fails the build instead of producing an iconless app.

### Opening an unsigned app

Because the app is neither signed nor notarized, the first launch may show an "unidentified developer" prompt. Either right-click `StandUp.app` → **Open** → **Open**, or go to **System Settings → Privacy & Security**, scroll to the bottom and click **Open Anyway**. macOS then remembers the exception and double-click works afterwards.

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
~/Library/Application Support/StandUp/state.json
```

Deleting it resets the app to defaults. Back it up if you want to move your configuration between machines.

## FAQ & limitations

- **macOS only.** The Linux and Windows fields in the build config are placeholders; the native menu bar, multi-display windows and WKWebView behavior are macOS-specific.
- **No signing or notarization.** Distribution outside your own Mac requires an Apple Developer ID and a notarization step that is not configured here.
- **No auto-update or telemetry.** The app is fully offline; updating means rebuilding or installing a newer DMG.
- **Reminders need the app running.** Closing the settings window is fine — the menu bar process keeps scheduling. Quitting StandUp stops reminders until the next launch.
- **Full-screen dismissal is deliberate.** Only Space or a mouse click exits a reminder, so an accidental key press can't cut a break short. The configured duration still closes it automatically.
