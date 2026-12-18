'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('DevMode.formatReport', () => {
  const { DevMode } = loadComponent('profile/dev-mode.js');
  it('prints one "label: value" line per row and dashes for empty values', () => {
    const out = DevMode.formatReport([
      { label: 'ID du tableau', value: 'abc' },
      { label: 'Commit', value: '' },
    ]);
    assert.equal(out, 'ID du tableau: abc\nCommit: -');
  });
});

describe('UserProfile developerMode', () => {
  const { UserProfile } = loadComponent('profile/user-profile.js');
  it('is off by default and only true when explicitly set', () => {
    assert.equal(UserProfile.isDeveloperMode({}), false);
    assert.equal(UserProfile.isDeveloperMode({ developerMode: 'yes' }), false);
    assert.equal(UserProfile.normalizeProfile({ developerMode: true }).developerMode, true);
  });
});
