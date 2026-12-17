'use strict';

// Google Drive import: what gets read from Google, how it becomes a document and what a second sync does.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');

require('../components/drive/drive-model.js');
const M = globalThis.DriveModel;
const load = () => import(pathToFileURL(path.join(__dirname, '..', 'workers', 'trello-sheet-sync', 'src', 'work', 'drive-import.js')).href);

const DOC = 'application/vnd.google-apps.document';
const SHEET = 'application/vnd.google-apps.spreadsheet';
const FOLDER = 'application/vnd.google-apps.folder';

test('a sheet becomes a table and a document loses its embedded pictures', () => {
  assert.equal(M.csvTable('a,b\r\n"x,1",2|3'), '| a | b |\n| --- | --- |\n| x,1 | 2/3 |');
  assert.equal(M.toBody({ mime: DOC, url: 'https://g/1' }, '# T\n\n![][image1]\n\n[image1]: <data:image/png;base64,AAAA>\n'), '[Ouvrir dans Google Docs](https://g/1)\n\n# T');
});

test('a long file is cut under the limit and says where the rest is', () => {
  const body = M.toBody({ mime: DOC, url: 'https://g/1' }, 'ligne\n'.repeat(5000), 1000);
  assert.ok(body.length <= 1000);
  assert.match(body, /la suite est dans Google Docs/);
});

test('the plan keeps local edits and local deletions', () => {
  const registry = M.normalize({ files: { a: { doc: '1', rev: 1, modified: 'm1' }, b: { doc: '2', rev: 1, modified: 'm1' }, c: { doc: '3', rev: 1, modified: 'm1' }, d: { doc: '4', rev: 1, modified: 'm1' } } });
  const files = [{ id: 'a', modified: 'm1' }, { id: 'b', modified: 'm2' }, { id: 'c', modified: 'm2' }, { id: 'd', modified: 'm1' }, { id: 'e', modified: 'm1' }];
  const docs = { 1: { rev: 1 }, 2: { rev: 1 }, 3: { rev: 4 } };
  assert.deepEqual(M.plan(files, registry, docs).map((s) => s.action), ['same', 'update', 'copy-update', 'deleted', 'create']);
});

test('a folder id is read from a Drive address', () => {
  assert.equal(M.folderIdFrom('https://drive.google.com/drive/u/0/folders/1AbCdEfGhIjKlMnOp?usp=sharing'), '1AbCdEfGhIjKlMnOp');
  assert.equal(M.folderIdFrom('nimporte quoi'), '');
});

const reply = (body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });

test('the tree of a folder lists sub-folders and their files', async () => {
  const { readTree } = await load();
  const fake = async (url) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/files/root1')) return reply({ id: 'root1', name: 'Projet', mimeType: FOLDER });
    const q = u.searchParams.get('q');
    if (q.startsWith("'root1'")) return reply({ files: [{ id: 'sub', name: 'Notes', mimeType: FOLDER }, { id: 'd1', name: 'Plan', mimeType: DOC, modifiedTime: 'm' }] });
    return reply({ files: [{ id: 's1', name: 'Budget', mimeType: SHEET, modifiedTime: 'm' }] });
  };
  const tree = await readTree('tok', 'root1', fake);
  assert.deepEqual(tree.folders.map((f) => [f.name, f.parent]), [['Projet', null], ['Notes', 'root1']]);
  assert.deepEqual(tree.files.map((f) => [f.name, f.folder]), [['Plan', 'root1'], ['Budget', 'sub']]);
});

test('routes: nothing is read before Google is connected, and disconnecting keeps a grant still in use', async () => {
  const { handleDriveImport } = await load();
  let connection = null;
  let revoked = 0;
  const store = {
    importConnection: () => connection,
    importRegistry: () => null,
    disconnectImport: () => { connection = null; },
    connection: () => ({ refreshToken: 'x' }),
    calendarConnection: () => null,
  };
  const call = (route, method = 'GET') => handleDriveImport(new Request('https://x.test/app/api' + route, { method }), {}, new URL('https://x.test/app/api' + route), store, route, true, async () => { revoked += 1; return reply({}); });
  assert.equal((await call('/drive-import/tree')).status, 409);
  assert.equal((await (await call('/drive-import')).json()).connected, false);
  connection = { refreshToken: 'r' };
  await call('/drive-import/disconnect', 'POST');
  assert.equal(connection, null);
  assert.equal(revoked, 0);
  assert.equal(await call('/other'), null);
});
