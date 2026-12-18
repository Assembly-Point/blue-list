/*
 * Role: pure model of the Drive import. Turns a Google file's exported text into a document body and decides
 * what a sync must do. The registry is { roots:[folderId], folders:{driveId: folderId}, files:{driveId:
 * {doc, rev, modified}}, syncedAt }. No DOM, no network. Exposes window.DriveModel.
 */
(function (global) {
  'use strict';

  var MAX_ROWS = 200;
  var LABELS = {
    'application/vnd.google-apps.document': 'Google Docs',
    'application/vnd.google-apps.spreadsheet': 'Google Sheets',
    'application/vnd.google-apps.presentation': 'Google Slides',
  };

  function emptyRegistry() {
    return { roots: [], folders: {}, files: {}, syncedAt: '' };
  }

  function normalize(reg) {
    var base = emptyRegistry();
    if (!reg || typeof reg !== 'object') return base;
    return {
      roots: Array.isArray(reg.roots) ? reg.roots.slice() : base.roots,
      folders: Object.assign({}, reg.folders),
      files: Object.assign({}, reg.files),
      syncedAt: reg.syncedAt || '',
    };
  }

  /** A folder id, from the id itself or from a Drive address. */
  function folderIdFrom(text) {
    var s = String(text || '').trim();
    var m = /\/folders\/([A-Za-z0-9_-]+)/.exec(s) || /[?&]id=([A-Za-z0-9_-]+)/.exec(s);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{15,}$/.test(s) ? s : '';
  }

  function parseCsv(text) {
    var rows = [];
    var row = [];
    var cell = '';
    var quoted = false;
    var s = String(text || '').replace(/\r\n?/g, '\n');
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (quoted) {
        if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function csvTable(text) {
    var rows = parseCsv(text).slice(0, MAX_ROWS);
    var width = rows.reduce(function (n, r) { return Math.max(n, r.length); }, 0);
    if (!width) return '';
    var line = function (r) {
      var cells = [];
      for (var i = 0; i < width; i++) cells.push(String(r[i] || '').replace(/\|/g, '/').replace(/\n/g, ' '));
      return '| ' + cells.join(' | ') + ' |';
    };
    var head = line(rows[0]);
    var rule = '|' + new Array(width + 1).join(' --- |');
    return [head, rule].concat(rows.slice(1).map(line)).join('\n');
  }

  /** Google's Markdown export carries pictures as huge data addresses: they do not fit in a document. */
  function cleanMarkdown(text) {
    return String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/^\[[^\]]+\]:\s*<?data:[^\n]*$/gm, '')
      .replace(/!\[[^\]]*\](\[[^\]]*\]|\(data:[^)]*\))/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /** The body of the document made for a file: a link back, then its text, cut to `max` characters. */
  function toBody(file, text, max) {
    var label = LABELS[file.mime] || 'Google Drive';
    var head = file.url ? '[Ouvrir dans ' + label + '](' + file.url + ')' : '';
    var content = file.mime === 'application/vnd.google-apps.spreadsheet' ? csvTable(text) : cleanMarkdown(text);
    var body = [head, content].filter(Boolean).join('\n\n');
    if (!max || body.length <= max) return body;
    var tail = '\n\n> [!note]\n> Trop long pour Blue List : la suite est dans ' + label + '.';
    var cut = body.slice(0, max - tail.length);
    var end = cut.lastIndexOf('\n');
    return (end > 0 ? cut.slice(0, end) : cut) + tail;
  }

  /**
   * What to do with each Drive file given the documents that exist ({id: {rev}}).
   * 'create' | 'update' | 'copy-update' (edited here and in Drive: keep a copy first) | 'same' | 'deleted'
   * (removed here, unchanged in Drive: stays removed).
   */
  function plan(files, registry, docs) {
    return files.map(function (file) {
      var known = registry.files[file.id];
      if (!known) return { file: file, action: 'create' };
      var doc = docs[known.doc];
      if (known.modified === file.modified) return { file: file, action: doc ? 'same' : 'deleted', known: known };
      if (!doc) return { file: file, action: 'create' };
      return { file: file, action: doc.rev !== known.rev ? 'copy-update' : 'update', known: known };
    });
  }

  global.DriveModel = { emptyRegistry: emptyRegistry, normalize: normalize, folderIdFrom: folderIdFrom, csvTable: csvTable, cleanMarkdown: cleanMarkdown, toBody: toBody, plan: plan };
})(typeof window !== 'undefined' ? window : globalThis);
