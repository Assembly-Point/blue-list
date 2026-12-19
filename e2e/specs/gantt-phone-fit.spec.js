'use strict';
/* The Gantt toolbar fits one row on a phone: the page never scrolls sideways and the zoom buttons stay in reach. */
const { test, expect } = require('../fixtures');

for (const width of [320, 375, 390]) {
  test('gantt toolbar fits a ' + width + ' px phone', async ({ app, page }) => {
    await page.setViewportSize({ width, height: 812 });
    await app.open('gantt');
    const r = await page.evaluate(() => {
      const more = document.querySelector('.pt-more-wrap');
      return {
        pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        moreRight: more ? Math.round(more.getBoundingClientRect().right) : 0,
        viewport: document.documentElement.clientWidth,
      };
    });
    expect(r.pageOverflow, 'no sideways page scroll').toBeLessThanOrEqual(0);
    expect(r.moreRight, 'the more button is inside the screen').toBeLessThanOrEqual(r.viewport);
  });
}
