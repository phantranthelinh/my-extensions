# My Extensions

Small VSCode extensions by Alex Phan, written for my own use. One folder each.

| Extension | What it does | Download |
|---|---|---|
| [claude-usage-bar](claude-usage-bar/) | Claude plan usage (`S`, `D`, `W`) in the status bar | [**⬇ Download .vsix**](https://github.com/phantranthelinh/my-extensions/raw/main/claude-usage-bar/claude-usage-bar.vsix) |

## Install one

1. Click **⬇ Download .vsix** above.
2. In VSCode's Extensions view, click `...` → **Install from VSIX...** and pick the file.
3. Run **Developer: Reload Window**.

These don't update by themselves. For a new version, download and install again.

## Install all

1. Clone or download this repo.
2. Double-click `install.bat` (needs `code` in `PATH`).
3. Run **Developer: Reload Window**.

## Add an extension

1. Create a folder next to `claude-usage-bar`.
2. Package it to a `.vsix` in that folder, named after the folder. `install.bat` finds it.
3. Add a row to the table, with this link:

   ```
   https://github.com/phantranthelinh/my-extensions/raw/main/<name>/<name>.vsix
   ```
