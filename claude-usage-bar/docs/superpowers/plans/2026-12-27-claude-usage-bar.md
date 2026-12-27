# Claude Usage Bar Implementation Plan

> **Status:** implemented. Matches version 0.2.4. One check is still open: the host test has not run in a real VSCode window yet (Task 2).

**Goal:** Three VSCode status bar items showing `S 30%  D 1.2%  W 5.5%` of the Claude plan limits, with almost no API calls.

**Architecture:** `usage.js` holds pure functions (parse, daily total, texts, time formats, refresh rule). `extension.js` owns VSCode, files, timers and the background `claude -p "/usage"` run.

**Tech Stack:** Plain JavaScript (CommonJS), VSCode API, `node --test`. No dependencies, no build.

**Spec:** `docs/superpowers/specs/2026-12-27-claude-usage-bar-design.md`

## Global Constraints

- Never write `~/.claude.json`; never read `~/.claude/.credentials.json`.
- Refresh args: `-p /usage --model haiku --max-turns 1 --no-session-persistence --strict-mcp-config --setting-sources local --output-format json`, no shell, hidden window, 30 s timeout.
- Never run that command from Git Bash: it rewrites `/usage` into a path, which goes to the model as a paid prompt.
- Check every 60 s; auto refresh at most every 15 minutes, across all windows.
- 75% warning, 90% critical, fixed in code. All UI text and READMEs in English.
- The repo is public: no personal details in files.

## Review Focus

- `~/.claude.json` read while half written: keep the old numbers, retry on the next check.
- The week resets while Claude is idle: show `W –`, refresh once, then only every 15 minutes.
- First check of the morning reads yesterday's figure: it counts for yesterday, `D` shows 0%.
- Two windows handle the same reading: `D` counts it once.
- A Claude Code update makes `/usage` go to the model: auto refresh stops after one run, or after three in a row whose reply can't be read.

---

### Task 1: Calculations

**Files:** `usage.js`, `package.json`; Test `usage.test.js` (26 tests)

- [x] Write the failing tests, run `npm test`, see them fail
- [x] Implement, run `npm test`, all pass

### Task 2: Extension

**Files:** `extension.js`, `README.md`, `.vscodeignore`; Test `test-host/index.js` and `test-host/run.js` (inside a real, separate VSCode)

- [x] Shared files in global storage: `daily.json`, `refresh.json`, `refresh.lock`
- [x] Write the host test: activates, shows a `W` figure, a click moves `fetchedAt` forward, no error, no lock left
- [x] Implement; check it with a stand-in `vscode` module and one real `claude` run
- [ ] `node test-host/run.js` passes. Not run to the end yet: VSCode refuses to start a second instance while one of its own updates is waiting to finish

### Task 3: Package and install

- [x] `npm run package`, `code --install-extension`, check it is listed

### Task 4: Changes after first use

- [x] 0.2.0: `D` green and `W` orange, which needs one status bar item per figure; moved into the `my-extensions` repo with `install.bat`
- [x] 0.2.1: near-equal priorities, so other extensions' items no longer land between `D` and `W`; English UI and READMEs
- [x] 0.2.2: tooltip in words with time left, error icon, spinner only on click, screen reader labels, README help for blue status bars
- [x] 0.2.3: auto refresh also stops after three runs in a row that may have used tokens unnoticed; extension icon
- [x] 0.2.4: author Alex Phan; publisher `local` became `alex-phan`, so the extension ID changed to `alex-phan.claude-usage-bar`

---

## Contract (exact)

### `usage.js` (CommonJS, pure: no fs, no vscode, no Date.now())

All times are ms since epoch. `MIN = 60000`, `REFRESH_MS = 15 * MIN`, `MAX_UNKNOWN_RUNS = 3` (exported).

- `dayKey(ms) -> 'YYYY-MM-DD'` in local time.
- `parseUsage(json) -> {fetchedAt, account, session, week} | null`
  - Source: `json.cachedUsageUtilization` = `{fetchedAtMs, accountUuid, utilization: {five_hour, seven_day}}`; each window is `null` or `{utilization: 5, utilization_precise: 4.9, resets_at: '2026-12-29T00:00:00+00:00'}`. Percentages are already 0-100.
  - `session`/`week` = `{pct, resetsAt}` or `null`. `pct` = `utilization_precise ?? utilization`; not a finite number means the window is `null`. `resetsAt` is ms or `null`.
  - `null` when the section is missing, `fetchedAtMs` is not a finite number, or both windows are `null`. Never throws on odd input.
- `advance(state, usage) -> state`, `state = {day, since, spent, weekPct, weekResetsAt, account, fetchedAt}` or `null`
  - `usage.week` null: return `state` unchanged.
  - No state, or a different `account`: start fresh with `spent: 0`, `since: usage.fetchedAt`, `day: dayKey(usage.fetchedAt)`.
  - `usage.fetchedAt <= state.fetchedAt`: return the same `state` object.
  - Increase = all of the new `pct` when both `resetsAt` are numbers more than 1 hour apart, else `max(0, pct - state.weekPct)`.
  - Same `day` as `dayKey(usage.fetchedAt)`: add to `spent`, keep `since`. New day: `spent` = increase, `since` = the previous `state.fetchedAt`.
