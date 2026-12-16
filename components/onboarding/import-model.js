/*
 * Role: turns what the Onboarding imports (a pasted list, a CSV or TSV, a file, a Google Sheet) into the
 * plain outline the Triage Document reads (TriageDocModel.outlineRaw): one task per line, "# Projet" headings,
 * indented subtasks, an ISO date at the end of a line. Pure; files are read by import-files.js.
 *
 *   ImportModel.parseCsv(text, sep?)   -> [[cell]]
 *   ImportModel.rowsToText(rows)       -> outline
 *   ImportModel.tidy(text)             -> outline (pasted spreadsheet cells become tasks)
 *   ImportModel.sheetCsvUrl(link)      -> CSV address of a Google Sheet, or ''
 *   ImportModel.pdfLines, indentLines, isDateFormat, serialDate, columnOf: helpers of import-files.js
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

  /** Excel's built-in date formats, or a custom one naming a day or a year (outside quotes and [colours]). */
  function isDateFormat(id, code) {
    if ((id >= 14 && id <= 17) || id === 22) return true;
    return /[dy]/i.test(String(code || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''));
  }

  /** Excel counts days from 1899-12-30. */
  function serialDate(n) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000).toISOString().slice(0, 10);
  }

  /** "C7" -> 2: the column of a cell reference. */
  function columnOf(ref) {
    return /^[A-Z]*/.exec(ref)[0].split('').reduce(function (n, c) { return n * 26 + c.charCodeAt(0) - 64; }, 0) - 1;
  }

  /** The text pieces of one PDF page, joined into lines, each with its left edge. */
  function pdfLines(items) {
    var lines = [];
    var cur = null;
    (items || []).forEach(function (it) {
      var x = it.transform[4];
      var y = it.transform[5];
      if (!cur || Math.abs(y - cur.y) > 2) {
        cur = { x: null, y: y, text: '' };
        lines.push(cur);
      }
      if (cur.x === null && it.str.trim()) cur.x = x;
      cur.text += it.str;
    });
    return lines.filter(function (l) { return l.text.trim(); });
  }

  /** A left edge further right than the leftmost one becomes an indent, so it reads as a subtask. */
  function indentLines(lines) {
    var left = Math.min.apply(null, lines.map(function (l) { return l.x; }));
    return lines.map(function (l) {
      return '\t'.repeat(Math.min(3, Math.round((l.x - left) / 24))) + l.text.trim();
    }).join('\n');
  }

  var api = { parseCsv: parseCsv, rowsToText: rowsToText, tidy: tidy, sheetCsvUrl: sheetCsvUrl, isDateFormat: isDateFormat, serialDate: serialDate, columnOf: columnOf, pdfLines: pdfLines, indentLines: indentLines };
  global.ImportModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
