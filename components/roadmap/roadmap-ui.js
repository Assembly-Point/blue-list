/* Roadmap page: ideas to vote on (Worker API, one anonymous voter id per browser) and projects with their progress
 * (roadmap.json, built from handoffs/ at deploy time). State is in the address: ?tab=&status=&sort=. */
(function (global) {
  'use strict';

  var M = global.RoadmapModel;
  // Absolute: the page also runs under /app/, where a relative path would miss the Worker's /roadmap/api/*.
  var API = '/roadmap/api';
  var VOTER_KEY = 'bl-roadmap-voter';
  var T = {
    ideas: 'Idées',
    projects: 'Projets',
    top: 'Populaires',
    newest: 'Récentes',
    all: 'Toutes',
    open: 'Ouvertes',
    loading: 'Chargement…',
    retry: 'Réessayer',
    ideasDown: 'Les idées sont indisponibles pour le moment.',
    projectsDown: 'Les projets sont indisponibles pour le moment.',
    noIdeas: 'Aucune idée ici.',
    noProjects: 'Aucun projet.',
    vote: 'Voter pour cette idée',
    unvote: 'Retirer mon vote',
    closed: 'Terminé : le vote est fermé',
    suggest: 'Proposer une idée',
    titlePh: 'Votre idée en quelques mots',
    bodyPh: 'Détails (facultatif)',
    send: 'Envoyer',
    sending: 'Envoi…',
    ongoing: 'En cours',
    finished: 'Terminés',
    mine: 'Votre idée',
    errors: {
      title_short: 'Le titre est trop court.',
      duplicate: 'Cette idée existe déjà : votez pour elle.',
      too_many: 'Vous avez déjà proposé 5 idées.',
      closed: 'Cette idée est terminée.',
      generic: 'Une erreur est survenue. Réessayez.',
    },
  };

  var ICONS = { ideas: 'bulb', projects: 'rocket', all: 'list', open: 'circle-dot', planned: 'calendar', progress: 'progress', done: 'circle-check', top: 'arrow-up', new: 'sparkles' };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function voterId() {
    var id = '';
    try { id = localStorage.getItem(VOTER_KEY) || ''; } catch (e) { /* private mode: a per-visit id */ }
    if (!/^[A-Za-z0-9-]{16,64}$/.test(id)) {
      id = (global.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'v-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      try { localStorage.setItem(VOTER_KEY, id); } catch (e) { /* ignore */ }
    }
    return id;
  }

  function api(path, method, body) {
    var opts = { method: method || 'GET', headers: { 'x-voter': voterId() }, cache: 'no-store' };
    if (body) { opts.headers['content-type'] = 'application/json'; opts.body = JSON.stringify(body); }
    return fetch(API + path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { var err = new Error(data.error || 'http_' + r.status); err.code = data.error || 'generic'; throw err; }
        return data;
      });
    });
  }

  function mount(root) {
    var state = M.readState(location.search);
    var ideas = null;
    var projects = null;
    var ideasFailed = false;
    var projectsFailed = false;

    // Only the roadmap's own keys change: the page's ?section= and any Trello parameters stay.
    function setUrl() {
      history.replaceState(null, '', location.pathname + M.writeSearch(location.search, state) + location.hash);
    }

    function go(patch) {
      state = Object.assign({}, state, patch);
      setUrl();
      render();
    }

    function loadIdeas() {
      ideasFailed = false;
      api('/ideas').then(function (d) { ideas = d.ideas || []; }, function () { ideasFailed = true; }).then(render);
    }
    function loadProjects() {
      projectsFailed = false;
      fetch('./roadmap.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (d) { projects = d.projects || []; }, function () { projectsFailed = true; })
        .then(render);
    }

    function tabs() {
      var bar = el('div', 'rm-tabs');
      bar.setAttribute('role', 'tablist');
      ['ideas', 'projects'].forEach(function (key) {
        var a = el('a', 'rm-tab' + (state.tab === key ? ' is-on' : ''));
        a.append(el('i', 'ti ti-' + ICONS[key]), ' ' + T[key]);
        a.href = M.writeSearch(location.search, Object.assign({}, state, { tab: key }));
        a.setAttribute('role', 'tab');
        a.setAttribute('aria-selected', String(state.tab === key));
        a.addEventListener('click', function (e) { e.preventDefault(); go({ tab: key }); });
        bar.appendChild(a);
      });
      return bar;
    }

    function status(text, retry) {
      var box = el('div', 'rm-note', text);
      if (retry) {
        var b = el('button', 'rm-link', T.retry);
        b.type = 'button';
        b.addEventListener('click', retry);
        box.appendChild(document.createTextNode(' '));
        box.appendChild(b);
      }
      return box;
    }

    function pill(statusKey) {
      return el('span', 'rm-pill rm-pill--' + statusKey, M.STATUS_LABELS[statusKey]);
    }

    function voteButton(idea) {
      var b = el('button', 'rm-vote' + (idea.voted ? ' is-on' : ''));
      b.type = 'button';
      b.disabled = idea.status === 'done';
      b.setAttribute('aria-pressed', String(!!idea.voted));
      b.setAttribute('aria-label', idea.status === 'done' ? T.closed : idea.voted ? T.unvote : T.vote);
      b.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 10l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      b.appendChild(el('span', 'rm-vote-n', String(idea.votes)));
      b.addEventListener('click', function () { vote(idea); });
      return b;
    }

    function vote(idea) {
      var before = ideas;
      ideas = M.withIdea(ideas, M.flipVote(idea));
      render();
      api('/ideas/' + encodeURIComponent(idea.id) + '/vote', 'POST').then(
        function (d) { ideas = M.withIdea(ideas, d.idea); render(); },
        function () { ideas = before; render(); }
      );
    }

    function ideaRow(idea) {
      var row = el('li', 'rm-idea');
      row.appendChild(voteButton(idea));
      var main = el('div', 'rm-idea-main');
      var head = el('div', 'rm-idea-head');
      head.appendChild(el('span', 'rm-idea-title', idea.title));
      head.appendChild(pill(idea.status));
      if (idea.mine) head.appendChild(el('span', 'rm-mine', T.mine));
      main.appendChild(head);
      if (idea.body) main.appendChild(el('p', 'rm-idea-body', idea.body));
      row.appendChild(main);
      return row;
    }

    function form() {
      var f = el('form', 'rm-form');
      var title = el('input', 'rm-input');
      title.type = 'text';
      title.maxLength = 120;
      title.placeholder = T.titlePh;
      title.setAttribute('aria-label', T.titlePh);
      var body = el('textarea', 'rm-input rm-textarea');
      body.rows = 2;
      body.maxLength = 600;
      body.placeholder = T.bodyPh;
      body.setAttribute('aria-label', T.bodyPh);
      var send = el('button', 'rm-btn', T.send);
      send.type = 'submit';
      var msg = el('span', 'rm-error');
      msg.setAttribute('role', 'alert');
      f.appendChild(title);
      f.appendChild(body);
      var foot = el('div', 'rm-form-foot');
      foot.appendChild(send);
      foot.appendChild(msg);
      f.appendChild(foot);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!title.value.trim()) return;
        send.disabled = true;
        send.textContent = T.sending;
        msg.textContent = '';
        api('/ideas', 'POST', { title: title.value, body: body.value }).then(
          function (d) {
            ideas = M.withIdea(ideas, d.idea);
            state = Object.assign({}, state, { tab: 'ideas', status: '', sort: 'new' });
            setUrl();
            render();
          },
          function (err) {
            send.disabled = false;
            send.textContent = T.send;
            msg.textContent = T.errors[err.code] || T.errors.generic;
          }
        );
      });
      return f;
    }

    function chips() {
      var counts = M.countByStatus(ideas);
      var bar = el('div', 'rm-chips');
      var entries = [['', T.all, counts.all], ['open', T.open, counts.open]].concat(
        ['planned', 'progress', 'done'].map(function (s) { return [s, M.STATUS_LABELS[s], counts[s]]; })
      );
      entries.forEach(function (e) {
        var b = el('button', 'rm-chip' + (state.status === e[0] ? ' is-on' : ''));
        b.type = 'button';
        b.append(el('i', 'ti ti-' + ICONS[e[0] || 'all']), ' ' + e[1] + ' ');
        b.appendChild(el('span', 'rm-chip-n', String(e[2])));
        b.addEventListener('click', function () { go({ status: e[0] }); });
        bar.appendChild(b);
      });
      var sort = el('div', 'rm-sort');
      [['top', T.top], ['new', T.newest]].forEach(function (s) {
        var b = el('button', 'rm-chip' + (state.sort === s[0] ? ' is-on' : ''));
        b.append(el('i', 'ti ti-' + ICONS[s[0]]), ' ' + s[1]);
        b.type = 'button';
        b.addEventListener('click', function () { go({ sort: s[0] }); });
        sort.appendChild(b);
      });
      bar.appendChild(sort);
      return bar;
    }

    function ideasView() {
      var frag = document.createDocumentFragment();
      if (ideasFailed) { frag.appendChild(status(T.ideasDown, loadIdeas)); return frag; }
      if (!ideas) { frag.appendChild(status(T.loading)); return frag; }
      frag.appendChild(el('h2', 'rm-h', T.suggest));
      frag.appendChild(form());
      frag.appendChild(chips());
      var list = M.visibleIdeas(ideas, state);
      if (!list.length) { frag.appendChild(status(T.noIdeas)); return frag; }
      var ul = el('ul', 'rm-list');
      list.forEach(function (i) { ul.appendChild(ideaRow(i)); });
      frag.appendChild(ul);
      return frag;
    }

    function projectRow(p) {
      var row = el('li', 'rm-project' + (p.percent >= 100 ? ' is-done' : ''));
      var head = el('div', 'rm-project-head');
      head.appendChild(el('span', 'rm-project-title', p.title));
      head.appendChild(el('span', 'rm-project-pct', p.percent + ' %'));
      row.appendChild(head);
      var bar = el('div', 'rm-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(p.percent));
      bar.setAttribute('aria-label', p.title);
      var fill = el('div', 'rm-bar-fill');
      fill.style.width = p.percent + '%';
      bar.appendChild(fill);
      row.appendChild(bar);
      row.appendChild(el('div', 'rm-project-meta', p.date + ' · ' + p.done + '/' + p.total));
      if (p.summary) row.appendChild(el('p', 'rm-idea-body', p.summary));
      return row;
    }

    function projectsView() {
      var frag = document.createDocumentFragment();
      if (projectsFailed) { frag.appendChild(status(T.projectsDown, loadProjects)); return frag; }
      if (!projects) { frag.appendChild(status(T.loading)); return frag; }
      if (!projects.length) { frag.appendChild(status(T.noProjects)); return frag; }
      var parts = M.splitProjects(projects);
      [[T.ongoing, parts.ongoing], [T.finished, parts.finished]].forEach(function (g) {
        if (!g[1].length) return;
        frag.appendChild(el('h2', 'rm-h', g[0] + ' · ' + g[1].length));
        var ul = el('ul', 'rm-list rm-projects');
        g[1].forEach(function (p) { ul.appendChild(projectRow(p)); });
        frag.appendChild(ul);
      });
      return frag;
    }

    function render() {
      var keepFocus = document.activeElement && document.activeElement.classList.contains('rm-input');
      var draft = null;
      if (keepFocus) draft = { title: root.querySelector('input.rm-input'), body: root.querySelector('textarea.rm-input') };
      var saved = draft ? { t: draft.title.value, b: draft.body.value, f: document.activeElement === draft.body ? 'body' : 'title' } : null;
      root.textContent = '';
      root.appendChild(tabs());
      root.appendChild(state.tab === 'projects' ? projectsView() : ideasView());
      if (saved) {
        var t = root.querySelector('input.rm-input');
        var b = root.querySelector('textarea.rm-input');
        if (t && b) { t.value = saved.t; b.value = saved.b; (saved.f === 'body' ? b : t).focus(); }
      }
    }

    render();
    loadIdeas();
    loadProjects();
  }

  global.RoadmapUI = { mount: mount };
})(window);
