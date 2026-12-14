# Statement Studio for Windows (portable .exe)

`Statement-Studio-Portable.exe` is one file: download it, double-click it, and Statement Studio opens in its own window. Nothing is installed.

## How it works
- **Offline.** The .exe contains the whole Statement Studio page (`../index.html`) with its PDF reader, OCR models and spreadsheet writer, plus its own browser engine (Electron), so it needs neither the internet nor WebView2. The window blocks every internet request the page could make; links to websites open in the normal browser.
- **Auto update.** About 5 seconds after it starts, and every 6 hours while it is open, the app reads `latest.json` from the newest GitHub release of this repository. If that release has a newer page, it downloads it in the background, checks its size and SHA-256, keeps it in `%APPDATA%\Statement Studio\updates`, and asks whether to restart into it now (otherwise it opens next time). With no internet the check fails quietly and the app keeps working. If the Windows app itself (this folder) has a newer version, it offers to download the new .exe.
- **Saved settings.** Learned bank formats, payee rules, CSV layouts and history live in the page's `localStorage`, under `%APPDATA%\Statement Studio`. They survive restarts, page updates and a new .exe.

## Building
GitHub Actions (`.github/workflows/windows-exe.yml`) builds it on every push to `main` that changes `index.html` or `desktop/`, starts the .exe once to check the page opens, and publishes a release `v<version>` (the version comes from the page `<title>`, e.g. `V8.22`) with the .exe, `statement-studio.html` and `latest.json`. The download link that always gives the newest one:

https://github.com/dixi7t/pdf/releases/latest/download/Statement-Studio-Portable.exe

Pull requests build the .exe too and attach it to the workflow run.

To build by hand (Node 22; works on Windows, and on Linux/macOS for the Windows target):
```
node desktop/scripts/prepare.mjs      # copies ../index.html into desktop/page/ and writes page.json
cd desktop && npm ci && npm run dist:win
```
Bump `version` in `desktop/package.json` only when `main.js`, `updater.js` or the build settings change; page updates need no bump.

## Notes
- The .exe is not code-signed, so Windows SmartScreen shows "Windows protected your PC" the first time: click **More info → Run anyway**. A code-signing certificate removes this.
- **Start-up.** The first start of each new .exe unpacks the app once into `%LOCALAPPDATA%\Statement Studio\app-<version>-<page>` behind a small "Setting up for the first time" splash; every later start runs straight from there. Older builds' folders are removed. This uses our own launcher script, `build/portable.nsi`, which `scripts/build-win.mjs` puts in place of electron-builder's (that one unpacks to %TEMP% and deletes it on every start).
- **Icon.** `build/icon.ico` is the Statement Studio logo from the page (small sizes as bitmaps, 128/256 as PNG, so Explorer shows it at every size).
- It is an x64 build; on Windows 11 on ARM it runs under emulation.
