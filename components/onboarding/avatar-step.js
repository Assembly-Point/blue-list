/*
 * Role: the onboarding "Avatar" step, a short version of the assistant settings: a blueberry preview, the name and
 * the colour. Face shape and personality stay in Paramètres.
 *
 *   AvatarStep.create(profile, save) → element; save(patch) stores the profile.
 */
(function (global) {
  'use strict';

  function berry(Profile, color) {
    return Profile.berryAvatarSvg(color, { size: 112 });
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
