/*
 * Role: the Drive view. It is the Documents view limited to what was imported from Google Drive, plus a
 * small bar to import a folder, sync and disconnect. Needs DocsUI, DriveSync. Exposes window.DriveUI.
 */
(function (global) {
  'use strict';

  var CONNECT_URL = '/app/api/auth/google/import';

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function button(icon, label, onClick, cls) {
    var b = el('button', 'tp-btn ' + (cls || 'tp-btn--ghost') + ' drive-btn');
    b.type = 'button';
    b.append(el('i', 'ti ti-' + icon), el('span', '', label));
    b.addEventListener('click', onClick);
    return b;
  }

  /** Imported folders start open (Documents remembers what the person folds afterwards). */
  function unfold(registry) {
    try {
      var open = JSON.parse(global.localStorage.getItem('cerveau.docs.openFolders') || '{}');
      Object.keys(registry.folders).forEach(function (k) {
        if (!(registry.folders[k] in open)) open[registry.folders[k]] = true;
      });
      global.localStorage.setItem('cerveau.docs.openFolders', JSON.stringify(open));
    } catch (e) { /* storage unavailable: the folders start closed */ }
  }

  /**
   * Limits the documents the Documents view sees to the imported files and the documents of their folders, and
   * stops it from creating its own starter, project or daily pages here.
   */
  function restrict(state) {
    var DT = global.DocsTrello;
    var list = DT.listDocs;
    var index = DT.getFolderIndex;
    function folderIds() {
      var out = {};
      Object.keys(state.registry.folders).forEach(function (k) { out[state.registry.folders[k]] = true; });
      return out;
    }
    DT.listDocs = function (t) {
      return list(t).then(function (docs) {
        var keep = {};
        var mine = folderIds();
        Object.keys(state.registry.files).forEach(function (k) { keep[state.registry.files[k].doc] = true; });
        index().folders.forEach(function (f) { if (mine[f.id] && f.doc) keep[f.doc] = true; });
        return docs.filter(function (d) { return keep[d.id]; });
      });
    };
    DT.getFolderIndex = function () {
      var idx = index();
      var mine = folderIds();
      return Object.assign({}, idx, { folders: idx.folders.filter(function (f) { return mine[f.id]; }) });
    };
    var asIs = function (t, docs) { return Promise.resolve({ docs: docs, created: null }); };
    DT.ensureDefaultDoc = asIs;
    DT.ensureFolderDocs = asIs;
    DT.ensureProjectDocs = asIs;
    DT.refreshDaily = null;
    DT.listTasks = function () { return Promise.resolve([]); };
    return list;
  }

  function mount(root, t) {
    var state = { registry: global.DriveModel.emptyRegistry(), connected: false, mounted: false };
    var bar = el('div', 'drive-bar');
    var note = el('span', 'drive-note');
    var body = el('div', 'drive-body');
    note.setAttribute('role', 'status');
    root.textContent = '';
    root.classList.add('drive-app');
    root.append(bar, body);

    if (!global.DriveSync.available()) {
      // The demo has no Drive: say what the page does and offer the same sign-in as the demo badge.
      var soon = el('div', 'drive-empty');
      var mark = el('i', 'ti ti-brand-google-drive drive-empty-icon');
      mark.setAttribute('aria-hidden', 'true');
      var signIn = el('a', 'tp-btn tp-btn--primary drive-btn');
      signIn.href = '/app/api/auth/google';
      signIn.target = '_top';
      signIn.append(el('i', 'ti ti-login-2'), el('span', '', 'Se connecter avec Google'));
      soon.append(mark, el('h2', 'drive-empty-title', 'Google Drive'), el('p', 'drive-empty-text', 'Importez vos dossiers Drive et ouvrez leurs documents ici.'), signIn);
      body.appendChild(soon);
      return;
    }
    restrict(state);

    function say(text) { note.textContent = text || ''; }

    function connect() { global.top.location.assign(CONNECT_URL); }

    function paint() {
      bar.textContent = '';
      var hasFolder = state.registry.roots.length > 0;
      if (state.connected) {
        bar.appendChild(button('folder-plus', 'Importer un dossier', pick, 'tp-btn--secondary'));
        if (hasFolder) bar.appendChild(button('refresh', 'Synchroniser', function () { sync({ force: true }); }));
        bar.appendChild(note);
        bar.appendChild(button('unlink', 'Déconnecter', disconnect));
      } else if (hasFolder) {
        bar.append(button('brand-google-drive', 'Reconnecter Google Drive', connect, 'tp-btn--secondary'), note);
      }
      bar.hidden = !bar.childElementCount;
      if (!hasFolder) {
        body.textContent = '';
        var empty = el('div', 'drive-empty');
        empty.appendChild(state.connected
          ? button('folder-plus', 'Importer un dossier', pick, 'tp-btn--primary')
          : button('brand-google-drive', 'Connecter Google Drive', connect, 'tp-btn--primary'));
        empty.appendChild(note);
        body.appendChild(empty);
        state.mounted = false;
      } else if (!state.mounted && Object.keys(state.registry.files).length) {
        body.textContent = '';
        var host = el('div', 'drive-docs');
        body.appendChild(host);
        state.mounted = true;
        unfold(state.registry);
        global.DocsUI.mount(host, t);
      }
    }

    function reload() {
      return global.DriveSync.status().then(function (s) {
        state.connected = s.connected;
        state.registry = s.registry;
        paint();
      });
    }

    function sync(opts) {
      opts = opts || {};
      opts.progress = function (i, n) { say('Importation ' + i + ' / ' + n); };
      if (opts.force || opts.add) say('Synchronisation…');
      return global.DriveSync.run(t, opts).then(function (r) {
        return reload().then(function () {
          if (r.errors) fail(r.errors + ' fichier(s) non importé(s).', opts);
          else if (r.truncated) say('Dossier trop grand : 150 fichiers au plus.');
          else say(opts.force || opts.add ? 'À jour' : '');
          if (r.changed) global.dispatchEvent(new Event('focus'));
        });
      }).catch(function (e) {
        fail(reason(e.message), opts, e);
      });
    }

    /** A failed sync: the shared error panel, with the same sync as its retry. */
    function fail(text, opts, err) {
      if (!global.TpErrors) return say(text);
      say('');
      global.TpErrors.notify(text, { title: 'Synchronisation impossible', err: err, onRetry: function () { sync(opts); } });
    }

    function reason(code) {
      if (code === 'revoked' || code === 'not_connected') return 'Accès retiré : reconnecter Google Drive.';
      if (code === 'not_found' || code === 'not_a_folder') return 'Dossier introuvable.';
      return 'Google Drive ne répond pas. Réessayer.';
    }

    function disconnect() {
      global.DriveSync.api('/disconnect', {}).then(reload, function (e) { say(reason(e.message)); });
    }

    /** Folder browser, with a field to paste the address of a shared folder. */
    function pick() {
      var dlg = el('dialog', 'drive-dialog');
      var path = [{ id: 'root', name: 'Mon Drive' }];
      var crumbs = el('div', 'drive-crumbs');
      var list = el('div', 'drive-list');
      var link = el('input', 'tp-input drive-link');
      link.placeholder = 'Ou coller un lien de dossier';
      link.setAttribute('aria-label', 'Lien du dossier');
      var actions = el('div', 'drive-actions');
      var take = button('download', 'Importer', function () {
        var pasted = global.DriveModel.folderIdFrom(link.value);
        if (link.value.trim() && !pasted) { link.setAttribute('aria-invalid', 'true'); return; }
        var id = pasted || path[path.length - 1].id;
        if (id === 'root') return;
        dlg.close();
        sync({ add: id });
      }, 'tp-btn--primary');
      actions.append(button('x', 'Annuler', function () { dlg.close(); }), take);
      link.addEventListener('input', function () {
        link.removeAttribute('aria-invalid');
        take.disabled = path.length < 2 && !link.value.trim();
      });

      function open() {
        var here = path[path.length - 1];
        take.disabled = path.length < 2 && !link.value.trim();
        crumbs.textContent = '';
        path.forEach(function (p, i) {
          var c = el('button', 'drive-crumb', p.name);
          c.type = 'button';
          c.addEventListener('click', function () { path.length = i + 1; open(); });
          crumbs.appendChild(c);
        });
        list.textContent = 'Chargement…';
        global.DriveSync.api('/folders?id=' + encodeURIComponent(here.id)).then(function (r) {
          if (path[path.length - 1] !== here) return;
          list.textContent = r.folders.length ? '' : 'Aucun sous-dossier';
          r.folders.forEach(function (f) {
            var row = el('button', 'drive-folder');
            row.type = 'button';
            row.append(el('i', 'ti ti-folder'), el('span', '', f.name));
            row.addEventListener('click', function () { path.push(f); open(); });
            list.appendChild(row);
          });
        }, function (e) { list.textContent = reason(e.message); });
      }

      dlg.append(crumbs, list, link, actions);
      dlg.addEventListener('close', function () { dlg.remove(); });
      document.body.appendChild(dlg);
      dlg.showModal();
      open();
    }

    reload().then(function () {
      if (/[?&]error=/.test(global.location.search)) say('Connexion à Google Drive non complétée.');
      else if (/[?&]connected=1/.test(global.location.search) && !state.registry.roots.length) pick();
      else sync();
    }, function (e) {
      paint();
      say(reason(e.message));
    });
  }

  global.DriveUI = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
