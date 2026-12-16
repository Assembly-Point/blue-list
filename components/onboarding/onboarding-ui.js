/*
 * Role: the Onboarding page (shown once on first launch, reopened from Avancé). Four steps that write the same
 * stored settings as Paramètres, each control saving as soon as it changes. The step lives in ?step=, and ?from=
 * names the view the first launch came from (preselected as the start view).
 *
 *   OnboardingUI.mount(el, t)
 */
(function (global) {
  'use strict';

  var STEPS = [
    { key: 'look', title: 'Apparence' },
    { key: 'profile', title: 'Profil' },
    { key: 'day', title: 'Journée' },
    { key: 'start', title: 'Vue de départ' },
  ];
  var START_VIEWS = ['dashboard', 'gantt', 'table', 'kanban', 'mindmap', 'docs'];

  function el(tag, cls, text) {
    var n = global.document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function field(label, control) {
    var row = el('label', 'ob-field');
    row.appendChild(el('span', '', label));
    row.appendChild(control);
    return row;
  }

  function select(options, value, onChange) {
    var s = el('select', 'tp-select');
    options.forEach(function (o) {
      var opt = el('option', '', o[1]);
      opt.value = o[0];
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

  function check(label, on, onChange) {
    var row = el('label', 'ob-check');
    var box = el('input');
    box.type = 'checkbox';
    box.checked = !!on;
    box.addEventListener('change', function () { onChange(box.checked); });
    row.appendChild(box);
    row.appendChild(el('span', '', label));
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

    var panels = {
      look: function () {
        var picker = el('div');
        body.appendChild(picker);
        global.ThemePicker.mount(picker);
        if (global.SideNav) body.appendChild(check('Afficher les raccourcis', global.SideNav.showShortcuts(), global.SideNav.setShowShortcuts));
      },

      profile: function () {
        if (!profile) return;
        body.appendChild(field('Nom', input('text', profile.displayName, function (v) { saveProfile({ displayName: v }); })));
        body.appendChild(field('Rôle', input('text', profile.role, function (v) { saveProfile({ role: v }); })));
        body.appendChild(field('Ton de l’assistant', select(options(Profile.TONE_KEYS, Profile.TONE_LABELS), profile.tone, function (v) { saveProfile({ tone: v }); })));
        body.appendChild(field('Langue', select(options(Profile.LANGUAGE_KEYS, Profile.LANGUAGE_LABELS), profile.language, function (v) {
          saveProfile({ language: v, dialect: Profile.normalizeDialect(v) });
          render();
        })));
        var labels = Profile.dialectLabelsFor(profile.language);
        body.appendChild(field('Dialecte', select(options(Profile.dialectKeysFor(profile.language), labels), profile.dialect, function (v) { saveProfile({ dialect: v }); })));
      },

      day: function () {
        var GT = global.GanttTrello;
        var DT = global.DashboardTrello;
        if (gantt) {
          var saveDay = function () {
            save(function () { return GT.saveGanttSettings(t, gantt); });
          };
          body.appendChild(field('Début de journée', input('time', gantt.dayStart, function (v) { gantt.dayStart = v; saveDay(); })));
          body.appendChild(field('Fin de journée', input('time', gantt.dayEnd, function (v) { gantt.dayEnd = v; saveDay(); })));
        }
        if (DT) {
          var current = DT.getCapacity();
          var minutes = [240, 300, 360, 390, 420, 450, 480, 540, 600];
          if (minutes.indexOf(current) < 0) minutes = minutes.concat(current).sort(function (a, b) { return a - b; });
          var choices = minutes.map(function (m) { return [String(m), Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) : '')]; });
          body.appendChild(field('Capacité par jour', select(choices, String(current), function (v) { DT.setCapacity(Number(v)); })));
        }
        if (profile) {
          body.appendChild(field('Format de l’heure', select([['24', '24 h'], ['12', '12 h']], profile.timeFormat, function (v) { saveProfile({ timeFormat: v }); })));
        }
        if (global.HideDone) body.appendChild(check('Masquer les tâches terminées', global.HideDone.get(), global.HideDone.set));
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
          var icon = el('i', 'ti ti-' + view.icon);
          icon.setAttribute('aria-hidden', 'true');
          b.appendChild(icon);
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

    /** Leave for the chosen view, after the pending saves. */
    function finish() {
      queue.then(function () {
        var url = new URL(global.location.href);
        url.searchParams.delete('step');
        url.searchParams.delete('from');
        global.history.replaceState(global.history.state, '', url.href);
        global.ViewTabs.rememberView(t, startView);
        global.ViewTabs.go(startView);
      });
    }

    function button(label, cls, onClick) {
      var b = el('button', 'ob-btn ' + cls, label);
      b.type = 'button';
      b.addEventListener('click', onClick);
      return b;
    }

    function render() {
      bar.replaceChildren();
      STEPS.forEach(function (s, i) {
        var li = el('li', i === step ? 'is-active' : '');
        var b = button(s.title, 'ob-step', function () { go(i); });
        if (i === step) b.setAttribute('aria-current', 'step');
        li.appendChild(b);
        bar.appendChild(li);
      });
      body.replaceChildren();
      panels[STEPS[step].key]();
      var last = step === STEPS.length - 1;
      foot.replaceChildren(
        button('Passer', 'ob-skip', finish),
        el('span', 'ob-spacer')
      );
      if (step) foot.appendChild(button('Précédent', '', function () { go(step - 1); }));
      foot.appendChild(button(last ? 'Terminer' : 'Suivant', 'ob-primary', last ? finish : function () { go(step + 1); }));
    }

    render();
    if (!t) return;
    if (Profile) Profile.load(t).then(function (p) { profile = Object.assign({}, p); render(); });
    if (global.GanttTrello) global.GanttTrello.getGanttSettings(t).then(function (g) { gantt = Object.assign({}, g); render(); });
  }

  global.OnboardingUI = { mount: mount };
})(typeof window !== 'undefined' ? window : this);
