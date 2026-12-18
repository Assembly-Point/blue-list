const fs = require('fs');
const path = require('path');
const { commitToken } = require('./version-assets');
const { buildRoadmap } = require('./roadmap-build');

const root = path.join(__dirname, '..');
const target = path.join(root, 'build-info.json');
const changelog = path.join(root, 'CHANGELOG.md');

/**
 * Reads the `## AAAA-MM-JJ` sections of CHANGELOG.md, newest first.
 * Each `- ` line under a section becomes one item.
 */
function parseChangelog(text, limit = 10, lineTimes = {}) {
  const releases = [];
  let current = null;
  const lines = String(text || '').split(/\r?\n/);
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n];
    const heading = /^##\s+(\d{4}-\d{2}-\d{2})\b/.exec(line);
    if (heading) {
      current = { date: heading[1], items: [], times: [] };
      releases.push(current);
      continue;
    }
    const item = /^\s*-\s+(.+)$/.exec(line);
    if (item && current) {
      current.items.push(item[1].trim());
      current.times.push(lineTimes[n + 1] || '');
    }
  }
  // `times` (HH:MM per item, same order) only appears when git history gave at least one.
  releases.forEach((r) => { if (!r.times.some(Boolean)) delete r.times; });
  return releases.slice(0, limit);
}

const TIME_ZONE = 'America/Toronto';

/** Pure: the `author-time` lines of `git blame --line-porcelain` as { lineNumber: 'HH:MM' } in local time. */
function parseBlameTimes(porcelain, timeZone = TIME_ZONE) {
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const times = {};
  let lineNo = 0;
  for (const row of String(porcelain || '').split('\n')) {
    const head = /^[0-9a-f]{40} \d+ (\d+)/.exec(row);
    if (head) lineNo = Number(head[1]);
    const t = /^author-time (\d+)$/.exec(row);
    if (t && lineNo) times[lineNo] = fmt.format(new Date(Number(t[1]) * 1000));
  }
  return times;
}

/** Commit time of each CHANGELOG.md line, {} when git history is unavailable (the page then shows dates only). */
function changelogTimes() {
  try {
    const out = require('child_process').execSync('git blame --line-porcelain -- CHANGELOG.md', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 }).toString();
    return parseBlameTimes(out);
  } catch (e) {
    return {};
  }
}

const VERSION_BASE = '1.0';

/**
 * `MAJOR.MINOR.BUILD`: BUILD is the CI run number on GitHub, else the commit count of the local checkout.
 * Returns '' when neither is known, so the build never invents a number.
 */
function buildVersion(env, localCount) {
  const run = Number(env && env.GITHUB_RUN_NUMBER);
  const build = Number.isInteger(run) && run > 0 ? run : Number(localCount);
  return Number.isInteger(build) && build > 0 ? VERSION_BASE + '.' + build : '';
}

/** Link to the CI run that produced this build, '' outside CI. */
function runUrl(env) {
  if (!env || !env.GITHUB_RUN_ID || !env.GITHUB_REPOSITORY) return '';
  return (env.GITHUB_SERVER_URL || 'https://github.com') + '/' + env.GITHUB_REPOSITORY + '/actions/runs/' + env.GITHUB_RUN_ID;
}

function localCommitCount() {
  try {
    return Number(require('child_process').execSync('git rev-list --count HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim());
  } catch (e) {
    return 0;
  }
}

function stamp() {
  const builtAt = new Date().toISOString();
  const info = { builtAt };
  const version = buildVersion(process.env, process.env.GITHUB_RUN_NUMBER ? 0 : localCommitCount());
  if (version) info.version = version;
  const commit = commitToken(process.env.GITHUB_SHA || '');
  if (commit) info.commit = commit;
  const run = runUrl(process.env);
  if (run) info.runUrl = run;
  const text = fs.existsSync(changelog) ? fs.readFileSync(changelog, 'utf8') : '';
  info.releases = parseChangelog(text, 10, changelogTimes());
  fs.writeFileSync(target, JSON.stringify(info, null, 2) + '\n');
  const projects = buildRoadmap(path.join(root, 'handoffs'));
  fs.writeFileSync(path.join(root, 'roadmap.json'), JSON.stringify({ builtAt, projects }, null, 2) + '\n');
  console.log('Stamped build-info.json:', builtAt, '· releases:', info.releases.length);
}

if (require.main === module) stamp();

module.exports = { parseChangelog, parseBlameTimes, buildVersion, runUrl };
