// "Mon profil", "Assistant" and "Fonctionnalités" sections of Settings (autosaved).
(function (global) {
  'use strict';

  function mount(t, ui) {
    var Profile = global.UserProfile;
    if (!Profile || !document.getElementById('profileDisplayName')) return;
    var resize = ui.resize;
    var featureChecks = {};
    var agentColorPicker = null;
    var current = null;
    var saveTimer = null;

    var statusEl = document.getElementById('profileStatus');
    function setStatus(text, isError) {
      statusEl.hidden = !text;
      statusEl.textContent = text || '';
      statusEl.classList.toggle('is-error', !!isError);
      resize();
    }

    function getAgentColorValue() {
      if (agentColorPicker && typeof agentColorPicker.getValue === 'function') {
        return agentColorPicker.getValue();
      }
      return 'orange';
    }

    function onAgentColorPicked(nextColor) {
      var nameEl = document.getElementById('profileAgentName');
      if (
        !nameEl.value.trim() ||
        (Profile.isStockAgentName && Profile.isStockAgentName(nameEl.value))
      ) {
        nameEl.value = Profile.pickAgentNameForColor(nextColor);
      }
      scheduleSave();
    }

    function ensureAgentColorPicker(selected) {
      var host = document.getElementById('profileAgentColor');
      if (!host) return;
      if (agentColorPicker && typeof agentColorPicker.setValue === 'function') {
        agentColorPicker.setValue(selected || 'orange');
        return;
      }
      agentColorPicker = Profile.mountAgentColorPicker(host, {
        value: selected || 'orange',
        onChange: onAgentColorPicked
      });
    }

    function fillSelect(selectEl, keys, labels, current) {
      selectEl.replaceChildren();
      keys.forEach(function (key) {
        var opt = document.createElement('option');
        opt.value = key;
        opt.textContent = labels[key] || key;
        if (key === current) opt.selected = true;
        selectEl.appendChild(opt);
      });
    }

    function renderFeatures(features) {
      var wrap = document.getElementById('profileFeatures');
      wrap.replaceChildren();
      featureChecks = {};
      Profile.FEATURE_KEYS.forEach(function (key) {
        var label = document.createElement('label');
        label.className = 'tp-statut-toggle';
        var input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = features[key] !== false;
        input.dataset.feature = key;
        featureChecks[key] = input;
        label.appendChild(input);
        var span = document.createElement('span');
        span.textContent = Profile.FEATURE_LABELS[key] || key;
        label.appendChild(span);
        wrap.appendChild(label);
      });
    }

    function readForm() {
      var features = {};
      Profile.FEATURE_KEYS.forEach(function (key) {
        features[key] = featureChecks[key] ? !!featureChecks[key].checked : true;
      });
      return Profile.normalizeProfile({
        displayName: document.getElementById('profileDisplayName').value,
        role: document.getElementById('profileRole').value,
        notes: document.getElementById('profileNotes').value,
        language: current.language,
        dialect: current.dialect,
        tone: document.getElementById('profileTone').value,
        agentStatus: document.getElementById('profileAgentStatus').value,
        agentName: document.getElementById('profileAgentName').value,
        agentPersonality: document.getElementById('profileAgentPersonality').value,
        agentColor: getAgentColorValue(),
        features: features,
        // Edited elsewhere in Settings: keep the stored value.
        experimental: current.experimental
      });
    }

    function writeForm(profile) {
      var p = Profile.ensureAgentIdentity(profile).profile;
      current = p;
      document.getElementById('profileDisplayName').value = p.displayName;
      document.getElementById('profileRole').value = p.role;
      document.getElementById('profileNotes').value = p.notes;
      document.getElementById('profileAgentName').value = p.agentName;
      document.getElementById('profileAgentPersonality').value = p.agentPersonality;
      ensureAgentColorPicker(p.agentColor);
      fillSelect(
        document.getElementById('profileTone'),
        Profile.TONE_KEYS,
        Profile.TONE_LABELS,
        p.tone
      );
      fillSelect(
        document.getElementById('profileAgentStatus'),
        Profile.AGENT_STATUS_KEYS,
        Profile.AGENT_STATUS_LABELS,
        p.agentStatus
      );
      renderFeatures(p.features);
      resize();
    }

    function rememberStatus(value) {
      try {
        localStorage.setItem('trello-priority-powerup/agent-status', value || 'standard');
      } catch (e) { /* ignore */ }
    }

    async function persist() {
      try {
        // Reload first: other Settings sections write to the same profile.
        current = await Profile.load(t);
        var saved = await Profile.save(t, readForm());
        current = saved;
        rememberStatus(saved.agentStatus);
        setStatus('Profil enregistré.');
      } catch (err) {
        console.error('UserProfile.save failed', err);
        setStatus('Enregistrement impossible.', true);
      }
    }

    function scheduleSave() {
      if (!current) return;
      setStatus('');
      clearTimeout(saveTimer);
      saveTimer = setTimeout(persist, 450);
    }

    document.getElementById('profileReset').addEventListener('click', function () {
      clearTimeout(saveTimer);
      Profile.reset(t)
        .then(function (blank) {
          writeForm(blank);
          rememberStatus('standard');
          setStatus('Profil réinitialisé.');
        })
        .catch(function (err) {
          console.error('UserProfile.reset failed', err);
          setStatus('Réinitialisation impossible.', true);
        });
    });

    [
      'profileDisplayName',
      'profileRole',
      'profileNotes',
      'profileAgentName',
      'profileAgentPersonality',
      'profileTone',
      'profileAgentStatus'
    ].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('change', scheduleSave);
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        el.addEventListener('input', scheduleSave);
      }
    });

    document.getElementById('profileAgentReroll').addEventListener('click', function () {
      var color = getAgentColorValue();
      document.getElementById('profileAgentName').value =
        Profile.pickAgentNameForColor(color);
      scheduleSave();
    });

    document
      .getElementById('profileAgentPersonalityReroll')
      .addEventListener('click', function () {
        var el = document.getElementById('profileAgentPersonality');
        el.value = Profile.pickRandomAgentPersonality(el.value);
        scheduleSave();
      });

    document.getElementById('profileFeatures').addEventListener('change', scheduleSave);

    function fillList(id, lines) {
      var ul = document.getElementById(id);
      ul.replaceChildren();
      ul.hidden = !lines.length;
      lines.forEach(function (text) {
        var li = document.createElement('li');
        li.textContent = text;
        ul.appendChild(li);
      });
    }

    function renderHumanSheet(memory) {
      var sheet = Profile.humanSheetFromMemory
        ? Profile.humanSheetFromMemory(memory)
        : { durable: [], state: [] };
      fillList('settingsHumanSheetDurable', sheet.durable);
      fillList('settingsHumanSheetState', sheet.state);
      document.getElementById('settingsHumanSheetEmpty').hidden =
        sheet.durable.length + sheet.state.length > 0;
    }

    // The account menu links to #profileSettingsSection.
    function reveal() {
      if (location.hash !== '#profileSettingsSection') return;
      var section = document.getElementById('profileSettingsSection');
      section.open = true;
      section.scrollIntoView({ block: 'start' });
    }
    global.addEventListener('hashchange', reveal);

    Profile.load(t)
      .then(writeForm)
      .catch(function (err) {
        console.error('UserProfile.load failed', err);
        writeForm(Profile.emptyProfile());
        setStatus('Chargement du profil impossible : valeurs par défaut.', true);
      })
      .then(reveal);

    Promise.resolve(global.AgentMemory && global.AgentMemory.load(t))
      .catch(function (err) {
        console.error('Settings human sheet load failed', err);
        return null;
      })
      .then(renderHumanSheet);

    if (global.ProfileDirectory) {
      var shared = { setStatus: setStatus, resize: resize };
      global.ProfileDirectory.people(t, shared);
      global.ProfileDirectory.places(t, shared);
    }
  }

  global.ProfileSettings = { mount: mount };
})(window);
