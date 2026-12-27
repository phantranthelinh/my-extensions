'use strict';

const vscode = require('vscode');
const childProcess = require('child_process');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const { parseUsage, advance, isLive, barParts, level, formatLeft, formatWhen, needsRefresh, readRun, guard, dayKey } = require('./usage');

const CHECK_MS = 60000;
const RUN_TIMEOUT_MS = 30000;
const LOCK_STALE_MS = 60000;
const LOCK_WAIT_MS = 35000;
const RECENT_MS = 2 * 60000;
const ARGS = [
  '-p', '/usage', '--model', 'haiku', '--max-turns', '1', '--no-session-persistence',
  '--strict-mcp-config', '--setting-sources', 'local', '--output-format', 'json',
];
const COLORS = { D: 'claudeUsageBar.daily', W: 'claudeUsageBar.weekly' };
const BACKGROUNDS = { warning: 'statusBarItem.warningBackground', critical: 'statusBarItem.errorBackground' };
const SPOKEN = { S: 'Claude 5-hour limit used', D: 'Claude weekly limit used today', W: 'Claude weekly limit used' };
const OFF_REASONS = {
  spent: 'the last run used plan tokens',
  unknown: "several replies in a row couldn't be read, so they may have used plan tokens",
};
const NO_STATUS = { lastAttemptAt: null, off: null, unknownRuns: 0, error: null };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Write to a temp file, then rename. Windows can refuse the rename while another window reads.
async function writeJson(file, value) {
  const temp = `${file}.${process.pid}.tmp`;
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(temp, JSON.stringify(value));
  for (let attempt = 1; ; attempt++) {
    try {
      await fsp.rename(temp, file);
      return;
    } catch (err) {
      if (attempt >= 3) {
        await fsp.rm(temp, { force: true }).catch(() => {});
        throw err;
      }
      await sleep(50 * attempt);
    }
  }
}

