/**
 * docs-ui: mount() part, the sidebar people arrange themselves.
 *  - drag any row to the top or bottom edge of another: it moves there and the list switches to the manual order
 *  - `+` on every folder, document and section creates a document, a checklist, a table or a folder right there
 *  - sections (Tâches, Notes, Documents) can be renamed and moved up or down; the board keeps it (folder index)
 *  - a root document sits in Notes unless it was put in the Documents section (idx.filed)
 * Order and shared names: see docs-ui.parts.json and docs/architecture.md.
 */
(function (global) {
  'use strict';

  var S = (global.DocsUiParts = global.DocsUiParts || {});
  var P = (global.DocsUiPartsMountMount = global.DocsUiPartsMountMount || { list: [] });

  P.list.push({
    define: function (M) {
    M.SECTION_DEFAULTS = { tasks: ['Tâches', 'checkbox'], notes: ['Notes', 'post-it'], docs: ['Documents', 'file-text'] };
    M.CREATE_KINDS = [
      { icon: 'file-text', label: 'Document', body: '' },
      { icon: 'list-check', label: 'Liste à cocher', body: '- [ ] ' },
      { icon: 'table', label: 'Tableau', body: '| Colonne 1 | Colonne 2 |\n| --- | --- |\n|  |  |' },
    ];
    M.sectionLayout = function sectionLayout() {
      return S.DM().cleanLayout(M.state.idx && M.state.idx.layout);
    };
    M.sectionName = function sectionName(key) {
      return M.sectionLayout().names[key] || M.SECTION_DEFAULTS[key][0];
    };
    /** Section of a root row: folders and filed documents in 'docs', other documents in 'notes'. */
    M.rootSection = function rootSection(r) {
      return r.type === 'folder' || (M.state.idx.filed && M.state.idx.filed[r.doc.id]) ? 'docs' : 'notes';
    };
    // The documents the sidebar lists (sub-documents of a task live under the task).
    M.listDocs = function listDocs() {
      return M.state.docs.filter(function (d) { return !M.taskParentOf(d.id); });
    };
    M.menuItem = function menuItem(iconName, label, run) {
      return S.h('button', {
        class: 'dc-menu-item',
        type: 'button',
        onclick: function () {
          M.closePop();
          run();
        },
      }, [S.icon(iconName), S.h('span', { text: label })]);
    };
    /* where: { folder: id ('' = root) } or { doc: id } */
    M.openCreateMenu = function openCreateMenu(anchor, where) {
      M.closePop();
      var items = M.CREATE_KINDS.map(function (k) {
        return M.menuItem(k.icon, k.label, function () {
          if (where.doc) M.newDoc(null, k.body, '', where.doc);
          else M.newDoc(null, k.body, where.folder || '', '', null, { filed: where.section === 'docs' });
        });
      });
      if (!where.doc) {
        items.push(S.h('div', { class: 'dc-menu-sep' }));
        items.push(M.menuItem('folder-plus', where.folder ? 'Sous-dossier' : 'Dossier', function () { M.newFolder(where.folder || ''); }));
      }
      M.pop = S.h('div', { class: 'dc-pop dc-menu', role: 'menu' }, items);
      M.placePop(M.pop, anchor.getBoundingClientRect());
    };
    M.addBtn = function addBtn(where, label) {
      var btn = S.h('button', {
        class: 'dc-item-more dc-item-add',
        type: 'button',
        title: 'Créer ici',
        'aria-label': label || 'Créer ici',
        onclick: function (e) {
          e.stopPropagation();
          M.openCreateMenu(btn, where);
        },
      }, [S.icon('plus')]);
      return btn;
    };
    M.openSectionMenu = function openSectionMenu(anchor, key) {
      M.closePop();
      var order = M.sectionLayout().order;
      var at = order.indexOf(key);
      var items = [M.menuItem('pencil', 'Renommer…', function () { M.renameSection(key); })];
      if (at > 0) items.push(M.menuItem('arrow-up', 'Monter', function () { M.moveSection(key, -1); }));
      if (at < order.length - 1) items.push(M.menuItem('arrow-down', 'Descendre', function () { M.moveSection(key, 1); }));
      M.pop = S.h('div', { class: 'dc-pop dc-menu', role: 'menu' }, items);
      M.placePop(M.pop, anchor.getBoundingClientRect());
    };
    M.renameSection = function renameSection(key) {
      M.dialog({ title: 'Renommer la section', input: M.sectionName(key), ok: 'Renommer' }).then(function (name) {
        if (typeof name !== 'string') return;
        M.editFolders(function (idx) { S.DM().renameSectionIn(idx, key, name); });
      });
    };
    M.moveSection = function moveSection(key, step) {
      M.editFolders(function (idx) { S.DM().moveSectionIn(idx, key, step); });
    };
    // The section's own buttons, shown on hover like a row's: create here (not for tasks) and its menu.
    M.sectionTools = function sectionTools(key) {
      var out = [];
      if (key !== 'tasks' && M.state.authOk) out.push(M.addBtn({ folder: '', section: key }, 'Créer dans ' + M.sectionName(key)));
      var more = S.h('button', {
        class: 'dc-item-more',
        type: 'button',
        title: 'Actions',
        'aria-label': 'Actions de la section',
        onclick: function (e) {
          e.stopPropagation();
          M.openSectionMenu(more, key);
        },
      }, [S.icon('dots')]);
      out.push(more);
      return out;
    };
    /** Where an item sits: '' (root), a folder id, 'doc:<id>' (nested under a document), or null when unknown. */
    M.containerOf = function containerOf(idx, kind, id) {
      if (kind === 'folder') {
        var f = S.DM().folderById(idx, id);
        return f ? f.parent || '' : null;
      }
      var p = idx.parents && idx.parents[id];
      if (p) {
        var holder = S.DM().folderByDoc(idx, p);
        return holder ? holder.id : 'doc:' + p;
      }
      var fid = idx.docs[id];
      return fid && S.DM().folderById(idx, fid) ? fid : '';
    };
    /** True when the dragged item may go right before or after the row (kind, id). */
    M.canPlace = function canPlace(drag, kind, id) {
      if (!drag || (drag.kind === kind && drag.id === id)) return false;
      var into = M.containerOf(M.state.idx, kind, id);
      if (into === null) return false;
      if (drag.kind === 'folder') return !/^doc:/.test(into) && !(into && S.DM().isInsideFolder(M.state.idx, drag.id, into));
      return !/^doc:/.test(into) || !S.DM().isDocInside(M.state.idx, drag.id, into.slice(4));
    };
    /** Moves the dragged item next to the row (kind, id), keeps the order everyone sees and shows the manual order. */
    M.placeItem = function placeItem(drag, kind, id, after) {
      var into = M.containerOf(M.state.idx, kind, id);
      if (into === null || !M.canPlace(drag, kind, id)) return;
      var sort = M.state.sort;
      var docs = M.listDocs();
      // beside a root item, a document joins that item's section
      var toDocs = kind === 'folder' || !!(M.state.idx.filed && M.state.idx.filed[id]);
      var movedFolder = drag.kind === 'folder' && S.DM().folderById(M.state.idx, drag.id);
      var label = movedFolder ? M.folderLabel(movedFolder) : S.DM().cleanTitle(M.docTitle(drag.id)) || S.DM().UNTITLED;
      var archived = M.state.showArchived;
      M.editFolders(function (idx) {
        if (drag.kind === 'folder') {
          var f = S.DM().folderById(idx, drag.id);
          if (!f || (into && (!S.DM().folderById(idx, into) || S.DM().isInsideFolder(idx, drag.id, into)))) return;
          f.parent = into || null;
        } else if (/^doc:/.test(into)) {
          if (S.DM().isDocInside(idx, drag.id, into.slice(4))) return;
          idx.parents = idx.parents || {};
          idx.parents[drag.id] = into.slice(4);
          delete idx.docs[drag.id];
        } else {
          if (idx.parents) delete idx.parents[drag.id];
          if (into) idx.docs[drag.id] = into;
          else delete idx.docs[drag.id];
        }
        if (drag.kind === 'doc') {
          idx.filed = idx.filed || {};
          if (!into && toDocs) idx.filed[drag.id] = true;
          else delete idx.filed[drag.id];
        }
        S.DM().placeInOrder(idx, S.DM().childKeys(docs, idx, into, sort, archived), drag.id, id, after);
      }, '', { type: 'move', targetId: drag.id, title: label, verb: 'déplacé' }).then(function (ok) {
        if (ok && M.state.sort !== 'manual') M.setSort('manual');
      });
    };
    },
    run: function (M) {
    },
  });
})(typeof window !== 'undefined' ? window : this);
