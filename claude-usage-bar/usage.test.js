const test = require('node:test');
const assert = require('node:assert/strict');
const u = require('./usage');

const { MIN, REFRESH_MS } = u;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const NOW = at(27, 10);

const win = (pct, resetsAt = NOW + DAY) => ({ pct, resetsAt });
const usage = (week, { fetchedAt = NOW, account = 'a', session = null } = {}) =>
  ({ fetchedAt, account, session, week: typeof week === 'number' ? win(week) : week });

const bar = (...args) => {
  const parts = u.barParts(...args);
  return parts ? Object.values(parts).filter(Boolean).join(' · ') : 'Claude –';
};

const json = (fiveHour, sevenDay, extra = {}) => ({
  cachedUsageUtilization: {
    fetchedAtMs: NOW, accountUuid: 'a',
    utilization: { five_hour: fiveHour, seven_day: sevenDay }, ...extra,
  },
});

test('constants', () => {
  assert.equal(MIN, 60000);
  assert.equal(REFRESH_MS, 15 * 60000);
});

test('dayKey is local and zero padded', () => {
  assert.equal(u.dayKey(new Date(2026, 0, 5, 0, 0).getTime()), '2026-01-05');
  assert.equal(u.dayKey(new Date(2026, 11, 27, 23, 59).getTime()), '2026-12-27');
});

test('parseUsage prefers precise figure and converts reset time', () => {
  const r = '2026-12-29T00:00:00+00:00';
  assert.deepEqual(
    u.parseUsage(json(
      { utilization: 30, resets_at: null },
      { utilization: 5, utilization_precise: 4.9, resets_at: r },
    )),
    { fetchedAt: NOW, account: 'a', session: { pct: 30, resetsAt: null }, week: { pct: 4.9, resetsAt: Date.parse(r) } },
  );
});

test('parseUsage: one window missing or unusable is null', () => {
  const r = u.parseUsage(json(null, { utilization: 0 }));
  assert.equal(r.session, null);
  assert.deepEqual(r.week, { pct: 0, resetsAt: null });
  assert.equal(u.parseUsage(json({ utilization: '5' }, { utilization: 1 })).session, null);
  assert.equal(u.parseUsage(json({ utilization: 1, resets_at: 'soon' }, null)).session.resetsAt, null);
});

test('parseUsage returns null and never throws on odd input', () => {
  const odd = [undefined, null, 0, '', 'x', [], {}, { cachedUsageUtilization: null },
    { cachedUsageUtilization: 5 }, { cachedUsageUtilization: {} },
    { cachedUsageUtilization: { fetchedAtMs: NOW } },
    { cachedUsageUtilization: { fetchedAtMs: NOW, utilization: null } },
    json(null, null), json(5, 'x'), json({}, []),
    json({ utilization: 1 }, null, { fetchedAtMs: '1' }),
    json({ utilization: 1 }, null, { fetchedAtMs: NaN })];
  for (const x of odd) assert.equal(u.parseUsage(x), null, JSON.stringify(x));
});

test('advance: first reading starts at zero', () => {
  assert.deepEqual(u.advance(null, usage(4.9)), {
    day: '2026-12-27', since: NOW, spent: 0, weekPct: 4.9,
    weekResetsAt: NOW + DAY, account: 'a', fetchedAt: NOW,
  });
});

test('advance: no week leaves the state alone', () => {
  assert.equal(u.advance(null, usage(null)), null);
  const s = u.advance(null, usage(1));
  assert.equal(u.advance(s, usage(null, { fetchedAt: NOW + MIN })), s);
});

test('advance: adds the increase; float noise shows as 0.6', () => {
  const s = u.advance(u.advance(null, usage(4.9)), usage(5.5, { fetchedAt: NOW + MIN }));
  assert.equal(s.since, NOW);
  assert.equal(s.weekPct, 5.5);
  assert.equal(bar(usage(5.5), s, NOW + MIN), 'D 0.6% · W 5.5%');
});

test('advance: the same or an older reading counts once', () => {
  const next = usage(8, { fetchedAt: NOW + MIN });
  const s = u.advance(u.advance(null, usage(5)), next);
  assert.equal(s.spent, 3);
  assert.equal(u.advance(s, next), s);
  assert.equal(u.advance(s, usage(20)), s);
});

test('advance: a drop inside one week adds nothing', () => {
  const s = u.advance(u.advance(null, usage(8)), usage(6, { fetchedAt: NOW + MIN }));
  assert.equal(s.spent, 0);
  assert.equal(s.weekPct, 6);
});

