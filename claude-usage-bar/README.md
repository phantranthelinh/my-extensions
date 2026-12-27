# Claude Usage Bar

Claude plan usage in the VSCode status bar: `S 30%  D 1.2%  W 5.5%`

Made by Alex Phan.

| | Meaning |
|---|---|
| `S` | 5-hour limit. Hidden when there is no active window |
| `D` | Share of the weekly limit used today (worked out from `W`, back to 0 at midnight) |
| `W` | Weekly limit, all models |

- **Click** to refresh now. **Hover** for reset times and the last update.
- `D` is green, `W` is orange. `S` or `W` turns yellow from 75% and red from 90%.
- Grey text with an error icon means the last refresh failed. Hover for the reason, click to try again.

## When it refreshes

- Rereads `~/.claude.json` once a minute if the file changed. No network call.
- Runs Claude Code's `/usage` in the background when all three are true: the figure is over 15 minutes old, the window is focused, and Claude has run on this machine since the last reading. Also when `S` or `W` has just reset.
- Usage from the web or phone shows up after a click.

A refresh uses no tokens. If one ever does, or if three replies in a row can't be read, auto refresh turns off and a warning icon appears. Click and choose **Retry** to turn it back on.

## Install

Needs Claude Code, signed in with a Claude plan.

1. [**⬇ Download .vsix**](https://github.com/phantranthelinh/my-extensions/raw/main/claude-usage-bar/claude-usage-bar.vsix)
2. In the Extensions view, click `...` → **Install from VSIX...**
3. Run **Developer: Reload Window**

It does not update by itself. For a new version, download and install again.

## Settings

- `claudeUsageBar.claudePath`: path to `claude.exe`, if it is not found by itself.
- Colours: on a theme with a blue status bar (such as Dark+ or Light+), the green and orange are hard to read. Set your own in `settings.json`:

  ```json
  "workbench.colorCustomizations": {
    "claudeUsageBar.daily": "#FFFFFF",
    "claudeUsageBar.weekly": "#FFFFFF"
  }
  ```

## Development

Raise `version` in `package.json`, then `npm test` and `npm run package`.

## Note

The figures come from `cachedUsageUtilization` in `~/.claude.json` and from `claude -p "/usage"`. Neither is officially documented, so a Claude Code update may break this extension. It never reads your login token and never writes to Claude's files.
