'use strict';

const { describe, it, before } = require('node:test');
const assert = require('node:assert/strict');
const { loadComponent } = require('./helpers/load');

describe('DocsModel folders and nested documents', () => {
  let DM;
  before(() => {
    loadComponent('docs/docs-model.js');
    DM = global.DocsModel;
  });

  const docs = [
    { id: 'a', title: 'A', updatedAt: '3', size: 5 },
    { id: 'b', title: 'B', updatedAt: '2', size: 50 },
    { id: 'c', title: 'C', updatedAt: '1', size: 1 },
  ];

  function labels(rows) {
    return rows.map((r) => r.type + r.depth + (r.folder ? r.folder.name : r.doc.title)).join(',');
  }

  it('heals cycles, dangling parents and unknown folders when parsing', () => {
    const idx = DM.parseFolderIndex(
      JSON.stringify({
        folders: [
          { id: 'x', name: 'X', parent: 'y' },
          { id: 'y', name: 'Y', parent: 'x' },
        ],
        docs: { a: 'x', b: 'nope' },
        parents: { a: 'a', b: 'c' },
      })
    );
    assert.equal(idx.folders.filter((f) => f.parent).length, 1);
    assert.deepEqual(idx.docs, { a: 'x' });
    assert.deepEqual(idx.parents, { b: 'c' });
  });

  it('survives garbage input', () => {
    assert.deepEqual(DM.parseFolderIndex('not json'), DM.emptyIndex());
  });

  it('nests documents under their parent, only when the parent row is open', () => {
    const idx = DM.emptyIndex();
    idx.parents = { b: 'a' };
    assert.equal(labels(DM.folderRows(docs, idx, {}, '', 'name')), 'doc0A,doc0C');
    const open = DM.folderRows(docs, idx, { 'doc:a': 1 }, '', 'name');
    assert.equal(labels(open), 'doc0A,doc1B,doc0C');
    assert.equal(open[0].childCount, 1);
  });

  it('ignores a parent loop instead of hiding the documents', () => {
    const idx = DM.emptyIndex();
    idx.parents = { a: 'b', b: 'a' };
    assert.equal(DM.folderRows(docs, idx, {}, '', 'name').length, 3);
  });

  it('refuses to nest a document inside itself or its own descendant', () => {
    const idx = DM.emptyIndex();
    idx.parents = { b: 'a', c: 'b' };
    assert.ok(DM.isDocInside(idx, 'a', 'c'));
    assert.ok(DM.isDocInside(idx, 'a', 'a'));
    assert.ok(!DM.isDocInside(idx, 'c', 'a'));
  });

  it('counts nested documents in their folder and keeps matches visible while searching', () => {
    const idx = DM.emptyIndex();
    idx.folders = [{ id: 'f', name: 'F', parent: null }];
    idx.docs = { a: 'f' };
    idx.parents = { b: 'a' };
    const rows = DM.folderRows(docs, idx, { f: 1 }, '', 'name');
    assert.equal(rows[0].count, 2);
    assert.equal(labels(DM.folderRows(docs, idx, {}, 'B', 'name')), 'folder0F,doc1A,doc2B');
  });

  it('sorts by size and name', () => {
    const idx = DM.emptyIndex();
    const order = (s) => DM.folderRows(docs, idx, {}, '', s).map((r) => r.doc.id).join('');
    assert.equal(order('size'), 'bac');
    assert.equal(order('size-asc'), 'cab');
    assert.equal(order('name-desc'), 'cba');
    assert.equal(order('date'), 'abc');
  });

  it('a folder is its own document and does not also appear as a row', () => {
    const raw = DM.parseFolderIndex(JSON.stringify({
      folders: [
        { id: 'f', name: 'Notes', parent: null, doc: 'a' },
        { id: 'g', name: 'Autre', parent: null, doc: 'a' },
        { id: 'h', name: 'Sous', parent: 'f', doc: 'c' },
      ],
      parents: { b: 'a' },
    }));
    assert.equal(raw.folders[0].doc, 'a');
    assert.equal(raw.folders[1].doc, undefined);
    assert.equal(DM.folderByDoc(raw, 'a').id, 'f');
    const round = DM.parseFolderIndex(DM.packFolderIndex(raw));
    assert.equal(round.folders.find((f) => f.id === 'f').doc, 'a');
    const open = DM.folderRows(docs, raw, { f: 1, h: 1 }, '', 'name');
    assert.equal(labels(open), 'folder0Notes,folder1Sous,doc1B,folder0Autre');
    const notes = open.filter((r) => r.folder && r.folder.id === 'f')[0];
    assert.equal(notes.doc.id, 'a');
    assert.equal(notes.count, 1);
    assert.equal(notes.childCount, 2);
    assert.equal(open.filter((r) => r.folder && r.folder.id === 'h')[0].childCount, 0);
    assert.equal(open.filter((r) => r.folder && r.folder.id === 'h')[0].open, false);
    assert.equal(open.filter((r) => r.folder && r.folder.id === 'g')[0].childCount, 0);
    assert.equal(labels(DM.folderRows(docs, raw, {}, 'notes', 'name')), 'folder0Notes');
    assert.equal(labels(DM.folderRows(docs, raw, {}, 'sous', 'name')), 'folder0Notes,folder1Sous');
  });

  it('archiving a folder archives the document it is', () => {
    const idx = DM.emptyIndex();
    idx.folders = [{ id: 'f', name: 'Notes', parent: null, doc: 'a' }];
    idx.parents = { b: 'a' };
    DM.archiveFolderIn(idx, 'f', false);
    assert.equal(idx.archived.a, true);
    assert.equal(idx.docs.b, undefined);
    assert.equal(idx.parents.b, undefined);
    DM.restoreFolderIn(idx, 'f');
    assert.equal(idx.archived.a, undefined);
  });

  it('removing a folder moves its content up', () => {
    const idx = DM.emptyIndex();
    idx.folders = [
      { id: 'p', name: 'P', parent: null },
      { id: 'q', name: 'Q', parent: 'p' },
    ];
    idx.docs = { a: 'q' };
    DM.removeFolderFrom(idx, 'q');
    assert.deepEqual(idx.docs, { a: 'p' });
    DM.removeFolderFrom(idx, 'p');
    assert.deepEqual(idx.docs, {});
  });

  it('archives and restores documents and folders without deleting anything', () => {
    const idx = DM.emptyIndex();
    idx.folders.push({ id: 'p', name: 'P', parent: null }, { id: 'q', name: 'Q', parent: 'p' });
    idx.docs = { a: 'p', b: 'q' };
    idx.parents = { c: 'a' };
    const all = [...docs, { id: 'c', title: 'C2', updatedAt: '0', size: 1 }];
    DM.archiveDocIn(idx, 'a');
    assert.deepEqual(Object.keys(idx.archived).sort(), ['a', 'c']);
    assert.ok(!DM.folderRows(all, idx, { p: 1, q: 1 }, '', 'name').some((r) => r.doc && r.doc.id === 'a'));
    assert.ok(DM.folderRows(all, idx, { p: 1, q: 1 }, '', 'name', true).some((r) => r.doc && r.doc.id === 'a' && r.archived));
    DM.restoreDocIn(idx, 'a');
    assert.deepEqual(idx.archived, {});
    DM.archiveFolderIn(idx, 'p', true);
    assert.ok(idx.folders.every((f) => f.archived));
    assert.deepEqual(Object.keys(idx.archived).sort(), ['a', 'b', 'c']);
    const round = DM.parseFolderIndex(DM.packFolderIndex(idx));
    assert.ok(round.folders[0].archived && round.archived.b);
    DM.restoreFolderIn(idx, 'p');
    assert.deepEqual(idx.archived, {});
    DM.archiveFolderIn(idx, 'q', false);
    assert.equal(idx.docs.b, 'p');
    assert.ok(idx.folders.find((f) => f.id === 'q').archived);
  });

  it('manual order mixes folders and documents by rank, new items first', () => {
    const idx = DM.emptyIndex();
    idx.folders = [{ id: 'f', name: 'F', parent: null }];
    const keys = DM.childKeys(docs, idx, '', 'date', false);
    assert.deepEqual(keys, ['f', 'a', 'b', 'c']);
    DM.placeInOrder(idx, keys, 'f', 'c', true);
    DM.placeInOrder(idx, DM.childKeys(docs, idx, '', 'manual', false), 'c', 'a', false);
    const ids = (rows) => rows.map((r) => (r.folder ? r.folder.id : r.doc.id)).join('');
    assert.equal(ids(DM.folderRows(docs, idx, {}, '', 'manual')), 'cabf');
    const more = docs.concat([{ id: 'n', title: 'N', updatedAt: '9' }]);
    assert.equal(ids(DM.folderRows(more, idx, {}, '', 'manual')), 'ncabf');
    // another sort ignores the ranks
    assert.equal(ids(DM.folderRows(docs, idx, {}, '', 'name')), 'fabc');
  });

  it('childKeys lists one folder or one document level only', () => {
    const idx = DM.emptyIndex();
    idx.folders = [{ id: 'f', name: 'F', parent: null }, { id: 'g', name: 'G', parent: 'f' }];
    idx.docs = { a: 'f', b: 'g' };
    idx.parents = { c: 'a' };
    assert.deepEqual(DM.childKeys(docs, idx, 'f', 'name', false), ['g', 'a']);
    assert.deepEqual(DM.childKeys(docs, idx, 'doc:a', 'name', false), ['c']);
    assert.deepEqual(DM.childKeys(docs, idx, '', 'name', false), ['f']);
  });

  it('keeps the order and the section layout through pack and parse', () => {
    const idx = DM.emptyIndex();
    assert.ok(!/order|layout/.test(DM.packFolderIndex(idx)));
    idx.order = { a: 2, b: 0 };
    DM.moveSectionIn(idx, 'docs', -1);
    DM.renameSectionIn(idx, 'notes', '  Mes   idées ');
    const back = DM.parseFolderIndex(DM.packFolderIndex(idx));
    assert.deepEqual(back.order, { a: 2, b: 0 });
    assert.deepEqual(back.layout.order, ['tasks', 'docs', 'notes']);
    assert.equal(back.layout.names.notes, 'Mes idées');
    DM.renameSectionIn(back, 'notes', '');
    DM.moveSectionIn(back, 'tasks', -1);
    assert.equal(back.layout.names.notes, undefined);
    assert.deepEqual(back.layout.order, ['tasks', 'docs', 'notes']);
    back.filed = { a: true };
    assert.deepEqual(DM.parseFolderIndex(DM.packFolderIndex(back)).filed, { a: true });
    assert.deepEqual(DM.parseFolderIndex(JSON.stringify({ filed: { a: 1, b: true } })).filed, { b: true });
    const bad = DM.parseFolderIndex(JSON.stringify({ order: { a: 'x', b: 1 }, layout: { order: ['docs', 'zz', 'docs'] } }));
    assert.deepEqual(bad.order, { b: 1 });
    assert.deepEqual(bad.layout.order, ['docs', 'tasks', 'notes']);
  });

  it('undoes an archive on its own entries, leaving later edits to the index alone', () => {
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const idx = DM.emptyIndex();
    idx.folders.push({ id: 'f1', name: 'Dossier', parent: null });
    idx.docs.a = 'f1';
    const before = clone(idx);
    DM.archiveDocIn(idx, 'a');
    const archiveDiff = DM.diffIndex(before, idx);
    assert.deepEqual(archiveDiff.map((c) => c.k + ':' + c.id), ['archived:a']);
    // a later, unrelated edit: a move and a folder rename
    const mid = clone(idx);
    idx.docs.b = 'f1';
    idx.folders[0].name = 'Renommé';
    const laterDiff = DM.diffIndex(mid, idx);
    DM.applyIndexDiff(idx, archiveDiff, true);
    assert.equal(idx.archived.a, undefined);
    assert.equal(idx.docs.b, 'f1');
    assert.equal(idx.folders[0].name, 'Renommé');
    // redo, then undo the later edit alone
    DM.applyIndexDiff(idx, archiveDiff, false);
    assert.equal(idx.archived.a, true);
    DM.applyIndexDiff(idx, laterDiff, true);
    assert.equal(idx.archived.a, true);
    assert.equal(idx.folders[0].name, 'Dossier');
    assert.equal(idx.docs.b, undefined);
  });

  it('undoes a folder archive that moved its content up and a restore', () => {
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const idx = DM.emptyIndex();
    idx.folders.push({ id: 'p', name: 'P', parent: null }, { id: 'c', name: 'C', parent: 'p' });
    idx.docs.a = 'p';
    const before = clone(idx);
    DM.archiveFolderIn(idx, 'p', false);
    const diff = DM.diffIndex(before, idx);
    assert.equal(idx.folders.find((f) => f.id === 'p').archived, true);
    DM.applyIndexDiff(idx, diff, true);
    assert.deepEqual(idx, before);
  });
});
