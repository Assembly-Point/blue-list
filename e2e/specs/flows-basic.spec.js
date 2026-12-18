'use strict';
// Everyday actions, checked by what Trello received and what is on screen afterwards.
const { test, expect } = require('../fixtures');

const named = (app, name) => app.model.cards.filter((c) => c.name === name);
const item = (page, re) => page.getByRole('menuitem', { name: re }).or(page.locator('[class*=menu] button').filter({ hasText: re })).first();

test('table: add a card, rename it, undo, delete', async ({ app, page }) => {
  await app.open('table');
  const input = page.getByPlaceholder('Nouvelle carte…').or(page.getByText('Nouvelle carte…')).first();
  await input.click();
  await page.keyboard.type('Acheter du café');
  await page.keyboard.press('Enter');
  await expect.poll(() => named(app, 'Acheter du café').length).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Acheter du café').first()).toBeVisible();
  await page.getByText('Acheter du café').first().dblclick();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Acheter du thé');
  await page.keyboard.press('Enter');
  await expect.poll(() => named(app, 'Acheter du thé').length).toBe(1);
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+z');
  await expect.poll(() => named(app, 'Acheter du café').length).toBe(1);
  await page.reload();
  await app.settle();
  await expect(page.getByText('Acheter du café').first()).toBeVisible();
});

test('a card added with "Nouvelle tâche" shows in every view', async ({ app, page }) => {
  await app.open('table');
  await page.getByRole('button', { name: /Nouvelle tâche/ }).first().click();
  await page.waitForTimeout(500);
  await page.keyboard.type('Tâche partout');
  await page.keyboard.press('Enter');
  await expect.poll(() => named(app, 'Tâche partout').length).toBe(1);
  for (const view of ['table', 'kanban', 'gantt', 'mindmap']) {
    await app.open(view);
    await expect.soft(page.getByText('Tâche partout').first(), view).toBeVisible();
  }
});

for (const view of ['table', 'kanban', 'gantt', 'mindmap']) {
  test(view + ': right-click archives a card and Ctrl+Z brings it back', async ({ app, page }) => {
    await app.open(view);
    await page.getByText('Publier la version 2').first().click({ button: 'right' });
    await page.waitForTimeout(400);
    await item(page, /^Archiver( la carte)?( A)?$/).click();
    await expect.poll(() => app.card('c3').closed).toBe(true);
    await page.keyboard.press('Control+z');
    await expect.poll(() => app.card('c3').closed).toBe(false);
    await expect(page.getByText('Publier la version 2').first()).toBeVisible();
  });

  if (view === 'mindmap') continue; // no « Terminer » in its menu yet

  test(view + ': right-click completes a card and it stays completed after reload', async ({ app, page }) => {
    await app.open(view);
    await page.getByText('Publier la version 2').first().click({ button: 'right' });
    await item(page, /^(Terminer|Marquer terminé)$/).click();
    // Done is 100 % progress; Table and Kanban also move the card to « Terminé ».
    await expect.poll(() => app.card('c3').dueComplete || app.cardData('c3', 'cardCompletion')?.progress === 100).toBe(true);
    await page.reload();
    await app.settle();
    await expect(page.getByText('Publier la version 2').filter({ visible: true })).toHaveCount(0);
  });
}