test('advance: a reset week counts in full only when resets differ by more than 1 hour', () => {
  const s = u.advance(null, usage(40));
  const next = (resetsAt) => u.advance(s, usage(win(3, resetsAt), { fetchedAt: NOW + MIN })).spent;
  assert.equal(next(NOW + DAY + 7 * DAY), 3);
  assert.equal(next(NOW + DAY + HOUR), 0);
  assert.equal(next(NOW + DAY + HOUR + 1), 3);
  assert.equal(next(null), 0);
});

test('advance: a new account starts fresh', () => {
  const s = u.advance(u.advance(null, usage(5)), usage(9, { fetchedAt: NOW + MIN }));
  const t = u.advance(s, usage(50, { fetchedAt: NOW - MIN, account: 'b' }));
  assert.deepEqual([t.account, t.spent, t.since, t.weekPct], ['b', 0, NOW - MIN, 50]);
});

test('advance: new day restarts spent, counting from the previous reading', () => {
  let s = u.advance(null, usage(5, { fetchedAt: at(26, 9) }));
  s = u.advance(s, usage(9, { fetchedAt: at(26, 23) }));
  s = u.advance(s, usage(10, { fetchedAt: at(27, 8) }));
  assert.deepEqual([s.day, s.spent, s.since], ['2026-12-27', 1, at(26, 23)]);
});

test("yesterday's reading seen this morning counts for yesterday and shows D 0%", () => {
  let s = u.advance(null, usage(5, { fetchedAt: at(26, 9) }));
  const last = usage(9, { fetchedAt: at(26, 23) });
  s = u.advance(s, last);
  assert.deepEqual([s.day, s.spent], ['2026-12-26', 4]);
  assert.equal(bar(last, s, at(27, 8)), 'D 0% · W 9%');
});

test('isLive', () => {
  assert.equal(u.isLive(null, NOW), false);
  assert.equal(u.isLive(win(1, null), NOW), true);
  assert.equal(u.isLive(win(1, NOW + 1), NOW), true);
  assert.equal(u.isLive(win(1, NOW), NOW), false);
});

test('barParts', () => {
  assert.equal(u.barParts(null, null, NOW), null);
  assert.deepEqual(u.barParts(usage(5.5), null, NOW), { S: null, D: 'D –', W: 'W 5.5%' });
  const use = usage(5.5, { session: win(30) });
  const state = { day: '2026-12-27', spent: 1.2 };
  assert.equal(bar(use, state, NOW), 'S 30% · D 1.2% · W 5.5%');
  assert.equal(bar(use, null, NOW), 'S 30% · D – · W 5.5%');
  assert.equal(bar(null, state, NOW), 'Claude –');
  assert.equal(bar(usage(5, { session: win(30, NOW) }), state, NOW), 'D 1.2% · W 5%');
  assert.equal(bar(usage(null, { session: win(2.04) }), null, NOW), 'S 2% · D – · W –');
});

test('level looks at one limit at a time', () => {
  const lv = (pct, resetsAt) => u.level(win(pct, resetsAt), NOW);
  assert.equal(lv(74.9), 'normal');
  assert.equal(lv(75), 'warning');
  assert.equal(lv(89.9), 'warning');
  assert.equal(lv(90), 'critical');
  assert.equal(lv(99, NOW), 'normal'); // already reset
  assert.equal(lv(99, null), 'critical'); // reset time unknown
  assert.equal(u.level(null, NOW), 'normal');
});

const need = (o) => u.needsRefresh({ now: NOW, usage: usage(5), lastAttemptAt: null, focused: true, off: false, ...o });
const stale = usage(5, { fetchedAt: NOW - REFRESH_MS });

test('needsRefresh: age, off, focus', () => {
  assert.equal(need({ usage: stale }), 'if-active');
  assert.equal(need({ usage: usage(5, { fetchedAt: NOW - REFRESH_MS + 1 }) }), 'no');
  assert.equal(need({ usage: null }), 'yes');
  assert.equal(need({ usage: null, off: true }), 'no');
  assert.equal(need({ usage: null, focused: false }), 'no');
});

test('needsRefresh: attempts are 15 minutes apart', () => {
  assert.equal(need({ usage: null, lastAttemptAt: NOW - REFRESH_MS + 1 }), 'no');
  assert.equal(need({ usage: null, lastAttemptAt: NOW }), 'no');
  assert.equal(need({ usage: null, lastAttemptAt: NOW - REFRESH_MS }), 'yes');
  assert.equal(need({ usage: null, lastAttemptAt: NOW + 1 }), 'yes');
});

