// npm run sync: integrate origin/main, run checks, push main. Resumable: re-run the same command after any failure.
// Refuses on a dirty tree (files may belong to another session), never picks a conflict side, never forces.
import { spawnSync } from 'node:child_process';

const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32' && cmd === 'npm', ...opts });
const git = (...a) => run('git', a);
const fail = (msg) => { console.error(`\nSTOP: ${msg}\nRe-run: npm run sync`); process.exit(1); };

const branch = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.trim();
if (branch !== 'main') fail(`on "${branch}", not main. Merge into main first or use a PR.`);

// Turns on the handoff reminder in clones that have not set it up.
if (!git('config', 'core.hooksPath').stdout.trim()) git('config', 'core.hooksPath', '.githooks');

const dirty = git('status', '--porcelain').stdout.trim();
if (dirty) fail(`the tree has uncommitted files (commit your own by name; if they are not yours, work in a worktree):\n${dirty}`);

for (let attempt = 1; attempt <= 3; attempt++) {
  console.log(`\n[${attempt}/3] fetch + integrate origin/main`);
  if (git('fetch', 'origin').status) fail('git fetch failed (remote unreachable?).');
  if (git('merge', '--ff-only', 'origin/main').status) {
    const m = git('merge', 'origin/main');
    if (m.status) {
      const files = git('diff', '--name-only', '--diff-filter=U').stdout.trim();
      console.error(m.stdout, m.stderr);
      fail(`merge conflicts. Resolve each file on its merits (never a whole side), git add, commit, then re-run:\n${files}`);
    }
  }
  console.log('checks: npm run check');
  const c = run('npm', ['run', 'check'], { stdio: 'inherit', encoding: undefined });
  if (c.status) fail('npm run check failed.');
  const p = git('push', 'origin', 'main');
  if (!p.status) { console.error(p.stderr); console.log('Pushed main.', git('log', '-1', '--format=%h %s').stdout.trim()); process.exit(0); }
  console.log('push rejected, someone pushed first; retrying');
}
fail('push rejected 3 times.');
