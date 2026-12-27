// Pure calculations: no fs, no vscode, no clock. All times are ms since epoch.
const MIN = 60000;
const REFRESH_MS = 15 * MIN;

function dayKey(ms) {
  const d = new Date(ms);
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

function parseWindow(w) {
  const pct = w?.utilization_precise ?? w?.utilization;
  if (!Number.isFinite(pct)) return null;
  const resetsAt = typeof w.resets_at === 'string' ? Date.parse(w.resets_at) : NaN;
  return { pct, resetsAt: Number.isFinite(resetsAt) ? resetsAt : null };
}

function parseUsage(json) {
  const cached = json?.cachedUsageUtilization;
  if (!Number.isFinite(cached?.fetchedAtMs)) return null;
  const session = parseWindow(cached.utilization?.five_hour);
  const week = parseWindow(cached.utilization?.seven_day);
  if (!session && !week) return null;
  return { fetchedAt: cached.fetchedAtMs, account: cached.accountUuid, session, week };
}

function advance(state, usage) {
  const { week, account, fetchedAt } = usage;
  if (!week) return state;
  const day = dayKey(fetchedAt);
  const next = { day, since: fetchedAt, spent: 0, weekPct: week.pct, weekResetsAt: week.resetsAt, account, fetchedAt };
  if (!state || state.account !== account) return next;
  if (fetchedAt <= state.fetchedAt) return state;

  // Reset times more than an hour apart mean a new week, so all of it is new.
  const newWeek = week.resetsAt !== null && state.weekResetsAt !== null
    && Math.abs(week.resetsAt - state.weekResetsAt) > 60 * MIN;
  const increase = newWeek ? week.pct : Math.max(0, week.pct - state.weekPct);
  return day === state.day
    ? { ...next, since: state.since, spent: state.spent + increase }
    : { ...next, since: state.fetchedAt, spent: increase };
}

function isLive(window, now) {
  return window !== null && (window.resetsAt === null || window.resetsAt > now);
}

const percent = (n) => `${Math.round(n * 10) / 10}%`;

// One text per status bar item; S is null when it should be hidden.
function barParts(usage, state, now) {
  if (!usage) return null;
  const { session, week } = usage;
  const today = state && (state.day === dayKey(now) ? state.spent : 0);
  return {
    S: isLive(session, now) ? `S ${percent(session.pct)}` : null,
    D: `D ${state ? percent(today) : '–'}`,
    W: `W ${isLive(week, now) ? percent(week.pct) : '–'}`,
  };
}

function level(window, now) {
  if (!isLive(window, now) || window.pct < 75) return 'normal';
  return window.pct >= 90 ? 'critical' : 'warning';
}

function needsRefresh({ now, usage, lastAttemptAt, focused, off }) {
  if (off || !focused) return 'no';
  if (lastAttemptAt !== null && lastAttemptAt <= now && now - lastAttemptAt < REFRESH_MS) return 'no';
  if (!usage) return 'yes';
  // A window that reset since the reading makes the figure wrong, however fresh.
  const reset = [usage.session, usage.week]
    .some((w) => w && usage.fetchedAt < w.resetsAt && w.resetsAt <= now);
  if (reset) return 'yes';
  return now - usage.fetchedAt < REFRESH_MS ? 'no' : 'if-active';
}

function readRun(stdout) {
  let result;
  try {
    const json = JSON.parse(stdout);
    result = Array.isArray(json) ? json.findLast((item) => item?.type === 'result') : json;
  } catch {
    result = null;
  }
  if (!result || typeof result !== 'object') return { ok: false, spentTokens: false };
  return {
    ok: result.is_error !== true,
    spentTokens: result.num_turns > 0 || result.total_cost_usd > 0,
  };
}

module.exports = { MIN, REFRESH_MS, dayKey, parseUsage, advance, isLive, barParts, level, needsRefresh, readRun };
