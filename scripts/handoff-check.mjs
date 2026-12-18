// Reminder only, never blocks. Run by .githooks/pre-push; covers the whole unpushed range so one more commit settles it.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const missingHandoff = (files) => files.length > 0 && !files.some((f) => f.startsWith('handoffs/'));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const log = spawnSync('git', ['log', '--no-merges', '--name-only', '--format=', 'origin/main..HEAD'], { encoding: 'utf8' });
  if (missingHandoff((log.stdout || '').split('\n').filter(Boolean))) {
    console.error('\nREMINDER: nothing in handoffs/ for these commits. Add a handoff file (or one line in handoffs/LOG.md) and push it too (AGENTS.md section 5).\n');
  }
}
