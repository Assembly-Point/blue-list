#!/usr/bin/env node
'use strict';
// Overnight command center: a small CLI for the improvement loop. Never touches app code.
// Usage: node .overnight/tools/cc.js <status|check|queue|note|stalled> [args]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const OVERNIGHT = path.join(ROOT, '.overnight');
const QUEUE = path.join(OVERNIGHT, 'queue.json');
const NOTES = path.join(OVERNIGHT, 'INEFFICIENCIES.md');
const BRANCH = 'claude/project-thread-fd804m';

function sh(cmd, args) {
  try {
    return execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    return ((e.stdout || '') + (e.stderr || '')).trim() || `(${cmd} failed)`;
  }
}

function readQueue() {
  if (!fs.existsSync(QUEUE)) return [];
  return JSON.parse(fs.readFileSync(QUEUE, 'utf8'));
}

function writeQueue(items) {
  fs.writeFileSync(QUEUE, JSON.stringify(items, null, 2) + '\n');
}

const commands = {
  status() {
    const head = sh('git', ['rev-parse', '--short', 'HEAD']);
    const branch = sh('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
    const dirty = sh('git', ['status', '--porcelain']).split('\n').filter(Boolean);
    const last = sh('git', ['log', '-1', '--format=%h %ci %s']);
    console.log(`branch: ${branch} (expected ${BRANCH})`);
    console.log(`head:   ${head}`);
    console.log(`last:   ${last}`);
    console.log(`dirty:  ${dirty.length} file(s)`);
    dirty.slice(0, 10).forEach((l) => console.log('  ' + l));
    const open = readQueue().filter((q) => q.status !== 'done');
    console.log(`queue:  ${open.length} open`);
  },

  check() {
    const structure = sh('npm', ['run', '--silent', 'check']);
    console.log(structure.split('\n').slice(-1)[0]);
    const unit = sh('node', ['scripts/run-tests.js', '--unit']);
    const summary = unit.split('\n').filter((l) => /^# (tests|pass|fail|skipped)\b/.test(l));
    console.log(summary.join('\n') || unit.split('\n').slice(-5).join('\n'));
  },

  queue(sub, ...rest) {
    const items = readQueue();
    if (!sub || sub === 'list') {
      if (!items.length) return console.log('queue empty');
      items.forEach((q) => console.log(`${q.id}  [${q.status}]  ${q.title}`));
      return;
    }
    if (sub === 'add') {
      const title = rest.join(' ').trim();
      if (!title) throw new Error('usage: queue add <title>');
      const id = items.length ? Math.max(...items.map((q) => q.id)) + 1 : 1;
      items.push({ id, title, status: 'open', added: new Date().toISOString() });
      writeQueue(items);
      return console.log(`added #${id}`);
    }
    if (sub === 'done') {
      const id = Number(rest[0]);
      const item = items.find((q) => q.id === id);
      if (!item) throw new Error(`no queue item #${id}`);
      item.status = 'done';
      item.done = new Date().toISOString();
      writeQueue(items);
      return console.log(`done #${id}`);
    }
    throw new Error('usage: queue [list|add <title>|done <id>]');
  },

  note(...rest) {
    const text = rest.join(' ').trim();
    if (!text) throw new Error('usage: note <inefficiency or improvement idea>');
    const line = `- ${new Date().toISOString().slice(0, 16)} ${text}\n`;
    fs.appendFileSync(NOTES, line);
    console.log('noted');
  },

  // Open queue items older than 6 hours count as stalled: the loop should look at them.
  stalled() {
    const cutoff = Date.now() - 6 * 3600 * 1000;
    const stale = readQueue().filter((q) => q.status !== 'done' && Date.parse(q.added) < cutoff);
    if (!stale.length) return console.log('nothing stalled');
    stale.forEach((q) => console.log(`#${q.id} open since ${q.added}: ${q.title}`));
  },
};

const [cmd, ...args] = process.argv.slice(2);
if (!commands[cmd]) {
  console.log('usage: node .overnight/tools/cc.js <status|check|queue|note|stalled>');
  process.exit(cmd ? 1 : 0);
}
try {
  commands[cmd](...args);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
