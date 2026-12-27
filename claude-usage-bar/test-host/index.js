'use strict';
// Runs inside a real VSCode (--extensionTestsPath). Started by run.js.
const fs = require('fs');
const path = require('path');
const vscode = require('vscode');

const ID = 'local.claude-usage-bar';
const COMMAND = 'claudeUsageBar.refresh';
const SHAPE = /^(?:\$\([\w~-]+\) )*(?:S \d+(?:\.\d)?% · )?D (?:\d+(?:\.\d)?%|–) · W (?:\d+(?:\.\d)?%|–)$/;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function withTimeout(promise, ms, what) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} did not finish within ${ms / 1000}s`)), ms);
  });
  return Promise.race([Promise.resolve(promise), limit]).finally(() => clearTimeout(timer));
}

async function run() {
  const report = { checks: [], text: null, tooltip: null };
  let api;

  const save = () => {
    if (api && api.getText) {
      report.text = api.getText();
      report.tooltip = api.getTooltip();
    }
    if (process.env.HOST_TEST_REPORT) {
      fs.writeFileSync(process.env.HOST_TEST_REPORT, JSON.stringify(report, null, 2));
    }
  };

  // fn returns a detail string when the check passes and throws when it fails.
  const check = async (name, fn) => {
    let ok = true;
    let detail;
    try {
      detail = await fn();
    } catch (err) {
      ok = false;
      detail = err && err.message ? err.message : String(err);
    }
    report.checks.push({ name, ok, detail: detail || '' });
    save();
    return ok;
  };

  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };

  const storage = process.env.HOST_TEST_STORAGE;
  const lockPath = () => path.join(storage, 'refresh.lock');
  const spinning = () => api.getText().includes('~spin');

  const activated = await check('extension is found and activates', async () => {
    const extension = vscode.extensions.getExtension(ID);
    assert(extension, `extension ${ID} not found`);
    api = await withTimeout(extension.activate(), 20000, 'activate()');
    assert(api, 'activate() returned nothing');
    for (const key of ['refresh', 'getUsage', 'getStatus', 'getText', 'getTooltip']) {
      assert(typeof api[key] === 'function', `activate() returned no ${key}()`);
    }
    return 'activated';
  });

  if (activated) {
    // A refresh started by activation would make a click return early, so let it end first.
    await check('startup settles (no refresh left running)', async () => {
      const started = Date.now();
      await sleep(1500);
      while (spinning() || (storage && fs.existsSync(lockPath()))) {
        assert(Date.now() - started < 40000, `still busy after 40s, text: ${api.getText()}`);
        await sleep(250);
      }
      return `idle after ${Date.now() - started} ms`;
    });

    await check('status text has the expected shape and a W figure', async () => {
      const text = api.getText();
      assert(SHAPE.test(text), `unexpected text: ${JSON.stringify(text)}`);
      if (/W –$/.test(text)) {
        const usage = api.getUsage();
        const week = usage && usage.week;
        assert(week && week.resetsAt !== null && week.resetsAt <= Date.now(),
          `"W –" although the week has not just reset: ${JSON.stringify(week)}`);
      }
      return text;
    });

    await check(`command ${COMMAND} is registered`, async () => {
      const commands = await vscode.commands.getCommands(true);
      assert(commands.includes(COMMAND), 'command not registered');
      return 'registered';
    });

    const before = api.getUsage();
    const beforeAt = before ? before.fetchedAt : null;
    const beforeWasRecent = beforeAt !== null && Date.now() - beforeAt < 120000;
    let elapsed = null;

    await check(`running ${COMMAND} completes`, async () => {
      const started = Date.now();
      await withTimeout(vscode.commands.executeCommand(COMMAND), 45000, COMMAND);
      // In case the command does not return the refresh promise.
      await sleep(250);
      while (spinning() && Date.now() - started < 45000) await sleep(100);
      elapsed = Date.now() - started;
      return `${elapsed} ms`;
    });

    await check('refresh moved fetchedAt forward', async () => {
      const after = api.getUsage();
      assert(after && Number.isFinite(after.fetchedAt), 'getUsage() has no fetchedAt');
      const detail = `before ${beforeAt}, after ${after.fetchedAt}`;
      if (beforeAt !== null) {
        assert(beforeWasRecent ? after.fetchedAt >= beforeAt : after.fetchedAt > beforeAt, detail);
      }
      return detail;
    });

    await check('status is not off and has no error', async () => {
      const status = api.getStatus();
      assert(status, 'getStatus() returned nothing');
      assert(status.off !== true && !status.error, JSON.stringify(status));
      return JSON.stringify(status);
    });

    await check('refresh took under 30s', async () => {
      assert(elapsed !== null, 'refresh did not complete');
      assert(elapsed < 30000, `${elapsed} ms`);
      return `${elapsed} ms`;
    });

    await check('spinner is gone', async () => {
      assert(!spinning(), `text: ${api.getText()}`);
      return api.getText();
    });

    await check('storage files parse and refresh.lock is gone', async () => {
      assert(storage, 'HOST_TEST_STORAGE is not set');
      for (const name of ['daily.json', 'refresh.json']) {
        const value = JSON.parse(fs.readFileSync(path.join(storage, name), 'utf8'));
        assert(value && typeof value === 'object', `${name} is not an object`);
      }
      assert(!fs.existsSync(lockPath()), 'refresh.lock is still there');
      return 'daily.json and refresh.json parse, no lock';
    });
  }

  save();
  const failed = report.checks.filter((c) => !c.ok);
  if (failed.length) throw new Error(`Failed checks: ${failed.map((c) => c.name).join('; ')}`);
}

module.exports = { run };
