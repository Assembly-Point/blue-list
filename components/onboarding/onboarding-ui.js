/*
 * Role: the Onboarding page (shown once on first launch, reopened from Avancé), then an optional import. Settings steps that write the same
 * stored settings as Paramètres, each control saving as soon as it changes. The step lives in ?step=, and ?from=
 * names the view the first launch came from (preselected as the start view).
 *
 *   OnboardingUI.mount(el, t)
 */
(function (global) {
  'use strict';

  var STEPS = [
    { key: 'look', title: 'Apparence', icon: 'palette', heading: 'Choisissez votre style' },
    { key: 'profile', title: 'Profil', icon: 'user', heading: 'Faisons connaissance' },
    { key: 'avatar', title: 'Avatar', icon: 'mood-smile', heading: 'Personnalisez votre assistant' },
    { key: 'day', title: 'Journée', icon: 'sun', heading: 'Votre journée type' },
    { key: 'start', title: 'Vue de départ', icon: 'rocket', heading: 'Par où commencer?' },
    { key: 'import', title: 'Importer', icon: 'file-import', heading: 'Importez vos tâches' },
  ];
  var START_VIEWS = ['dashboard', 'gantt', 'table', 'kanban', 'mindmap', 'docs'];

  function el(tag, cls, text) {
    var n = global.document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function field(name, label, control) {
    var row = el('label', 'ob-field');
    var head = el('span', 'ob-label');
    head.append(icon(name), el('span', '', label));
    row.appendChild(head);
    row.appendChild(control);
    return row;
  }

  /** `id` or `optionIcon` tells SelectIcons which icon each option gets. */
  function select(id, options, value, onChange, optionIcon) {
    var s = el('select', 'tp-select');
    s.id = id;
    options.forEach(function (o) {
      var opt = el('option', '', o[1]);
      opt.value = o[0];
      if (optionIcon) opt.dataset.icon = optionIcon;
      s.appendChild(opt);
    });
    s.value = value;
    if (onChange) s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }

  function input(type, value, onChange) {
    var i = el('input', 'tp-input');
    i.type = type;
    i.value = value || '';
    i.addEventListener('change', function () { onChange(i.value); });
    return i;
  }

  /** A div, not a label: a label would forward its clicks to the first tag button. */
  function roleField(value, onChange) {
    var store = input('text', value, onChange);
    var row = field('briefcase', 'Rôle', global.TagField.attach(store, { suggestions: global.TagField.ROLES, label: 'Rôle' }).el);
    var div = el('div', row.className);
    div.append.apply(div, Array.from(row.childNodes));
    return div;
  }

  function check(name, label, on, onChange) {
    var row = el('label', 'ob-check');
    row.append(icon(name), el('span', '', label));
    var box = el('input');
    box.type = 'checkbox';
    box.checked = !!on;
    box.addEventListener('change', function () { onChange(box.checked); });
    row.appendChild(box);
    return row;
  }

  function mount(host, t) {
    var params = new URLSearchParams(global.location.search);
    var step = Math.max(0, Math.min(STEPS.length - 1, (parseInt(params.get('step'), 10) || 1) - 1));
    var startView = START_VIEWS.indexOf(params.get('from')) >= 0 ? params.get('from') : 'dashboard';
    var Profile = global.UserProfile;
    var profile = null;
    var gantt = null;
    var queue = Promise.resolve();

    var bar = el('ol', 'ob-steps');
    var body = el('div', 'ob-body');
    body.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || step >= STEPS.length - 1) return;
      e.preventDefault();
      e.target.blur();
      go(step + 1);
    });
    var status = el('p', 'ob-status');
    status.setAttribute('role', 'status');
    var foot = el('div', 'ob-foot');
    host.replaceChildren(bar, body, status, foot);

    /** Saves run one after the other; a failure says so instead of passing silently. */
    function save(work) {
      queue = queue.then(work).then(
        function () { status.textContent = ''; },
        function (err) {
          console.error('Onboarding save failed', err);
          status.textContent = 'Échec de l’enregistrement, réessayez.';
        }
      );
    }

    function saveProfile(patch) {
      Object.assign(profile, patch);
      save(function () { return Profile.save(t, Object.assign({}, profile)).then(function (saved) { profile = Object.assign({}, saved); }); });
    }

    function options(keys, labels) {
      return (keys || []).map(function (k) { return [k, (labels && labels[k]) || k]; });
    }

    // Kept across steps: going back does not lose what was pasted.
    var importer = global.ImportUI.create(function () { renderFoot(); });

    var panels = {
      import: function () { body.appendChild(importer.el); },

      look: function () {
        var picker = el('div');
        body.appendChild(picker);
        global.ThemePicker.mount(picker);
        if (global.SideNav) body.appendChild(check('bolt', 'Afficher les raccourcis', global.SideNav.showShortcuts(), global.SideNav.setShowShortcuts));
        body.appendChild(global.ThemeDemo.create());
      },

      profile: function () {
        if (!profile) return;
        body.appendChild(field('user', 'Nom', input('text', profile.displayName, function (v) { saveProfile({ displayName: v }); })));
        body.appendChild(roleField(profile.role, function (v) { saveProfile({ role: v }); }));
        body.appendChild(field('mood-smile', 'Ton de l’assistant', select('profileTone', options(Profile.TONE_KEYS, Profile.TONE_LABELS), profile.tone, function (v) { saveProfile({ tone: v }); })));
        body.appendChild(field('language', 'Langue', select('settingsLanguage', options(Profile.LANGUAGE_KEYS, Profile.LANGUAGE_LABELS), profile.language, function (v) {
          saveProfile({ language: v, dialect: Profile.normalizeDialect(v) });
          render();
        })));
        var labels = Profile.dialectLabelsFor(profile.language);
        body.appendChild(field('message-circle', 'Dialecte', select('settingsDialect', options(Profile.dialectKeysFor(profile.language), labels), profile.dialect, function (v) { saveProfile({ dialect: v }); })));
      },

      avatar: function () {
        if (profile) body.appendChild(global.AvatarStep.create(profile, saveProfile));
      },

      day: function () {
        var GT = global.GanttTrello;
        var DT = global.DashboardTrello;
        if (gantt) {
          var saveDay = function () {
            save(function () { return GT.saveGanttSettings(t, gantt); });
          };
          var hours = el('div', 'ob-row');
          hours.append(
            field('sunrise', 'Début de journée', input('time', gantt.dayStart, function (v) { gantt.dayStart = v; saveDay(); })),
            field('moon', 'Fin de journée', input('time', gantt.dayEnd, function (v) { gantt.dayEnd = v; saveDay(); }))
          );
          body.appendChild(hours);
        }
        if (DT) {
          var current = DT.getCapacity();
          var minutes = [240, 300, 360, 390, 420, 450, 480, 540, 600];
          if (minutes.indexOf(current) < 0) minutes = minutes.concat(current).sort(function (a, b) { return a - b; });
          var choices = minutes.map(function (m) { return [String(m), Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) : '')]; });
          body.appendChild(field('hourglass', 'Capacité par jour', select('capacityPerDay', choices, String(current), function (v) { DT.setCapacity(Number(v)); })));
        }
        if (profile) {
          body.appendChild(field('clock', 'Format de l’heure', select('timeFormat', [['24', '24 h'], ['12', '12 h']], profile.timeFormat, function (v) { saveProfile({ timeFormat: v }); }, 'clock')));
        }
        if (global.HideDone) body.appendChild(check('eye-off', 'Masquer les tâches terminées', global.HideDone.get(), global.HideDone.set));
      },

      start: function () {
        var grid = el('div', 'ob-views');
        grid.setAttribute('role', 'radiogroup');
        grid.setAttribute('aria-label', 'Vue de départ');
        START_VIEWS.forEach(function (key) {
          var view = global.ViewTabs.VIEWS.filter(function (v) { return v.key === key; })[0];
          var on = key === startView;
          var b = el('button', 'ob-view' + (on ? ' is-active' : ''));
          b.type = 'button';
          b.setAttribute('role', 'radio');
          b.setAttribute('aria-checked', on ? 'true' : 'false');
          b.appendChild(icon(view.icon));
          b.appendChild(el('span', '', view.label));
          b.addEventListener('click', function () { startView = key; render(); });
          grid.appendChild(b);
        });
        body.appendChild(grid);
      },
    };

    function go(next) {
      step = next;
      var url = new URL(global.location.href);
      url.searchParams.set('step', String(step + 1));
      global.history.replaceState(global.history.state, '', url.href);
      render();
    }

    /** Leave for the chosen view (the Triage Document when there is something to import), after the pending saves. */
    function finish() {
      queue.then(function () {
        var url = new URL(global.location.href);
        url.searchParams.delete('step');
        url.searchParams.delete('from');
        global.history.replaceState(global.history.state, '', url.href);
        global.ViewTabs.rememberView(t, startView);
        if (!importer.commit()) return global.ViewTabs.go(startView);
        url.searchParams.set('doc', '1');
        global.history.replaceState(global.history.state, '', url.href);
        global.ViewTabs.go('dashboard');
      });
    }

    function button(label, cls, onClick, before, after) {
      var b = el('button', 'ob-btn ' + cls);
      b.type = 'button';
      if (before) b.appendChild(icon(before));
      b.appendChild(el('span', '', label));
      if (after) b.appendChild(icon(after));
      b.addEventListener('click', onClick);
      return b;
    }

    function render() {
      bar.replaceChildren();
      STEPS.forEach(function (s, i) {
        var state = i === step ? 'is-active' : (i < step ? 'is-done' : '');
        var li = el('li', state);
        var b = el('button', 'ob-step');
        b.type = 'button';
        b.addEventListener('click', function () { go(i); });
        var dot = el('span', 'ob-dot');
        dot.appendChild(icon(i < step ? 'check' : s.icon));
        b.append(dot, el('span', 'ob-step-title', s.title));
        if (i === step) b.setAttribute('aria-current', 'step');
        li.appendChild(b);
        bar.appendChild(li);
      });
      var current = STEPS[step];
      var head = el('div', 'ob-head');
      var badge = el('span', 'ob-badge');
      badge.appendChild(icon(current.icon));
      head.append(badge, el('h2', '', current.heading));
      body.replaceChildren(head);
      panels[current.key]();
      renderFoot();
    }

    function renderFoot() {
      var last = step === STEPS.length - 1;
      foot.replaceChildren(button('Passer', 'ob-skip', finish), el('span', 'ob-spacer'));
      foot.appendChild(el('span', 'ob-count', (step + 1) + ' / ' + STEPS.length));
      if (step) foot.appendChild(button('Précédent', '', function () { go(step - 1); }, 'arrow-left'));
      foot.appendChild(last
        ? button(importer.hasText() ? 'Importer' : 'Terminer', 'ob-primary', finish, 'check')
        : button('Suivant', 'ob-primary', function () { go(step + 1); }, null, 'arrow-right'));
    }

    render();
    if (!t) return;
    if (Profile) Profile.load(t).then(function (p) { profile = Object.assign({}, p); render(); });
    if (global.GanttTrello) global.GanttTrello.getGanttSettings(t).then(function (g) { gantt = Object.assign({}, g); render(); });
  }

  global.OnboardingUI = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
