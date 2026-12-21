/* REST / OAuth settings for auto-sort (optional). The key, product name and author come from PriorityBrand
 * (components/shared/brand.js), which gets them from blue-list.config.json (`npm run configure`). */
(function (global) {
  'use strict';

  var brand = global.PriorityBrand || {};

  global.PriorityRestConfig = {
    appKey: brand.trelloAppKey || '',
    appName: brand.appName || 'Blue List',
    appAuthor: brand.appAuthor || 'AldeRoberge',
    autoSortDebounceMs: 400,
  };
})(typeof window !== 'undefined' ? window : this);
