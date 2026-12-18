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

/** The docked panels in the page: there is at most one. */
function panels(doc) {
  return doc.body.children.filter((c) => c.classList.contains('tf-panel'));
}

test('an empty docked panel shows what the fill returns, and rebuilds when refreshed', () => {
  const doc = fakeDocument();
  g.document = doc;
  let label = 'Lundi';
  TF.dock('Cliquer une tâche', () => {
    const box = node('div');
    box.className = 'cal-dock';
    box.textContent = label;
    return box;
  });

  assert.equal(panels(doc).length, 1);
  assert.ok(panels(doc)[0].classList.contains('is-empty'));
  assert.equal(panels(doc)[0].children[0].textContent, 'Lundi');

  label = 'Mardi';
  TF.refreshDock();
  assert.equal(panels(doc).length, 1);
  assert.equal(panels(doc)[0].children[0].textContent, 'Mardi');
});

test('an open task takes the docked panel; closing it brings the fill back', () => {
  const doc = fakeDocument();
  g.document = doc;
  g.Isolation = undefined;
  g.CardQuick = { mount: () => ({ destroy() {} }) };
  TF.dock('Cliquer une tâche', () => {
    const box = node('div');
    box.textContent = 'Journée';
    return box;
  });

  TF.open({ t: {}, cardId: 'carte-1', name: 'Rapport' });
  assert.equal(TF.currentId(), 'carte-1');
  assert.equal(panels(doc).length, 1);
  assert.ok(!panels(doc)[0].classList.contains('is-empty'));

  TF.close();
  assert.equal(TF.currentId(), '');
  assert.equal(panels(doc).length, 1);
  assert.ok(panels(doc)[0].classList.contains('is-empty'));
  assert.equal(panels(doc)[0].children[0].textContent, 'Journée');
});

test('refreshing the dock leaves an open task alone', () => {
  const doc = fakeDocument();
  g.document = doc;
  g.CardQuick = { mount: () => ({ destroy() {} }) };
  TF.dock('Cliquer une tâche', () => null);

  TF.open({ t: {}, cardId: 'carte-2', name: 'Budget' });
  TF.refreshDock();
  assert.equal(TF.currentId(), 'carte-2');
  assert.equal(panels(doc).length, 1);
  assert.ok(!panels(doc)[0].classList.contains('is-empty'));
  TF.close();
});

test('without a fill the empty panel keeps the hint', () => {
  const doc = fakeDocument();
  g.document = doc;
  TF.dock('Cliquer une tâche');
  assert.equal(panels(doc)[0].children[0].className, 'tf-hint');
  assert.equal(panels(doc)[0].children[0].textContent, 'Cliquer une tâche');
});
