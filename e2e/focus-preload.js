'use strict';
/*
 * Hand-run check (it needs the demo build, not the fake Trello): while the other views preload in hidden
 * frames, the visible view keeps focus and no typed letter is lost.
 *   NO_MINIFY=1 node scripts/build-demo.js; PORT=4190 node scripts/build-demo.js --serve-only
 *   DEMO=http://localhost:4190/demo node e2e/focus-preload.js [view ...]
 */
const { chromium } = require('@playwright/test');

const BASE = process.env.DEMO || 'http://localhost:4190/demo';
const VIEWS = ['dashboard', 'gantt', 'table', 'kanban', 'mindmap', 'journey', 'calendar', 'docs', 'drive', 'notes', 'performance', 'console', 'history', 'statistics', 'automations'];
const TEXT = 'abcdefghijklmnopqrstuvwxyz'.repeat(1).slice(0, 24);

async function run(browser, view, mode) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'fr-CA' });
  const page = await ctx.newPage();
  const problems = [];
  try {
    await page.goto(BASE + '/');
    await page.waitForURL(/dashboard/, { timeout: 40000 });
    await page.goto(`${BASE}/${view}`);
    await page.waitForLoadState('load');
    await page.waitForTimeout(1200);
    let field = null;
    if (mode === 'field') {
      field = page.locator('input:not([type]), input[type=text], input[type=search], textarea').filter({ visible: true }).first();
      if (!(await field.count())) return { view, mode, skipped: 'no text field' };
      await field.click();
      await field.evaluate((el) => { window.__target = el; });
    }
    const typed = [];
    const t0 = Date.now();
    let i = 0;
    while (Date.now() - t0 < 6000) {
      const ch = TEXT[i++ % TEXT.length];
      await page.keyboard.type(ch);
      typed.push(ch);
      const a = await page.evaluate(() => { const e = document.activeElement; return { tag: e.tagName, same: !window.__target || e === window.__target || (!window.__target.isConnected && /INPUT|TEXTAREA/.test(e.tagName)) }; });
      if (a.tag === 'IFRAME') problems.push('focus moved to a frame after ' + typed.length + ' letters');
      if (mode === 'field' && !a.same) problems.push('active element changed after ' + typed.length + ' letters');
      await page.waitForTimeout(150);
    }
    if (mode === 'field') {
      const value = await page.evaluate(() => document.activeElement.value || '');
      if (!value.endsWith(typed.join(''))) console.log('  value=' + JSON.stringify(value) + ' typed=' + typed.join('')); if (!value.endsWith(typed.join(''))) problems.push('letters lost: typed ' + typed.length + ', field has ' + value.length);
    }
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(400);
    const k = await page.evaluate(() => document.activeElement.tagName);
    if (!/^(INPUT|TEXTAREA)$/.test(k)) problems.push('Ctrl+K did not reach a search field (' + k + ')');
    const frames = await page.evaluate(() => document.querySelectorAll('iframe.vs-frame').length);
    return { view, mode, problems, frames };
  } finally { await ctx.close(); }
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL || 'msedge', headless: true });
  let bad = 0;
  try {
    for (const view of process.argv.length > 2 ? process.argv.slice(2) : VIEWS) {
      for (const mode of ['field', 'body']) {
        const r = await run(browser, view, mode);
        const failed = r.problems && r.problems.length;
        if (failed) bad++;
        console.log((failed ? 'FAIL ' : 'ok   ') + view + ' ' + mode + (r.skipped ? ' (' + r.skipped + ')' : '') + (failed ? ' ' + r.problems.slice(0, 3).join('; ') : ' frames=' + r.frames));
      }
    }
  } finally { await browser.close(); }
  process.exit(bad ? 1 : 0);
})();
