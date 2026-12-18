/*
 * Role: reads the files the Onboarding imports (Word, Excel, PDF, text, CSV) into the outline of ImportModel.
 * A .docx and an .xlsx are zips read here; a PDF is read by pdf.js, loaded only when one is picked.
 *
 *   ImportFiles.readFile(file) -> Promise<outline>
 */
(function (global) {
  'use strict';

  var PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';

  function M() {
    return global.ImportModel;
  }

  /** The text of each file of a zip, found through the central directory: name -> Promise<string>, or null. */
  function unzip(buffer) {
    var view = new DataView(buffer);
    var end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('not a zip');
    var at = view.getUint32(end + 16, true);
    var entries = new Map();
    for (var n = view.getUint16(end + 10, true); n > 0; n--) {
      var nameLen = view.getUint16(at + 28, true);
      entries.set(new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLen)), {
        method: view.getUint16(at + 10, true),
        size: view.getUint32(at + 20, true),
        local: view.getUint32(at + 42, true),
      });
      at += 46 + nameLen + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    return function (name) {
      var e = entries.get(name);
      if (!e) return null;
      var start = e.local + 30 + view.getUint16(e.local + 26, true) + view.getUint16(e.local + 28, true);
      var bytes = new Uint8Array(buffer, start, e.size);
      if (!e.method) return Promise.resolve(new TextDecoder().decode(bytes));
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(stream).text();
    };
  }

  async function xmlOf(read, name) {
    var text = await read(name);
    return text == null ? null : new global.DOMParser().parseFromString(text, 'application/xml');
  }

  function all(node, tag) {
    return node ? Array.from(node.getElementsByTagNameNS('*', tag)) : [];
  }

  function textOf(node) {
    return all(node, 't').map(function (t) { return t.textContent; }).join('');
  }

  /** One line per paragraph; a list level becomes an indent, so it reads as a subtask. */
  async function readDocx(file) {
    var doc = await xmlOf(unzip(await file.arrayBuffer()), 'word/document.xml');
    return all(doc, 'p').map(function (p) {
      var level = all(p, 'ilvl')[0];
      var depth = level ? Number(level.getAttribute('w:val')) || 0 : 0;
      return '\t'.repeat(depth) + textOf(p);
    }).join('\n').trim();
  }

  /** The first sheet of the workbook. A number in a date-formatted cell is read as its date. */
  async function readXlsx(file) {
    var read = unzip(await file.arrayBuffer());
    var book = await xmlOf(read, 'xl/workbook.xml');
    var rels = await xmlOf(read, 'xl/_rels/workbook.xml.rels');
    var first = all(book, 'sheet')[0];
    var id = first && first.getAttribute('r:id');
    var rel = all(rels, 'Relationship').find(function (r) { return r.getAttribute('Id') === id; });
    var target = rel ? rel.getAttribute('Target').replace(/^\/?(xl\/)?/, '') : 'worksheets/sheet1.xml';
    var shared = all(await xmlOf(read, 'xl/sharedStrings.xml'), 'si').map(textOf);
    var styles = await xmlOf(read, 'xl/styles.xml');
    var formats = new Map(all(styles, 'numFmt').map(function (f) {
      return [f.getAttribute('numFmtId'), f.getAttribute('formatCode')];
    }));
    var dated = all(all(styles, 'cellXfs')[0], 'xf').map(function (xf) {
      var fmt = xf.getAttribute('numFmtId');
      return M().isDateFormat(Number(fmt), formats.get(fmt));
    });
    var rows = all(await xmlOf(read, 'xl/' + target), 'row').map(function (row) {
      var out = [];
      all(row, 'c').forEach(function (c, i) {
        var ref = c.getAttribute('r');
        var v = all(c, 'v')[0];
        var type = c.getAttribute('t');
        var value = v ? v.textContent : '';
        if (type === 's') value = shared[Number(value)] || '';
        else if (type === 'inlineStr') value = textOf(c);
        else if (value && (!type || type === 'n') && dated[Number(c.getAttribute('s'))]) value = M().serialDate(Number(value));
        out[ref ? M().columnOf(ref) : i] = value;
      });
      return Array.from(out, function (v) { return v || ''; });
    });
    return M().rowsToText(rows);
  }

  async function readPdf(file) {
    var pdfjs = await import(PDFJS + 'pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
    var task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      var pdf = await task.promise;
      var lines = [];
      for (var n = 1; n <= pdf.numPages; n++) {
        var page = await pdf.getPage(n);
        var content = await page.getTextContent();
        Array.prototype.push.apply(lines, M().pdfLines(content.items));
      }
      return M().indentLines(lines);
    } finally {
      task.destroy();
    }
  }

  async function readFile(file) {
    if (/\.docx$/i.test(file.name)) return readDocx(file);
    if (/\.xlsx$/i.test(file.name)) return readXlsx(file);
    if (/\.pdf$/i.test(file.name)) return readPdf(file);
    var text = await file.text();
    if (/\.(csv|tsv)$/i.test(file.name)) return M().rowsToText(M().parseCsv(text));
    return M().tidy(text);
  }

  global.ImportFiles = { readFile: readFile };
})(typeof window !== 'undefined' ? window : this);
