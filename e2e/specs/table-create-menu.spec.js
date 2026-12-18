'use strict';
// Right-click in the Table offers "Nouvelle tâche" and "Nouvelle sous-tâche"; what is typed is saved on the card.
const { test, expect } = require('../fixtures');

const item = (page, re) => page.getByRole('menuitem', { name: re }).or(page.locator('[class*=menu] button').filter({ hasText: re })).first();

test('table: right-click a card adds a subtask to it', async ({ app, page }) => {
  await app.open('table');
  await page.getByText('Publier la version 2').first().click({ button: 'right' });
  await item(page, /^Nouvelle sous-tâche$/).click();
  await expect(page.locator('#tbAddSub')).toBeFocused();
  await page.keyboard.type('Relire les notes');
  await page.keyboard.press('Enter');
  await expect.poll(() => (app.cardData('c3', 'cardCompletion')?.items || []).map((i) => i.text)).toContain('Relire les notes');
  await page.keyboard.type('Envoyer le courriel');
  await page.keyboard.press('Enter');
  await expect.poll(() => (app.cardData('c3', 'cardCompletion')?.items || []).map((i) => i.text)).toContain('Envoyer le courriel');
  await expect(page.getByText('Relire les notes').first()).toBeVisible();
});

test('table: right-click the add row offers a new task', async ({ app, page }) => {
  await app.open('table');
  await page.locator('#tbAdd').click({ button: 'right' });
  await item(page, /^Nouvelle tâche$/).click();
  await expect(page.locator('#tbAdd')).toBeFocused();
  await page.keyboard.type('Tâche du menu');
  await page.keyboard.press('Enter');
  await expect.poll(() => app.model.cards.filter((c) => c.name === 'Tâche du menu').length).toBe(1);
});
