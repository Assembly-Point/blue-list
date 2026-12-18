/*
 * Role: the Onboarding "Importer" step. A file or a Google Sheet fills the same text box as a pasted list, so the
 * user sees what will be imported before anything is read. commit() hands the text to the Triage Document, which
 * builds the plan the user reviews before any card is created.
 *
 *   ImportUI.create(onChange) -> { el, hasText(), commit() }
 */
(function (global) {
  'use strict';

  var DRAFT_KEY = 'trello-priority-powerup/triage-doc-draft'; // same key as triage-doc-ui.js

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function button(iconName, label, onClick) {
    var b = el('button', 'ob-btn');
    b.type = 'button';
    var i = el('i', 'ti ti-' + iconName);
    i.setAttribute('aria-hidden', 'true');
    b.append(i, el('span', '', label));
    b.addEventListener('click', onClick);
    return b;
  }

  function create(onChange) {
    var M = global.ImportModel;
    var root = el('div', 'ob-import');
    var area = el('textarea', 'tp-input ob-paste');
    area.rows = 9;
    area.placeholder = 'Une tâche par ligne';
    area.setAttribute('aria-label', 'Tâches à importer');
    var status = el('p', 'ob-status');
    status.setAttribute('role', 'status');
    /** A failure goes to the shared error panel; `status` keeps the plain notices. */
    function fail(text, err) {
      if (!global.TpErrors) { status.textContent = text; return; }
      status.textContent = '';
      global.TpErrors.notify(text, { title: 'Importation impossible', err: err });
    }

    function add(text) {
      area.value = [area.value.replace(/\s+$/, ''), text].filter(Boolean).join('\n\n');
      onChange();
    }

    var picker = el('input');
    picker.type = 'file';
    picker.accept = '.txt,.md,.csv,.tsv,.docx,.xlsx,.pdf';
    picker.hidden = true;
    picker.addEventListener('change', function () {
      var file = picker.files && picker.files[0];
      picker.value = '';
      if (!file) return;
      status.textContent = '';
      global.ImportFiles.readFile(file).then(function (text) {
        if (!text) status.textContent = 'Aucune tâche trouvée dans « ' + file.name + ' ».';
        else add(text);
      }, function (err) {
        console.error('Import of a file failed', err);
        fail('Impossible de lire « ' + file.name + ' ».', err);
      });
    });

    var sheet = el('div', 'ob-sheet');
    sheet.hidden = true;
    var link = el('input', 'tp-input');
    link.type = 'url';
    link.placeholder = 'Lien de la feuille Google';
    link.setAttribute('aria-label', 'Lien de la feuille Google');

    function readSheet() {
      var url = M.sheetCsvUrl(link.value);
      if (!url) {
        status.textContent = 'Ce n’est pas un lien de feuille Google.';
        return;
      }
      status.textContent = '';
      global.fetch(url, { credentials: 'omit' }).then(function (res) {
        // A private sheet answers with a sign-in page instead of CSV.
        if (!res.ok || String(res.headers.get('content-type')).indexOf('text/csv') < 0) throw new Error('HTTP ' + res.status);
        return res.text();
      }).then(function (csv) {
        var text = M.rowsToText(M.parseCsv(csv, ','));
        if (!text) status.textContent = 'La feuille est vide.';
        else { add(text); link.value = ''; sheet.hidden = true; }
      }).catch(function (err) {
        console.error('Import of a Google Sheet failed', err);
        fail('Feuille privée ou introuvable : partagez-la par lien, ou collez les cellules ici.');
      });
    }
    link.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      readSheet();
    });
    sheet.append(link, button('download', 'Lire', readSheet));

    var sources = el('div', 'ob-sources');
    sources.append(
      button('file-text', 'Document', function () { picker.click(); }),
      button('table', 'Google Sheets', function () { sheet.hidden = !sheet.hidden; if (!sheet.hidden) link.focus(); })
    );
    area.addEventListener('input', onChange);
    root.append(sources, picker, sheet, area, status);

    return {
      el: root,
      hasText: function () { return !!area.value.trim(); },
      /** Adds the text after whatever the Triage Document already holds. */
      commit: function () {
        var text = M.tidy(area.value);
        if (!text) return false;
        try {
          var old = global.localStorage.getItem(DRAFT_KEY);
          global.localStorage.setItem(DRAFT_KEY, old ? old + '\n\n' + text : text);
        } catch (err) {
          console.error('Import could not be kept', err);
          fail('Échec de l’enregistrement, réessayez.');
          return false;
        }
        area.value = '';
        return true;
      },
    };
  }

  global.ImportUI = { create: create };
})(typeof window !== 'undefined' ? window : this);
