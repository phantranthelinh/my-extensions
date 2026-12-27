# Claude Usage Bar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A VSCode status bar item showing `S 30% · D 1.2% · W 5.5%` of the Claude plan limits, with almost no API calls.

**Architecture:** `usage.js` holds pure functions (parse, daily total, text, refresh rule). `extension.js` owns VSCode, files, timers and the background `claude -p "/usage"` run.

**Tech Stack:** Plain JavaScript (CommonJS), VSCode API, `node --test`. No dependencies, no build.

**Spec:** `docs/superpowers/specs/2026-12-27-claude-usage-bar-design.md`

## Global Constraints

- Never write `~/.claude.json`; never read `~/.claude/.credentials.json`.
- Refresh args: `-p /usage --model haiku --max-turns 1 --no-session-persistence --strict-mcp-config --setting-sources local --output-format json`, no shell, hidden window, 30 s timeout.
- Check every 60 s; auto refresh at most every 15 minutes, across all windows.
- 75% warning, 90% critical. UI text in Vietnamese.

## Review Focus

- `~/.claude.json` read while half written: keep the old numbers, retry on the next check.
- The week resets while Claude is idle: show `W –`, refresh once, then only every 15 minutes.
- First check of the morning reads yesterday's figure: it counts for yesterday, `D` shows 0%.
- Two windows handle the same reading: `D` counts it once.
- A Claude Code update makes `/usage` go to the model: auto refresh stops after one run.

---

### Task 1: Calculations

**Files:** Create `usage.js`, `package.json`; Test `usage.test.js`

**Interfaces, produces:**
- `parseUsage(json) -> {fetchedAt, account, session, week} | null`; `session`/`week` are `{pct, resetsAt} | null`, times in ms
- `advance(state | null, usage) -> state`, `state = {day, since, spent, weekPct, weekResetsAt, account, fetchedAt}`
- `barParts(usage | null, state | null, now) -> {S, D, W} | null`
- `level(window, now) -> 'normal' | 'warning' | 'critical'`
- `needsRefresh({now, usage, lastAttemptAt, focused, off}) -> 'no' | 'if-active' | 'yes'`
- `readRun(stdout) -> {ok, spentTokens}`

- [ ] Write the failing tests, run `node --test`, see them fail
- [ ] Implement, run `node --test`, all pass

### Task 2: Extension

**Files:** Create `extension.js`, `README.md`, `.vscodeignore`; Test `test-host/index.js` (runs inside real VSCode)

**Interfaces, consumes:** everything from Task 1. **Produces:** command `claudeUsageBar.refresh`, setting `claudeUsageBar.claudePath`.

- [ ] Shared files in global storage: `daily.json` (state), `refresh.json` (`{lastAttemptAt, off, error}`), `refresh.lock` (stale after 60 s)
- [ ] Write the host test: activates, shows a `W` figure, a click moves `fetchedAtMs` forward, no token spent
- [ ] Implement, run in a separate VSCode profile, pass

### Task 3: Package and install

- [ ] `npx @vscode/vsce package`, `code --install-extension`, check it is listed

---

## Contract (exact; all tasks code against this)

### `usage.js` (CommonJS, pure: no fs, no vscode, no Date.now())

All times are ms since epoch. `MIN = 60000`, `REFRESH_MS = 15 * MIN` (exported).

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
- `needsRefresh({now, usage, lastAttemptAt, focused, off}) -> 'no' | 'if-active' | 'yes'`, checked in this order: `off` or not `focused` → no; `lastAttemptAt` within the last 15 minutes (ignore it when null or in the future) → no; `usage` null → yes; a session or week with `fetchedAt < resetsAt <= now` → yes; `now - fetchedAt < REFRESH_MS` → no; else `'if-active'`.
- `readRun(stdout) -> {ok, spentTokens}`: parses the JSON of `claude -p --output-format json` (an object, or an array whose last `type: 'result'` item counts). `spentTokens` = `num_turns > 0 || total_cost_usd > 0`. `ok` = parsed and `is_error` is not true. Unparseable: `{ok: false, spentTokens: false}`.

### `extension.js`

- `package.json`: name `claude-usage-bar`, displayName `Claude Usage Bar`, publisher `local`, version `0.1.0`, `private: true`, engine `^1.94.0`, main `./extension.js`, `extensionKind: ["ui"]`, activation `onStartupFinished`, script `test`: `node --test usage.test.js`.
- Command `claudeUsageBar.refresh` (title `Claude Usage Bar: Lấy số mới`), run by clicking the item. Setting `claudeUsageBar.claudePath` (string, default empty, scope machine).
- `activate(context)` returns `{refresh, getUsage, getStatus, getText, getTooltip}` for the host test: `refresh()` does what a click does and resolves when done, `getUsage()` is the last parsed usage, `getStatus()` is the current `refresh.json` content, `getText()` joins the visible items with `' · '`.
- Files in `context.globalStorageUri`, written to a temp name then renamed: `daily.json` (state from `advance`), `refresh.json` (`{lastAttemptAt, off, error}`, written only while holding the lock), `refresh.lock` (created with flag `wx`, treated as abandoned after 60 s).
