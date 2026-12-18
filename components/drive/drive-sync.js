/*
 * Role: copies the imported Drive folders into documents (which Notes and Documents show) and keeps them
 * current. One way: Drive is the source; a document edited here and then changed in Drive is copied first.
 * Needs DriveModel, DocsModel, DocsTrello. Exposes window.DriveSync.
 */
(function (global) {
  'use strict';

  var FRESH_MS = 5 * 60 * 1000;

  function available() {
    return !!(global.__WORK__ && global.__WORK__.app === 'app');
  }

  function api(path, body) {
    var user = global.__WORK__ && global.__WORK__.user;
    var headers = user ? { 'x-account': encodeURIComponent(user.email) } : {};
    return global.fetch('/app/api/drive-import' + path, { method: body ? 'POST' : 'GET', headers: headers, credentials: 'same-origin', body: body ? JSON.stringify(body) : undefined })
      .then(function (res) {
        return res.json().then(function (data) {
          if (!res.ok) throw new Error(data.error || String(res.status));
          return data;
        });
      });
  }

  function status() {
    return api('').then(function (s) {
      s.registry = global.DriveModel.normalize(s.registry);
      return s;
    });
  }

  /** Mirrors the Drive folders as document folders and files each imported document in its own. */
  async function fileAway(t, registry, folders, placed) {
    var DM = global.DocsModel;
    await global.DocsTrello.updateFolderIndex(t, function (idx) {
      folders.forEach(function (f) {
        var id = registry.folders[f.id];
        if (id && DM.folderById(idx, id)) return;
        id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        idx.folders.push({ id: id, name: f.name.slice(0, 120), parent: (f.parent && registry.folders[f.parent]) || null });
        registry.folders[f.id] = id;
      });
      placed.forEach(function (p) {
        var folder = registry.folders[p.folder];
        if (folder) idx.docs[p.doc] = folder;
      });
    });
  }

  async function syncRoot(t, registry, rootId, docs, result, progress) {
    var DT = global.DocsTrello;
    var DM = global.DocsModel;
    var Model = global.DriveModel;
    var tree = await api('/tree?id=' + encodeURIComponent(rootId));
    var placed = [];
    var steps = Model.plan(tree.files, registry, docs);
    if (tree.truncated) result.truncated = true;
    for (var i = 0; i < steps.length; i++) {
      var step = steps[i];
      if (step.action === 'same' || step.action === 'deleted') continue;
      var file = step.file;
      if (progress) progress(i + 1, steps.length);
      try {
        var text = (await api('/content?id=' + encodeURIComponent(file.id))).text;
        var body = Model.toBody(file, text, DM.MAX_BODY - 200);
        var saved;
        if (step.action === 'create') {
          saved = await DT.createDoc(t, file.name, body);
          placed.push({ doc: saved.id, folder: file.folder });
        } else {
          var doc = await DT.loadDoc(t, step.known.doc);
          if (step.action === 'copy-update') await DT.createDoc(t, doc.title + ' (copie locale)', doc.body);
          doc.body = body;
          saved = await DT.saveDoc(t, doc, { force: true });
          saved.id = doc.id;
          if (doc.title !== file.name) await DT.renameDoc(t, doc.id, file.name);
        }
        registry.files[file.id] = { doc: saved.id, rev: saved.rev, modified: file.modified };
        result.changed++;
      } catch (e) {
        result.errors++; // tried again on the next pass
      }
    }
    var fresh = tree.folders.some(function (f) { return !registry.folders[f.id]; });
    if (fresh || placed.length) await fileAway(t, registry, tree.folders, placed);
  }

  async function pass(t, opts) {
    var result = { changed: 0, errors: 0, truncated: false };
    if (!available()) return result;
    var s = await status();
    var registry = s.registry;
    if (opts.add && registry.roots.indexOf(opts.add) < 0) registry.roots.push(opts.add);
    if (!s.connected || !registry.roots.length) return result;
    if (!opts.force && !opts.add && Date.now() - Date.parse(registry.syncedAt || 0) < FRESH_MS) return result;
    var docs = {};
    (await global.DocsTrello.listDocs(t)).forEach(function (d) { docs[d.id] = d; });
    for (var i = 0; i < registry.roots.length; i++) {
      try {
        await syncRoot(t, registry, registry.roots[i], docs, result, opts.progress);
      } catch (e) {
        if (opts.add === registry.roots[i]) {
          registry.roots.splice(i, 1);
          throw e;
        }
        result.errors++;
      }
      await api('/registry', registry); // kept after each folder, so a closed tab does not import twice
    }
    var listed = await global.DocsTrello.listDocs(t);
    await global.DocsTrello.ensureFolderDocs(t, listed);
    registry.syncedAt = new Date().toISOString();
    await api('/registry', registry);
    return result;
  }

  /** Imported files and the pages of their folders belong to the Drive page: Notes does not list them. */
  function hideFromNotes() {
    var DT = global.DocsTrello;
    if (!available() || !DT || DT.driveHidden) return;
    DT.driveHidden = true;
    var list = DT.listDocs;
    var registry = status().then(function (s) { return s.registry; }, function () { return null; });
    DT.listDocs = function (t) {
      return Promise.all([list(t), registry]).then(function (r) {
        var reg = r[1];
        if (!reg) return r[0];
        var hide = {};
        var mine = {};
        Object.keys(reg.files).forEach(function (k) { hide[reg.files[k].doc] = true; });
        Object.keys(reg.folders).forEach(function (k) { mine[reg.folders[k]] = true; });
        DT.getFolderIndex().folders.forEach(function (f) { if (mine[f.id] && f.doc) hide[f.doc] = true; });
        return r[0].filter(function (d) { return !hide[d.id]; });
      });
    };
  }

  /** One pass at a time, across the frames and tabs of this browser. */
  function run(t, opts) {
    var go = function () { return pass(t, opts || {}); };
    if (global.navigator && global.navigator.locks) return global.navigator.locks.request('drive-import', go);
    return go();
  }

  global.DriveSync = { run: run, status: status, api: api, available: available, hideFromNotes: hideFromNotes };
})(typeof window !== 'undefined' ? window : globalThis);
