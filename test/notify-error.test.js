'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

loadComponent('work/notify-error.js');
const N = global.NotifyError;

test('a refused Gmail trial reads the status, the service reason and an action', () => {
  const out = N.explain({ error: 'test_failed', channel: 'Gmail', detail: 'Gmail a répondu 403', why: JSON.stringify({ error: { code: 403, message: 'Request had insufficient authentication scopes.' } }) });
  assert.equal(out.status, 403);
  assert.equal(out.reason, 'Request had insufficient authentication scopes.');
  assert.match(out.hint, /réactivez/);
  assert.equal(out.text, 'Gmail\nGmail a répondu 403\nRequest had insufficient authentication scopes.');
});

test('the hint follows the status and the language', () => {
  assert.match(N.explain({ detail: 'Telegram a répondu 429' }).hint, /Trop de demandes/);
  assert.match(N.explain({ detail: 'SendGrid a répondu 503' }, 'en').hint, /not available/);
  assert.match(N.explain({ detail: 'Telegram a répondu 400' }).hint, /refusé/);
  assert.match(N.explain({ detail: 'Failed to fetch' }).hint, /connexion/);
  assert.match(N.explain({}).hint, /Réessayez/);
});

test('plain text and odd bodies never throw', () => {
  assert.equal(N.reasonOf('  Bad   Request  '), 'Bad Request');
  assert.equal(N.reasonOf('{"description":"chat not found"}'), 'chat not found');
  assert.equal(N.reasonOf('{"errors":[{"message":"The from address does not match"}]}'), 'The from address does not match');
  assert.equal(N.reasonOf(null), '');
  assert.equal(N.reasonOf('x'.repeat(500)).length, 200);
  assert.equal(N.explain(null).text, '');
});
