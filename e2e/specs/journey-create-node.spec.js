'use strict';
/* Parcours: a new card can be created from the empty canvas (right-click) or by releasing a link dragged from a pin. */
const { test, expect } = require('../fixtures');

async function emptySpot(page) {
  // a point of the canvas that no box or control covers
  return page.evaluate(() => {
    const map = document.querySelector('.jy-map');
    const r = map.getBoundingClientRect();
    for (let y = r.bottom - 40; y > r.top + 40; y -= 30) {
      for (let x = r.right - 60; x > r.left + 200; x -= 40) {
        const el = document.elementFromPoint(x, y);
        if (el && map.contains(el) && !el.closest('.jy-node, button, a, input, .gc-nodrag, [class*=zoom]')) return { x, y };
      }
    }
    return null;
  });
}

test('right-click on the empty canvas offers Créer un nœud and creates the card', async ({ app, page }) => {
  await app.open('journey');
  await page.waitForSelector('.jy-node');
  await page.waitForTimeout(800); // the view glides to fit the boxes first
  const spot = await emptySpot(page);
  expect(spot, 'an empty spot exists').not.toBeNull();
  await page.mouse.click(spot.x, spot.y, { button: 'right' });
  const item = page.getByRole('menuitem', { name: 'Créer un nœud' });
  await expect(item).toBeVisible();
  await page.screenshot({ path: 'tmp/journey-create-menu.png' });
  await item.click();
  await page.locator('.nc-title').fill('Nœud depuis le clic droit');
  await page.locator('.nc-title').press('Enter');
  await expect(page.locator('.jy-node', { hasText: 'Nœud depuis le clic droit' })).toBeVisible();
  await page.screenshot({ path: 'tmp/journey-create-done.png' });
});

test('releasing a dragged link on empty space creates a linked card there', async ({ app, page }) => {
  await app.open('journey');
  await page.waitForSelector('.jy-node .jy-pin');
  await page.waitForTimeout(800);
  const spot = await emptySpot(page);
  const box = page.locator('.jy-node:has(.jy-pin.is-right)').first();
  await box.hover();
  const pin = box.locator('.jy-pin.is-right');
  const pb = await pin.boundingBox();
  await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.mouse.down();
  await page.mouse.move(spot.x - 30, spot.y, { steps: 8 });
  await page.screenshot({ path: 'tmp/journey-drag-wire.png' });
  await page.mouse.move(spot.x, spot.y, { steps: 4 });
  await page.mouse.up();
  await page.locator('.nc-title').fill('Nœud depuis le glisser');
  await page.locator('.nc-title').press('Enter');
  await expect(page.locator('.jy-node', { hasText: 'Nœud depuis le glisser' })).toBeVisible();
  await page.screenshot({ path: 'tmp/journey-drag-done.png' });
});
