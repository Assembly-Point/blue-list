'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const About = require('../components/about/about-page.js');

test('the section comes from ?section=, the changelog by default', () => {
  assert.equal(About.readSection('?section=roadmap'), 'roadmap');
  assert.equal(About.readSection('?section=status'), 'status');
  assert.equal(About.readSection('?section=nope'), 'changelog');
  assert.equal(About.readSection(''), 'changelog');
});

test('opening another section drops the roadmap state but keeps everything else', () => {
  assert.equal(About.writeSearch('?section=roadmap&tab=projects&sort=new&board=abc', 'status'), '?section=status&board=abc');
  assert.equal(About.writeSearch('?section=changelog', 'roadmap'), '?section=roadmap');
});

const C = require('../components/about/about-changelog.js');
const releases = [
  { date: '2026-12-18', items: ['Tableau : tri gardé', 'Entités : suppression annulable'], times: ['10:00', '11:00'] },
  { date: '2026-12-17', items: ['Calendrier : jour'] },
];

test('the changelog search matches every word, ignoring case and accents, keeping each line time', () => {
  const out = C.filterReleases(releases, 'ENTITES annulable');
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].items, ['Entités : suppression annulable']);
  assert.deepEqual(out[0].times, ['11:00']);
  assert.equal(C.filterReleases(releases, 'zzz').length, 0);
  assert.equal(C.filterReleases(releases, '  ').length, 2);
  assert.equal(C.filterReleases(releases, '2026-12-17')[0].date, '2026-12-17');
});

test('only the days after the last one seen are new, and nothing is new on a first visit', () => {
  assert.deepEqual(C.unseenDates(releases, '2026-12-17'), ['2026-12-18']);
  assert.deepEqual(C.unseenDates(releases, ''), []);
  assert.deepEqual(C.unseenDates(releases, '2026-12-18'), []);
});

test('the search key leaves the address when another section opens', () => {
  assert.equal(About.writeSearch('?section=changelog&find=tri', 'status'), '?section=status');
  assert.equal(About.writeSearch('?section=status', 'changelog'), '?section=changelog');
});
