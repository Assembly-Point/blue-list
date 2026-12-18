// Times an ask from the first tool call to the commit, and appends one line to handoffs/TIMING.md.
// Usage: node scripts/task-timer.js start   |   node scripts/task-timer.js stop "<what>" [askedAtISO]
const fs = require('fs');
const path = require('path');
const stamp = path.join(__dirname, '..', 'tmp', 'task-timer.json');
const log = path.join(__dirname, '..', 'handoffs', 'TIMING.md');
const [cmd, what, asked] = process.argv.slice(2);
if (cmd === 'start') {
  fs.mkdirSync(path.dirname(stamp), { recursive: true });
  fs.writeFileSync(stamp, JSON.stringify({ t0: Date.now() }));
  console.log('timer started');
} else if (cmd === 'stop') {
  const t0 = JSON.parse(fs.readFileSync(stamp, 'utf8')).t0;
  const work = Math.round((Date.now() - t0) / 1000);
  const wait = asked ? Math.round((t0 - Date.parse(asked)) / 1000) : null;
  const line = `${new Date().toISOString().slice(0, 16)} claude: ${what || 'task'}; first tool ${wait === null ? 'n/a' : wait + 's'} after the ask, work ${work}s\n`;
  if (!fs.existsSync(log)) fs.writeFileSync(log, '# Timing\nOne line per ask: wait before the first tool call, then work time. Look for the slow part.\n\n');
  fs.appendFileSync(log, line);
  console.log(line.trim());
} else console.log('usage: start | stop "<what>" [askedAtISO]');
