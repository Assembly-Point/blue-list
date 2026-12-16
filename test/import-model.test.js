const test = require('node:test');
const assert = require('node:assert');
const M = require('../components/onboarding/import-model.js');

test('a CSV with headers gives tasks, dates and projects', () => {
  const rows = M.parseCsv('Tâche;Échéance;Projet\n"Peindre; salon";5/1/2027;Maison\nAppeler Léa;;\n');
  assert.strictEqual(M.rowsToText(rows), 'Appeler Léa\n\n# Maison\nPeindre; salon 2027-01-05');
});

test('without headers, the first column is the title', () => {
  assert.strictEqual(M.rowsToText(M.parseCsv('Lait,2\nPain,1')), 'Lait\nPain');
});

test('pasted cells become tasks, an indented list stays as written', () => {
  assert.strictEqual(M.tidy('Nom\tDate\nLait\t2027-01-05'), 'Lait 2027-01-05');
  assert.strictEqual(M.tidy('Courses\n\tLait\n\tPain\n'), 'Courses\n\tLait\n\tPain');
});

test('only a Google Sheet link gives a CSV address, keeping its tab', () => {
  const id = 'abcdefghijklmnopqrstuvwxyz';
  assert.strictEqual(
    M.sheetCsvUrl(`https://docs.google.com/spreadsheets/d/${id}/edit#gid=7`),
    `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&gid=7`
  );
  assert.strictEqual(M.sheetCsvUrl('https://example.com/spreadsheets/d/' + id), '');
});

test('Excel date cells and references are decoded', () => {
  assert.strictEqual(M.serialDate(46392), '2027-01-05');
  assert.strictEqual(M.isDateFormat(14), true);
  assert.strictEqual(M.isDateFormat(164, 'yyyy-mm-dd'), true);
  assert.strictEqual(M.isDateFormat(165, '#,##0 "days"'), false);
  assert.strictEqual(M.columnOf('AB12'), 27);
});

test('PDF pieces make lines, and an indented line reads as a subtask', () => {
  const item = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y] });
  const lines = M.pdfLines([item('Peindre ', 50, 700), item('le salon', 90, 700), item('Acheter', 74, 680), item(' ', 0, 660)]);
  assert.strictEqual(M.indentLines(lines), 'Peindre le salon\n\tAcheter');
});