- `isLive(window, now) -> boolean`: window is not null and (`resetsAt` is null or `resetsAt > now`).
- `barParts(usage, state, now) -> {S, D, W} | null`: null when `usage` is null (the bar then shows `Claude –`). `S 30%`, or null when session is not live; `D 1.2%` (`D –` without state, `D 0%` when `state.day !== dayKey(now)`); `W 5.5%` (`W –` when week is not live). Numbers: at most one decimal, no trailing `.0`.
- `level(window, now) -> 'normal' | 'warning' | 'critical'`: for one limit; 75 or more is warning, 90 or more critical. Null or not live is normal.
- `formatLeft(ms) -> string`: `'1d 14h'`, `'2h 10m'`, `'5m'`. Days and hours, or hours and minutes; zero units are left out; never below `'1m'`.
- `formatWhen(ms, now) -> string`, local time: `'07:05'` on the same day, `'Tue 07:00'` less than six days away in either direction, else `'3 Jan 07:00'`.
- `needsRefresh({now, usage, lastAttemptAt, focused, off}) -> 'no' | 'if-active' | 'yes'`, checked in this order: `off` or not `focused` → no; `lastAttemptAt` within the last 15 minutes (ignore it when null or in the future) → no; `usage` null → yes; a session or week with `fetchedAt < resetsAt <= now` → yes; `now - fetchedAt < REFRESH_MS` → no; else `'if-active'`.
- `readRun(stdout) -> {ok, spentTokens}`: parses the JSON of `claude -p --output-format json` (an object, or an array whose last `type: 'result'` item counts). `spentTokens` = `num_turns > 0 || total_cost_usd > 0`, or `null` (unknown) when neither is a number. `ok` = parsed and `is_error` is not true. Unparseable: `{ok: false, spentTokens: null}`.
- `guard({off, unknownRuns}, spentTokens) -> {off, unknownRuns}`: true → `off: 'spent'`, count 0. False → `off: null`, count 0. Null → count + 1; keeps an `off` already set, else `'unknown'` from the third in a row.

### `extension.js`

- `package.json`: name `claude-usage-bar`, displayName `Claude Usage Bar`, publisher `alex-phan`, author Alex Phan, version `0.2.4`, icon `icon.png` (256×256), `private: true`, engine `^1.94.0`, main `./extension.js`, `extensionKind: ["ui"]`, activation `onStartupFinished`. Scripts: `test` (`node --test usage.test.js`) and `package` (writes `claude-usage-bar.vsix`).
- Command `claudeUsageBar.refresh` (title `Claude Usage Bar: Refresh`), run by clicking any item. Setting `claudeUsageBar.claudePath` (string, default empty, scope machine).
- Items on the right side, left to right by priority: `claudeUsageBar.session` 99.123, `claudeUsageBar.daily` 99.122, `claudeUsageBar.weekly` 99.121.
- Contributed colours, dark / light: `claudeUsageBar.daily` `#89D185` / `#2E7D32`, `claudeUsageBar.weekly` `#FF9E4A` / `#B84A00`; high contrast themes use the same pairs. With an error, all items use `disabledForeground`. `S` and `W` get `statusBarItem.warningBackground` or `statusBarItem.errorBackground` from their own `level`.
- At most one icon, on the first visible item: `$(sync~spin)` while a click is served, else `$(warning)` when `off`, else `$(error)` when there is an error. An error no longer counts once `usage.fetchedAt >= lastAttemptAt`.
- `activate(context)` returns `{refresh, getUsage, getStatus, getText, getTooltip}` for the host test: `refresh()` does what a click does and resolves when done, `getUsage()` is the last parsed usage, `getStatus()` is the current `refresh.json` content, `getText()` joins the visible items with `' · '`, `getTooltip()` is the shared tooltip.
- Checks run every 60 s, on activation and when the window gains focus. `'if-active'` refreshes only if a `~/.claude/projects/*/*.jsonl` file changed after `usage.fetchedAt`.
- Files in `context.globalStorageUri`: `daily.json` (state from `advance`) and `refresh.json` (`{lastAttemptAt, off, unknownRuns, error}`, written only while holding the lock), both written to a temp name then renamed; `refresh.lock` (created with flag `wx`, holds the owner's token, treated as abandoned after 60 s). A click waits up to 35 s for another window's lock.
- After each run that started, `guard` sets `off` and `unknownRuns`; a run that never started (no `claude` found) leaves them alone. While `off` is set, only **Retry** in the warning message runs again, and a clean run clears it. No newer figure is an error only when the current one is over 2 minutes old.
