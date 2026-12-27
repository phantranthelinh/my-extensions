# My Extensions

Small extensions by Alex Phan, written for my own use. One folder each.

| Extension | For | What it does | Get it |
|---|---|---|---|
| [claude-usage-bar](claude-usage-bar/) | VSCode | Claude plan usage (`S`, `D`, `W`) in the status bar | [**⬇ Download .vsix**](https://github.com/phantranthelinh/my-extensions/raw/main/claude-usage-bar/claude-usage-bar.vsix) |
| [browser-bridge](browser-bridge/) | Chrome, Edge (Windows) | Lets AI agents such as Claude Code drive your real browser | [**Copy the install command**](#install-browser-bridge) |

## Install a VSCode extension

1. Click **⬇ Download .vsix** above.
2. In VSCode's Extensions view, click `...` → **Install from VSIX...** and pick the file.
3. Run **Developer: Reload Window**.

To install all of them, clone or download this repo and double-click `install.bat` (needs `code` in `PATH`).

They don't update by themselves. For a new version, download and install again.

## Install browser-bridge

1. Run this in PowerShell:

   ```powershell
   irm https://github.com/phantranthelinh/my-extensions/releases/latest/download/install.ps1 | iex
   ```

2. Open `chrome://extensions` (Edge: `edge://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and pick `%USERPROFILE%\.browser-bridge\extension`. The installer has already copied this path.

To update, run the command again, then click **Reload** on Browser Bridge in `chrome://extensions`.

Usage, options and uninstall: [browser-bridge README](browser-bridge/README.md).

## Add an extension

1. Create a folder for it, with its own README.
2. For VSCode, package it to a `.vsix` in that folder, named after the folder. `install.bat` finds it. The download link is:

   ```
   https://github.com/phantranthelinh/my-extensions/raw/main/<name>/<name>.vsix
   ```

3. Add a row to the table.

If it publishes GitHub Releases, use `gh release create --latest=false`: the browser-bridge install command downloads from this repo's latest release.
