/* Landing page: language switch and the small example workspace shared by the five views.
   Language and view live in the address (?lang=en&vue=gantt) so a link restores them. */
(function () {
  'use strict';

  var VIEWS = ['kanban', 'gantt', 'tableau', 'mindmap', 'documents'];
  var COLS = ['todo', 'doing', 'done'];
  var TEXT = {
    fr: {
      cols: { todo: 'À faire', doing: 'En cours', done: 'Terminé' },
      task: 'Tâche', score: 'Score', when: 'Échéance', project: 'Lancement du site',
      pages: ['Plan de lancement', 'Notes de rencontre', 'Idées'],
      intro: 'Les notes restent à côté des tâches qu’elles concernent.'
    },
    en: {
      cols: { todo: 'To do', doing: 'In progress', done: 'Done' },
      task: 'Task', score: 'Score', when: 'Due', project: 'Website launch',
      pages: ['Launch plan', 'Meeting notes', 'Ideas'],
      intro: 'Notes stay next to the tasks they are about.'
    }
  };
  // start and length are percentages of the Gantt track
  var TASKS = [
    { fr: 'Choisir le nom de domaine', en: 'Pick the domain name', col: 'done', score: 72, start: 0, len: 22, when: { fr: '12 déc.', en: 'Dec 12' } },
    { fr: 'Rédiger la page d’accueil', en: 'Write the home page', col: 'doing', score: 88, start: 18, len: 34, when: { fr: '18 déc.', en: 'Dec 18' } },
    { fr: 'Préparer les captures d’écran', en: 'Prepare the screenshots', col: 'doing', score: 64, start: 36, len: 28, when: { fr: '21 déc.', en: 'Dec 21' } },
    { fr: 'Valider les textes avec l’équipe', en: 'Review the copy with the team', col: 'todo', score: 57, start: 54, len: 22, blocked: true, when: { fr: '23 déc.', en: 'Dec 23' } },
    { fr: 'Annoncer le lancement', en: 'Announce the launch', col: 'todo', score: 41, start: 76, len: 24, when: { fr: '30 déc.', en: 'Dec 30' } }
  ];
  TASKS.forEach(function (t) { t.was = t.col === 'done' ? 'todo' : t.col; });

  var params = new URLSearchParams(window.location.search);
  var lang = params.get('lang') === 'en' ? 'en' : 'fr';
  var view = VIEWS.indexOf(params.get('vue')) < 0 ? VIEWS[0] : params.get('vue');
  var stage = document.getElementById('stage');

  function state(t) { return t.col === 'done' ? 'done' : t.blocked ? 'blocked' : ''; }

  function head(t) {
    var mark = t.col === 'done' ? '✓' : t.blocked ? 'II' : '';
    return '<div class="head ' + state(t) + '"><button type="button" class="dot" data-task="' + TASKS.indexOf(t) +
      '" aria-pressed="' + (t.col === 'done') + '" aria-label="' + t[lang] + '">' + mark + '</button>' +
      '<span class="name">' + t[lang] + '</span></div>';
  }

  var DRAW = {
    kanban: function (s) {
      return '<div class="kanban">' + COLS.map(function (col) {
        return '<div class="col"><h3>' + s.cols[col] + '</h3>' + TASKS.filter(function (t) { return t.col === col; }).map(function (t) {
          return '<div class="card ' + state(t) + '">' + head(t) + '<div class="foot"><span class="meta">' + t.when[lang] +
            '</span><span class="score">' + t.score + '</span></div></div>';
        }).join('') + '</div>';
      }).join('') + '</div>';
    },
    gantt: function () {
      return '<div class="rows">' + TASKS.map(function (t) {
        return '<div class="row ' + state(t) + '">' + head(t) + '<div class="track"><b style="left:' + t.start + '%;width:' + t.len + '%"></b></div></div>';
      }).join('') + '</div>';
    },
    tableau: function (s) {
      return '<table class="table"><colgroup><col><col class="c-s"><col class="c-w"></colgroup><tr><th>' + s.task + '</th><th>' + s.score + '</th><th>' + s.when + '</th></tr>' +
        TASKS.slice().sort(function (a, b) { return b.score - a.score; }).map(function (t) {
          return '<tr class="' + state(t) + '"><td>' + head(t) + '</td><td><span class="score">' + t.score + '</span></td><td class="meta">' + t.when[lang] + '</td></tr>';
        }).join('') + '</table>';
    },
    mindmap: function (s) {
      return '<div class="map"><div class="root">' + s.project + '</div><div class="stem"></div><div class="branches">' +
        TASKS.map(function (t) { return '<div>' + head(t) + '</div>'; }).join('') + '</div></div>';
    },
    documents: function (s) {
      return '<div class="docs"><ul>' + s.pages.map(function (p) { return '<li>' + p + '</li>'; }).join('') + '</ul><div class="doc"><h3>' +
        s.pages[0] + '</h3><p>' + s.intro + '</p>' + TASKS.map(head).join('') + '</div></div>';
    }
  };

  function draw() {
    stage.innerHTML = DRAW[view](TEXT[lang]);
    document.querySelectorAll('[data-view]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.getAttribute('data-view') === view));
    });
  }

  function remember() {
    var url = new URL(window.location.href);
    if (lang === 'en') url.searchParams.set('lang', 'en'); else url.searchParams.delete('lang');
    if (view === VIEWS[0]) url.searchParams.delete('vue'); else url.searchParams.set('vue', view);
    history.replaceState(null, '', url);
  }

  var TITLES = { fr: 'Blue List · Projets, notes et tâches', en: 'Blue List · Projects, notes and tasks' };

  function setLang(next) {
    lang = next;
    document.documentElement.lang = lang;
    document.title = TITLES[lang] || document.title;
    // The legal pages read the language from the address: keep the choice on the links to them.
    document.querySelectorAll('footer a[href$=".html"]').forEach(function (a) {
      var raw = (a.getAttribute('href') || '').split('?')[0];
      if (!/^\.\/[\w-]+\.html$/.test(raw)) return;
      a.setAttribute('href', lang === 'en' ? raw + '?lang=en' : raw);
    });
    document.querySelectorAll('[data-lang]').forEach(function (el) { el.hidden = el.getAttribute('data-lang') !== lang; });
    document.querySelectorAll('[data-set-lang]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-set-lang') === lang));
    });
    draw();
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-view], [data-set-lang], [data-task]');
    if (!el) return;
    if (el.hasAttribute('data-view')) { view = el.getAttribute('data-view'); draw(); }
    else if (el.hasAttribute('data-set-lang')) setLang(el.getAttribute('data-set-lang'));
    else {
      var i = Number(el.getAttribute('data-task'));
      TASKS[i].col = TASKS[i].col === 'done' ? TASKS[i].was : 'done';
      draw();
      stage.querySelector('[data-task="' + i + '"]').focus({ preventScroll: true });
      return;
    }
    remember();
  });

  // Experimental, off by default: the view demo, the features, the closing call and the footer.
  var experimental = params.get('experimental') === '1';
  // Or turned on in Settings > Experimental (user-profile.js).
  try { experimental = experimental || localStorage.getItem('bluelist.landingDetails') === '1'; } catch (e) {}
  if (experimental) {
    document.querySelectorAll('[data-experimental]').forEach(function (el) { el.hidden = false; });
  }

  setLang(lang);
})();
