# My Extensions

Small extensions by Alex Phan, written for my own use. One folder each.

| Extension | For | What it does | Get it |
|---|---|---|---|
| [claude-usage-bar](claude-usage-bar/) | VSCode | Claude plan usage (`S`, `D`, `W`) in the status bar | [**⬇ Download .vsix**](https://github.com/phantranthelinh/my-extensions/raw/main/claude-usage-bar/claude-usage-bar.vsix) |
| [browser-bridge](browser-bridge/) | Chrome, Edge | Lets AI agents drive your real browser | [**Install with one command**](browser-bridge/README.md#installation) |

## Install one VSCode extension

1. Click **⬇ Download .vsix** above.
2. In VSCode's Extensions view, click `...` → **Install from VSIX...** and pick the file.
3. Run **Developer: Reload Window**.

These don't update by themselves. For a new version, download and install again.

## Install all VSCode extensions

1. Clone or download this repo.
2. Double-click `install.bat` (needs `code` in `PATH`).
3. Run **Developer: Reload Window**.

## Add a VSCode extension

1. Create a folder next to `claude-usage-bar`.
2. Package it to a `.vsix` in that folder, named after the folder. `install.bat` finds it.
3. Add a row to the table, with this link:

   ```
   https://github.com/phantranthelinh/my-extensions/raw/main/<name>/<name>.vsix
   ```

If a project here publishes GitHub Releases, use `gh release create --latest=false`: the browser-bridge install command downloads from this repo's latest release.
