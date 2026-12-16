/*
 * Role: turns what the Onboarding imports (a pasted list, a CSV or TSV, a Word document, a Google Sheet) into the
 * plain outline the Triage Document reads (TriageDocModel.outlineRaw): one task per line, "# Projet" headings,
 * indented subtasks, an ISO date at the end of a line. Pure except readDocx, which needs DOMParser.
 *
 *   ImportModel.parseCsv(text, sep?)   -> [[cell]]
 *   ImportModel.rowsToText(rows)       -> outline
 *   ImportModel.tidy(text)             -> outline (pasted spreadsheet cells become tasks)
 *   ImportModel.sheetCsvUrl(link)      -> CSV address of a Google Sheet, or ''
 *   ImportModel.readFile(file)         -> Promise<outline>
 */
(function (global) {
  'use strict';

  var TITLE_RE = /^(titre|title|nom|name|tâche|tache|task|carte|card|item|élément|element|quoi)\b/i;
  var DATE_RE = /^(échéance|echeance|date|due|deadline|pour le)\b/i;
  var PROJECT_RE = /^(projet|project)\b/i;

  /** The separator that the first line uses most: tab, semicolon (French Excel) or comma. */
  function separatorOf(text) {
    var first = String(text).split('\n')[0] || '';
    return ['\t', ';', ','].reduce(function (best, sep) {
      return first.split(sep).length > first.split(best).length ? sep : best;
    }, ',');
  }

  function parseCsv(text, sep) {
    var src = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    var s = sep || separatorOf(src);
    var rows = [];
    var row = [];
    var cell = '';
    var quoted = false;
    for (var i = 0; i < src.length; i++) {
      var c = src.charAt(i);
      if (quoted) {
        if (c !== '"') cell += c;
        else if (src.charAt(i + 1) === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (c === '"' && !cell) quoted = true;
      else if (c === s) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function isoDate(v) {
    var s = String(v || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    var m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(s);
    // Day first (Québec French), unless only the month-first reading is possible.
    if (!m) return '';
    var day = +m[1];
    var month = +m[2];
    if (month > 12) { day = +m[2]; month = +m[1]; }
    if (month > 12 || day > 31) return '';
    return m[3] + '-' + (month < 10 ? '0' : '') + month + '-' + (day < 10 ? '0' : '') + day;
  }

  function one(v) {
    return String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  }

  /** A header row names its columns; without one, the first column is the title. */
  function rowsToText(rows) {
    var filled = (rows || []).filter(function (r) { return r.some(function (c) { return one(c); }); });
    if (!filled.length) return '';
    var head = filled[0].map(one);
    var col = function (re) {
      for (var i = 0; i < head.length; i++) if (re.test(head[i])) return i;
      return -1;
    };
    var title = col(TITLE_RE);
    var date = col(DATE_RE);
    var project = col(PROJECT_RE);
    var hasHead = title >= 0 || date >= 0 || project >= 0;
    if (title < 0) title = head.findIndex(function (h, i) { return i !== date && i !== project; });
    var loose = [];
    var groups = new Map();
    filled.slice(hasHead ? 1 : 0).forEach(function (r) {
      var name = one(r[title]);
      if (!name) return;
      var due = date >= 0 ? isoDate(r[date]) : '';
      var line = due ? name + ' ' + due : name;
      var p = project >= 0 ? one(r[project]) : '';
      if (!p) return loose.push(line);
      if (!groups.has(p)) groups.set(p, []);
      groups.get(p).push(line);
    });
    var out = loose;
    groups.forEach(function (lines, name) {
      if (out.length) out.push('');
      out.push('# ' + name);
      Array.prototype.push.apply(out, lines);
    });
    return out.join('\n');
  }

  /** Cells copied from a spreadsheet: every line holds a tab after its first word (an indent does not count). */
  function tidy(text) {
    var src = String(text || '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
    var lines = src.split('\n').filter(function (l) { return l.trim(); });
    var table = lines.length > 1 && lines.every(function (l) { return /^[^\t]*\S[^\t]*\t/.test(l); });
    return table ? rowsToText(parseCsv(src, '\t')) : src;
  }

  function sheetCsvUrl(link) {
    var id = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]{20,})/.exec(String(link || '').trim());
    if (!id) return '';
    var gid = /[#&?]gid=(\d+)/.exec(link);
    return 'https://docs.google.com/spreadsheets/d/' + id[1] + '/gviz/tq?tqx=out:csv' + (gid ? '&gid=' + gid[1] : '');
  }

  /** The bytes of one file of a zip (a .docx is one), found through the central directory. */
  async function unzipEntry(buffer, wanted) {
    var view = new DataView(buffer);
    var end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('not a zip');
    var at = view.getUint32(end + 16, true);
    for (var n = view.getUint16(end + 10, true); n > 0; n--) {
      var method = view.getUint16(at + 10, true);
      var size = view.getUint32(at + 20, true);
      var nameLen = view.getUint16(at + 28, true);
      var local = view.getUint32(at + 42, true);
      var name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLen));
      if (name === wanted) {
        var start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        var bytes = new Uint8Array(buffer, start, size);
        if (!method) return new TextDecoder().decode(bytes);
        var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Response(stream).text();
      }
      at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    throw new Error('entry not found');
  }

  /** One line per paragraph; a list level becomes an indent, so it reads as a subtask. */
  async function readDocx(file) {
    var xml = await unzipEntry(await file.arrayBuffer(), 'word/document.xml');
    var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    var doc = new global.DOMParser().parseFromString(xml, 'application/xml');
    return Array.from(doc.getElementsByTagNameNS(W, 'p')).map(function (p) {
      var level = p.getElementsByTagNameNS(W, 'ilvl')[0];
      var text = Array.from(p.getElementsByTagNameNS(W, 't')).map(function (t) { return t.textContent; }).join('');
      return (level ? '\t'.repeat(Number(level.getAttributeNS(W, 'val')) || 0) : '') + text;
    }).join('\n').trim();
  }

  async function readFile(file) {
    if (/\.docx$/i.test(file.name)) return readDocx(file);
    var text = await file.text();
    if (/\.(csv|tsv)$/i.test(file.name)) return rowsToText(parseCsv(text));
    return tidy(text);
  }

  var api = { parseCsv: parseCsv, rowsToText: rowsToText, tidy: tidy, sheetCsvUrl: sheetCsvUrl, readFile: readFile };
  global.ImportModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
