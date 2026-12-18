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