// null when the file is missing or broken; other read errors throw, so the next check retries.
async function readJson(file) {
  let text;
  try {
    text = await fsp.readFile(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function activate(context) {
  const home = os.homedir();
  const claudeJson = path.join(home, '.claude.json');
  const dir = context.globalStorageUri.fsPath;
  const dailyFile = path.join(dir, 'daily.json');
  const statusFile = path.join(dir, 'refresh.json');
  const lockFile = path.join(dir, 'refresh.lock');

  let usage = null;
  let daily = null;
  let mtime = null;
  let readProblem = null;
  let status = { ...NO_STATUS };
  let unsaved = null; // status that could not be written to disk yet; wins over the file
  let clicks = 0; // clicks still being served; automatic refreshes stay silent
  let disposed = false;
  let reading = Promise.resolve();
  let ticking = null;
  let running = null;
  let tooltip = '';
  let shown = [];

  // An item has a single text colour, so S, D and W are three items. VSCode sorts items by
  // priority; these are almost equal so that no other extension's item lands in between.
  const makeItem = (id, name, priority) => {
    const item = vscode.window.createStatusBarItem(`claudeUsageBar.${id}`, vscode.StatusBarAlignment.Right, priority);
    item.name = name;
    item.command = 'claudeUsageBar.refresh';
    return item;
  };
  const items = {
    S: makeItem('session', 'Claude: S (5-hour)', 99.123),
    D: makeItem('daily', 'Claude: D (today)', 99.122),
    W: makeItem('weekly', 'Claude: W (week)', 99.121),
  };

  async function readUsageFile() {
    try {
      const { mtimeMs } = await fsp.stat(claudeJson);
      if (mtimeMs === mtime) return;
      const next = parseUsage(JSON.parse(await fsp.readFile(claudeJson, 'utf8')));
      mtime = mtimeMs;
      usage = next;
      readProblem = next ? null : 'No usage data in ~/.claude.json yet.';
    } catch (err) {
      mtime = null;
      readProblem = `Can't read ~/.claude.json (${err.code || 'being written'}).`;
      return;
    }
    if (!usage) return;
    try {
      const stored = await readJson(dailyFile);
      const next = advance(stored, usage);
      daily = next;
      if (next !== stored) await writeJson(dailyFile, next);
    } catch {
      mtime = null;
    }
  }

  // One read at a time, so an old figure never overwrites a new one.
  function reload() {
    reading = reading.then(readUsageFile);
    return reading;
  }

  async function readStatus() {
    if (unsaved) {
      status = unsaved;
      return;
    }
    try {
      status = { ...NO_STATUS, ...(await readJson(statusFile)) };
    } catch {
      // not readable right now: keep the current status
    }
  }

  async function saveStatus(next) {
    status = next;
    try {
      await writeJson(statusFile, next);
      unsaved = null;
    } catch {
      unsaved = next;
    }
  }

  const offReason = () => OFF_REASONS[status.off] || OFF_REASONS.spent;

  function render() {
    if (disposed) return;
    const now = Date.now();
    const parts = barParts(usage, daily, now);
    // A figure taken after the failed run makes that error outdated.
    const error = status.error && !(usage && usage.fetchedAt >= status.lastAttemptAt) ? status.error : null;

    const lines = [];
    const value = (key) => parts[key].slice(2); // 'W 7%' -> '7%'
    if (usage) {
      const reset = (w) => (w.resetsAt
        ? ` · resets in ${formatLeft(w.resetsAt - now)} (${formatWhen(w.resetsAt, now)})` : '');
      if (parts.S) lines.push(`5-hour ${value('S')}${reset(usage.session)}`);
      if (isLive(usage.week, now)) lines.push(`Week ${value('W')}${reset(usage.week)}`);
      else lines.push('Week: no reading yet');
      if (daily) {
        lines.push(daily.day === dayKey(now)
          ? `Today ${value('D')} · since ${formatWhen(daily.since, now)}`
          : 'Today: no reading yet');
      }
    }
    if (readProblem) lines.push(readProblem);
    if (status.off) lines.push(`Auto refresh is off: ${offReason()}.`);
    if (error) lines.push(`Error: ${error}`);
    lines.push(`${usage ? `Updated ${formatWhen(usage.fetchedAt, now)} · ` : ''}Click to refresh`);
    tooltip = lines.join('\n');

    // One icon at most, on the first visible item.
    let icon = '';
    if (clicks) icon = '$(sync~spin) ';
    else if (status.off) icon = '$(warning) ';
    else if (error) icon = '$(error) ';
    const texts = parts || { S: null, D: null, W: 'Claude –' };
    const severity = { S: level(usage && usage.session, now), D: 'normal', W: level(usage && usage.week, now) };
    const problem = status.off ? ', auto refresh is off' : error ? ', last refresh failed' : '';
    shown = [];
    for (const key of ['S', 'D', 'W']) {
      const item = items[key];
      if (!texts[key]) {
        item.hide();
        continue;
      }
      item.text = icon + texts[key];
      icon = '';
      item.tooltip = tooltip;
      const reading = parts && value(key) !== '–' ? value(key) : 'no reading';
      item.accessibilityInformation = { label: `${SPOKEN[key]}: ${reading}${problem}`, role: 'button' };
      // On a yellow or red background VSCode picks a readable text colour itself.
      item.backgroundColor = BACKGROUNDS[severity[key]] && new vscode.ThemeColor(BACKGROUNDS[severity[key]]);
      const color = error ? 'disabledForeground' : COLORS[key];
      item.color = color && new vscode.ThemeColor(color);
      item.show();
      shown.push(item.text);
    }
  }

  async function lockAge() {
    try {
      return Math.abs(Date.now() - (await fsp.stat(lockFile)).mtimeMs);
    } catch {
      return null;
    }
  }

  // Returns the lock's token, or null while another window holds it.
  async function takeLock() {
    const token = `${process.pid}-${Date.now()}-${Math.random()}`;
    await fsp.mkdir(dir, { recursive: true });
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await fsp.writeFile(lockFile, token, { flag: 'wx' });
        return token;
      } catch {
        const age = await lockAge();
        if (age !== null) {
          if (age <= LOCK_STALE_MS) return null;
          await fsp.rm(lockFile, { force: true }).catch(() => {});
        }
      }
    }
    return null;
  }

  async function releaseLock(token) {
    try {
      if ((await fsp.readFile(lockFile, 'utf8')) === token) await fsp.rm(lockFile, { force: true });
    } catch {
      // a lock left behind expires after 60 seconds
    }
  }

  async function findClaude() {
    const setting = String(vscode.workspace.getConfiguration('claudeUsageBar').get('claudePath') || '').trim();
    if (setting) return setting;
    const local = path.join(home, '.local', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
    try {
      await fsp.access(local);
      return local;
    } catch {
      return 'claude';
    }
  }

  function run(file) {
    return new Promise((resolve) => {
      try {
        const options = { cwd: dir, windowsHide: true, timeout: RUN_TIMEOUT_MS };
        const child = childProcess.execFile(file, ARGS, options, (err, stdout) => resolve({ err, stdout: String(stdout || '') }));
        if (child.stdin) {
          child.stdin.on('error', () => {});
          child.stdin.end();
        }
      } catch (err) {
        resolve({ err, stdout: '' });
      }
    });
  }

  const neverStarted = (err) => String(err && err.syscall).startsWith('spawn');

  function describeFailure(err) {
    if (neverStarted(err)) {
      return "Can't run Claude Code. Set claudeUsageBar.claudePath to claude.exe.";
    }
    if (err && err.killed) return 'Claude Code took over 30 s and was stopped.';
    return 'Refresh failed (offline or signed out?).';
  }

  // Runs claude once. Call only while holding the lock.
  async function fetchUsage() {
    const before = usage ? usage.fetchedAt : 0;
    const startedAt = Date.now();
    await saveStatus({ ...status, lastAttemptAt: startedAt });
    const { err, stdout } = await run(await findClaude());
    const result = readRun(stdout);
    mtime = null;
    await reload();
    let error = null;
    if (result.spentTokens) {
      error = '/usage was sent to the model.';
    } else if (err || !result.ok) {
      error = describeFailure(err);
    } else if (!usage || (usage.fetchedAt <= before && Date.now() - usage.fetchedAt > RECENT_MS)) {
      error = 'Claude Code returned no new figures (offline?).';
    }
    const verdict = neverStarted(err) ? {} : guard(status, result.spentTokens);
    await saveStatus({ ...status, ...verdict, lastAttemptAt: startedAt, error });
  }

  async function waitForOtherWindow() {
    const until = Date.now() + LOCK_WAIT_MS;
    while (Date.now() < until) {
      const age = await lockAge();
      if (age === null || age > LOCK_STALE_MS) break;
      await sleep(500);
    }
    await reload();
    await readStatus();
  }

  // Returns true once claude has run, here or in the window we waited for.
  async function attempt(manual, retryWhenOff) {
    const token = await takeLock();
    if (!token) {
      if (!manual) return false;
      await waitForOtherWindow();
      return true;
    }
    try {
      await readStatus();
      await reload();
      if (manual) {
        if (status.off && !retryWhenOff) return false;
      } else if (shouldRefresh() === 'no') {
        return false;
      }
      await fetchUsage();
      return true;
    } finally {
      await releaseLock(token);
    }
  }

  function startAttempt(manual, retryWhenOff) {
    const current = attempt(manual, retryWhenOff).finally(() => {
      if (running === current) running = null;
      render();
    });
    running = current;
    return current;
  }

  function shouldRefresh() {
    return needsRefresh({
      now: Date.now(),
      usage,
      lastAttemptAt: status.lastAttemptAt,
      focused: vscode.window.state.focused,
      off: status.off,
    });
  }

  // Has Claude run on this machine since the last reading?
  async function activeSince(time) {
    const projects = path.join(home, '.claude', 'projects');
    const list = (folder) => fsp.readdir(folder).catch(() => []);
    for (const project of await list(projects)) {
      for (const name of await list(path.join(projects, project))) {
        if (!name.endsWith('.jsonl')) continue;
        const stat = await fsp.stat(path.join(projects, project, name)).catch(() => null);
        if (stat && stat.mtimeMs > time) return true;
      }
    }
    return false;
  }

  async function check() {
    await reload();
    await readStatus();
    render();
    if (running) return;
    const need = shouldRefresh();
    if (need === 'yes' || (need === 'if-active' && (await activeSince(usage.fetchedAt)))) {
      if (!running && !disposed) await startAttempt(false, false);
    }
  }

  function tick() {
    if (!ticking) {
      ticking = check()
        .catch((err) => console.error('claude-usage-bar', err))
        .finally(() => {
          ticking = null;
        });
    }
    return ticking;
  }

  // Click: refresh now, whatever the figure's age.
  async function refresh() {
    try {
      await readStatus();
      let retryWhenOff = false;
      if (status.off) {
        render();
        const choice = await vscode.window.showWarningMessage(
          `Auto refresh is off: ${offReason()}. Retrying may use more.`,
          'Retry',
        );
        if (choice !== 'Retry') return;
        retryWhenOff = true;
      }
      clicks++; // spin at once, before reading files and taking the lock
      render();
      try {
        // If this window is already refreshing, wait for it; run only if it ended up doing nothing.
        while (running) {
          if (await running) return;
        }
        await startAttempt(true, retryWhenOff);
      } finally {
        clicks--;
        render();
      }
    } catch (err) {
      console.error('claude-usage-bar', err);
    }
  }

  const timer = setInterval(tick, CHECK_MS);
  context.subscriptions.push(
    ...Object.values(items),
    {
      dispose: () => {
        disposed = true;
        clearInterval(timer);
      },
    },
    vscode.commands.registerCommand('claudeUsageBar.refresh', refresh),
    vscode.window.onDidChangeWindowState((e) => {
      if (e.focused) tick();
    }),
  );

  await reload();
  await readStatus();
  render();
  tick(); // not awaited: running claude can take a few seconds

  return {
    refresh,
    getUsage: () => usage,
    getStatus: () => ({ ...status }),
    getText: () => shown.join(' · '),
    getTooltip: () => tooltip,
  };
}

function deactivate() {}

module.exports = { activate, deactivate };
