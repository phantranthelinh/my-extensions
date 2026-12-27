'use strict';
// node test-host/run.js [extensionFolder]
// Runs index.js inside a separate, throwaway VSCode instance.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const TIME_LIMIT_MS = 90000;
const CODE = process.env.VSCODE_EXE
  || path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'Microsoft VS Code', 'Code.exe');

const extensionPath = path.resolve(process.argv[2] || path.join(__dirname, '..'));

function childEnv(extra) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    // VSCode's own variables, and the ones that mark a process as running inside Claude Code.
    if (/^(ELECTRON_RUN_AS_NODE$|VSCODE_|CLAUDECODE$|CLAUDE_CODE_(ENTRYPOINT|SESSION|SSE_PORT|CHILD)|CLAUDE_AGENT_SDK)/i.test(key)) continue;
    env[key] = value;
  }
  return Object.assign(env, extra);
}

function killTree(pid) {
  spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' });
}

function printReport(reportPath) {
  let report;
  try {
    report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  } catch {
    console.log('No report was written: the tests did not start.');
    return false;
  }
  for (const c of report.checks) {
    console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? `\n        ${c.detail}` : ''}`);
  }
  console.log(`\nText:    ${report.text}`);
  console.log(`Tooltip: ${String(report.tooltip).replace(/\n/g, '\n         ')}`);
  return report.checks.length > 0 && report.checks.every((c) => c.ok);
}

async function main() {
  for (const file of [CODE, path.join(extensionPath, 'package.json')]) {
    if (!fs.existsSync(file)) throw new Error(`Not found: ${file}`);
  }

  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'cub-host-'));
  const userData = path.join(temp, 'user-data');
  const extensions = path.join(temp, 'extensions');
  const reportPath = path.join(temp, 'report.json');
  fs.mkdirSync(userData);
  fs.mkdirSync(extensions);

  const args = [
    `--extensionDevelopmentPath=${extensionPath}`,
    `--extensionTestsPath=${path.join(__dirname, 'index.js')}`,
    `--user-data-dir=${userData}`,
    `--extensions-dir=${extensions}`,
    '--disable-workspace-trust',
    '--skip-welcome',
    '--skip-release-notes',
    '--disable-updates',
    '--new-window',
  ];
  const env = childEnv({
    HOST_TEST_REPORT: reportPath,
    HOST_TEST_STORAGE: path.join(userData, 'User', 'globalStorage', 'alex-phan.claude-usage-bar'),
  });

  const started = Date.now();
  let timedOut = false;
  let output = '';
  const code = await new Promise((resolve) => {
    const child = spawn(CODE, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    const keep = (chunk) => { output = (output + chunk).slice(-4000); };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const stop = () => { if (child.pid) killTree(child.pid); };
    const interrupted = () => { stop(); process.exitCode = 1; };
    process.once('SIGINT', interrupted);
    const timer = setTimeout(() => { timedOut = true; stop(); }, TIME_LIMIT_MS);
    const done = (result) => {
      clearTimeout(timer);
      process.removeListener('SIGINT', interrupted);
      resolve(result);
    };
    child.once('error', (err) => { output += err.message; done(1); });
    // 'exit', not 'close': a leftover grandchild can hold the pipes open.
    child.once('exit', (exitCode) => {
      setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
        done(exitCode);
      }, 500);
    });
  });

  const passed = printReport(reportPath) && code === 0 && !timedOut;
  if (timedOut) console.log(`\nStopped after ${TIME_LIMIT_MS / 1000}s time limit.`);
  if (!passed && output.trim()) console.log(`\nVSCode output (tail):\n${output.trim()}`);
  console.log(`\n${passed ? 'PASSED' : 'FAILED'} (VSCode exit code ${code}, ${((Date.now() - started) / 1000).toFixed(1)}s)`);

  try {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
  } catch (err) {
    console.warn(`Warning: could not delete ${temp}: ${err.message}`);
  }
  process.exitCode = passed ? 0 : 1;
}

main().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
