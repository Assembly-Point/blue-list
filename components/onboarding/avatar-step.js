/*
 * Role: the onboarding "Avatar" step, a short version of the assistant settings: a blueberry preview, the name and
 * the colour. Face shape and personality stay in Paramètres.
 *
 *   AvatarStep.create(profile, save) → element; save(patch) stores the profile.
 */
(function (global) {
  'use strict';

  function berry(Profile, color) {
    var p = Profile.agentColorPalette(color);
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" aria-hidden="true">' +
      '<defs><radialGradient id="obBerry" cx="35%" cy="30%" r="70%">' +
      '<stop offset="0%" stop-color="' + p.hi + '"/><stop offset="55%" stop-color="' + p.mid + '"/>' +
      '<stop offset="100%" stop-color="' + p.lo + '"/></radialGradient></defs>' +
      '<circle cx="20" cy="20" r="20" fill="url(#obBerry)"/>' +
      '<ellipse cx="14.2" cy="18" rx="2.35" ry="2.7" fill="#2a211c"/><ellipse cx="25.8" cy="18" rx="2.35" ry="2.7" fill="#2a211c"/>' +
      '<circle cx="15" cy="17" r="0.7" fill="#fff"/><circle cx="26.6" cy="17" r="0.7" fill="#fff"/>' +
      '<path d="M14.4 24.4c1.8 2.4 4.2 3.5 5.6 3.5s3.8-1.1 5.6-3.5" fill="none" stroke="#2a211c" stroke-width="1.55" stroke-linecap="round"/>' +
      Profile.BERRY_CROWN + '</svg>';
  }

  function create(profile, save) {
    var Profile = global.UserProfile;
    var doc = global.document;
    var root = doc.createElement('div');
    root.className = 'ob-avatar';

    var preview = doc.createElement('div');
    preview.innerHTML = berry(Profile, profile.agentColor);

    var field = doc.createElement('label');
    field.className = 'ob-field';
    var label = doc.createElement('span');
    label.className = 'ob-label';
    label.textContent = 'Nom de l’assistant';
    var name = doc.createElement('input');
    name.className = 'tp-input';
    name.maxLength = Profile.MAX_AGENT_NAME;
    name.value = profile.agentName || '';
    name.addEventListener('change', function () {
      name.value = name.value.trim() || 'Blue';
      save({ agentName: name.value });
    });
    field.append(label, name);

    var colors = doc.createElement('div');
    Profile.mountAgentColorPicker(colors, {
      value: profile.agentColor,
      onChange: function (color) {
        preview.innerHTML = berry(Profile, color);
        save({ agentColor: color });
      },
    });

    root.append(preview, colors, field);
    return root;
  }

  global.AvatarStep = { create: create };
})(typeof window !== 'undefined' ? window : this);
