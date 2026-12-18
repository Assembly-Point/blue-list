'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

const g = loadComponent('shared/task-focus.js');
const TF = g.TaskFocus;

function node(tag) {
  const n = {
    tag,
    className: '',
    textContent: '',
    children: [],
    parentNode: null,
    style: {},
    dataset: {},
    setAttribute() {},
    addEventListener() {},
    appendChild(c) { c.parentNode = n; n.children.push(c); return c; },
    removeChild(c) { n.children = n.children.filter((k) => k !== c); c.parentNode = null; },
    classList: { contains: (c) => n.className.split(' ').includes(c) },
  };
  return n;
}

function fakeDocument() {
  const body = node('body');
  return {
    body,
    createElement: node,
    addEventListener() {},
  };
}

function panels(doc) {
  return doc.body.children.filter((c) => c.classList.contains('tf-panel'));
}

test('Escape closes the panel, except when a menu on top already took it', () => {
  const doc = fakeDocument();
  const handlers = {};
  doc.addEventListener = (type, fn) => { handlers[type] = fn; };
  g.document = doc;
  TF.open({ cardId: 'c1', name: 'Une tâche' });
  assert.equal(panels(doc).length, 1);
  handlers.keydown({ key: 'Escape', target: doc.body, defaultPrevented: true });
  assert.equal(panels(doc).length, 1, 'a menu closed by this Escape keeps the panel open');
  handlers.keydown({ key: 'Escape', target: doc.body, defaultPrevented: false });
  assert.equal(panels(doc).length, 0);
});