test('needsRefresh: a window that reset after the reading', () => {
  const reset = (w) => usage(w.week ?? 5, { fetchedAt: NOW - MIN, session: w.session ?? null });
  assert.equal(need({ usage: reset({ week: win(5, NOW) }) }), 'yes');
  assert.equal(need({ usage: reset({ session: win(5, NOW - 1) }) }), 'yes');
  assert.equal(need({ usage: reset({ week: win(5, NOW - MIN) }) }), 'no');
});

test('week resets while idle: W –, refresh, then wait 15 minutes', () => {
  const old = usage(win(60, NOW - MIN), { fetchedAt: NOW - HOUR });
  assert.equal(bar(old, null, NOW), 'D – · W –');
  assert.equal(need({ usage: old }), 'yes');
  assert.equal(need({ usage: old, lastAttemptAt: NOW - MIN }), 'no');
});

test('readRun', () => {
  const run = (o) => u.readRun(JSON.stringify(o));
  const free = { type: 'result', is_error: false, num_turns: 0, total_cost_usd: 0 };
  assert.deepEqual(run(free), { ok: true, spentTokens: false });
  assert.deepEqual(run({ ...free, num_turns: 1 }), { ok: true, spentTokens: true });
  assert.deepEqual(run({ ...free, total_cost_usd: 0.001 }), { ok: true, spentTokens: true });
  assert.deepEqual(run({ ...free, is_error: true }), { ok: false, spentTokens: false });
  assert.deepEqual(run([{ type: 'system' }, { ...free, num_turns: 3 }, free, { type: 'x' }]), { ok: true, spentTokens: false });
  for (const bad of ['', 'oops', 'null', '5', '"x"', '[]', '[null]', '[{"type":"system"}]', undefined]) {
    assert.deepEqual(u.readRun(bad), { ok: false, spentTokens: null }, String(bad));
  }
});

test('readRun: spentTokens is null when the reply does not say', () => {
  const run = (o) => u.readRun(JSON.stringify(o));
  assert.deepEqual(run({ type: 'result', is_error: false, result: 'x' }), { ok: true, spentTokens: null });
  assert.deepEqual(run({ num_turns: 0 }), { ok: true, spentTokens: false });
  assert.deepEqual(run({ total_cost_usd: 0.01 }), { ok: true, spentTokens: true });
});

test('guard: stops at once on spent tokens, after 3 unknown runs in a row otherwise', () => {
  assert.equal(u.MAX_UNKNOWN_RUNS, 3);
  const start = { off: null, unknownRuns: 0 };
  assert.deepEqual(u.guard(start, true), { off: 'spent', unknownRuns: 0 });
  const one = u.guard(start, null);
  const two = u.guard(one, null);
  assert.deepEqual(one, { off: null, unknownRuns: 1 });
  assert.deepEqual(two, { off: null, unknownRuns: 2 });
  assert.deepEqual(u.guard(two, null), { off: 'unknown', unknownRuns: 3 });
  assert.deepEqual(u.guard(two, false), { off: null, unknownRuns: 0 }); // a clean run starts over
  assert.deepEqual(u.guard({ off: 'unknown', unknownRuns: 3 }, null), { off: 'unknown', unknownRuns: 4 }); // Retry failed
  assert.deepEqual(u.guard({ off: 'unknown', unknownRuns: 3 }, false), { off: null, unknownRuns: 0 }); // Retry worked
  assert.deepEqual(u.guard({ off: 'spent', unknownRuns: 0 }, null), { off: 'spent', unknownRuns: 1 });
  assert.deepEqual(u.guard({ off: false }, null), { off: null, unknownRuns: 1 }); // file written by 0.2.2
});

test('formatLeft: two largest units, never below a minute', () => {
  assert.equal(u.formatLeft(38 * HOUR + 25 * MIN), '1d 14h');
  assert.equal(u.formatLeft(2 * DAY + 10 * MIN), '2d');
  assert.equal(u.formatLeft(2 * HOUR + 10 * MIN), '2h 10m');
  assert.equal(u.formatLeft(3 * HOUR), '3h');
  assert.equal(u.formatLeft(5 * MIN + 30000), '5m');
  assert.equal(u.formatLeft(20000), '1m');
});

test('formatWhen: time today, weekday within six days, else the date', () => {
  assert.equal(u.formatWhen(at(27, 7, 5), NOW), '07:05');
  assert.equal(u.formatWhen(at(29, 7), NOW), 'Tue 07:00');
  assert.equal(u.formatWhen(at(26, 18), NOW), 'Sat 18:00');
  assert.equal(u.formatWhen(new Date(2027, 0, 3, 7).getTime(), NOW), '3 Jan 07:00');
  assert.equal(u.formatWhen(at(20, 7), NOW), '20 Dec 07:00');
});
