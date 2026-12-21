// Personnes directory editor, shown in the "Personnes" section of Settings.
(function (global) {
  'use strict';
  var NS = global.ProfileDirectory || (global.ProfileDirectory = {});

  NS.splitChipField = function (value) {
    return String(value || '')
      .split(/[,;|/]/)
      .map(function (s) {
        return s.trim();
      })
      .filter(Boolean);
  };

  NS.people = function (t, ui) {
    var PeopleApi = global.People;
    if (!PeopleApi) return;
    var setStatus = ui.setStatus;
    var resize = ui.resize;
    var peopleDirectory = PeopleApi.emptyDirectory();
    var peopleEditingId = null;
    var peopleSaveTimer = null;

    /* -- People directory UI -- */
    function schedulePeopleSave() {
      if (!PeopleApi) return;
      clearTimeout(peopleSaveTimer);
      peopleSaveTimer = setTimeout(function () {
        persistPeople(true).catch(function () {});
      }, 450);
    }

    async function persistPeople(showOk) {
      if (!PeopleApi) return peopleDirectory;
      try {
        peopleDirectory = await PeopleApi.save(t, peopleDirectory);
        // Keep board Hors Trello catalog in sync (shared person-* ids).
        if (
          window.PriorityTrello &&
          typeof PriorityTrello.getCustomAssigneeCatalog === 'function' &&
          typeof PriorityTrello.saveCustomAssigneeCatalog === 'function' &&
          typeof PeopleApi.mergeIntoAssigneeCatalog === 'function'
        ) {
          try {
            var catalog = await PriorityTrello.getCustomAssigneeCatalog(t);
            var merged = PeopleApi.mergeIntoAssigneeCatalog(
              catalog,
              peopleDirectory
            );
            if (merged && merged.changed) {
              await PriorityTrello.saveCustomAssigneeCatalog(t, merged.catalog);
            }
          } catch (syncErr) {
            console.error('People → Hors Trello sync failed', syncErr);
          }
        }
        renderPeopleList();
        if (showOk) setStatus('Personnes enregistrées.');
        return peopleDirectory;
      } catch (err) {
        console.error('People.save failed', err);
        setStatus('Enregistrement des personnes impossible.', true);
        throw err;
      }
    }

    function metaLine(person) {
      var bits = [];
      if (person.email) bits.push(person.email);
      if (person.phone) bits.push(person.phone);
      return bits.join(' · ');
    }

    function renderPeopleList() {
      var list = document.getElementById('peopleList');
      if (!list || !PeopleApi) return;
      list.replaceChildren();
      var people = (peopleDirectory && peopleDirectory.people) || [];

      if (peopleEditingId === '__new__') {
        list.appendChild(buildPeopleEditor(null));
      }

      if (!people.length && peopleEditingId !== '__new__') {
        var empty = document.createElement('p');
        empty.className = 'tp-people-empty';
        empty.textContent =
          'Personne pour l’instant. Ajoute ta boss, un client… ou laisse l’assistant te demander quand tu en parles.';
        list.appendChild(empty);
        resize();
        return;
      }

      people.forEach(function (person) {
        if (peopleEditingId === person.id) {
          list.appendChild(buildPeopleEditor(person));
        } else {
          list.appendChild(buildPeopleCard(person));
        }
      });
      resize();
    }

    function buildPeopleCard(person) {
      var card = document.createElement('div');
      card.className = 'tp-people-card';
      card.setAttribute('role', 'listitem');

      var avatar = document.createElement('span');
      avatar.className = 'tp-people-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = PeopleApi.initialsFromName(person.name);
      card.appendChild(avatar);

      var body = document.createElement('div');
      body.className = 'tp-people-body';

      var nameRow = document.createElement('div');
      nameRow.className = 'tp-people-name-row';
      var nameEl = document.createElement('span');
      nameEl.className = 'tp-people-name';
      nameEl.textContent = person.name;
      nameRow.appendChild(nameEl);
      if (person.roles && person.roles[0]) {
        var roleChip = document.createElement('span');
        roleChip.className = 'tp-people-role-chip';
        roleChip.textContent = person.roles[0];
        nameRow.appendChild(roleChip);
      } else if (person.relation) {
        var relChip = document.createElement('span');
        relChip.className = 'tp-people-role-chip';
        relChip.textContent = person.relation;
        nameRow.appendChild(relChip);
      }
      body.appendChild(nameRow);

      var meta = metaLine(person);
      if (meta) {
        var metaEl = document.createElement('div');
        metaEl.className = 'tp-people-meta';
        metaEl.textContent = meta;
        body.appendChild(metaEl);
      }

      var chips = [];
      if (person.relation) chips.push(person.relation);
      if (person.aliases && person.aliases.length) {
        person.aliases.forEach(function (a) {
          if (!person.relation || a.toLowerCase() !== person.relation.toLowerCase()) {
            chips.push(a);
          }
        });
      }
      if (chips.length) {
        var aliases = document.createElement('div');
        aliases.className = 'tp-people-aliases';
        chips.slice(0, 8).forEach(function (a) {
          var chip = document.createElement('span');
          chip.className = 'tp-people-alias-chip';
          chip.textContent = a;
          aliases.appendChild(chip);
        });
        body.appendChild(aliases);
      }

      card.appendChild(body);

      var actions = document.createElement('div');
      actions.className = 'tp-people-actions';
      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'tp-people-icon-btn';
      editBtn.title = 'Modifier';
      editBtn.setAttribute('aria-label', 'Modifier ' + person.name);
      editBtn.innerHTML = '<i class="ti ti-pencil" aria-hidden="true"></i>';
      editBtn.addEventListener('click', function () {
        peopleEditingId = person.id;
        renderPeopleList();
      });
      actions.appendChild(editBtn);

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tp-people-icon-btn is-danger';
      delBtn.title = 'Supprimer';
      delBtn.setAttribute('aria-label', 'Supprimer ' + person.name);
      delBtn.innerHTML = '<i class="ti ti-trash" aria-hidden="true"></i>';
      delBtn.addEventListener('click', function () {
        peopleDirectory = PeopleApi.remove(peopleDirectory, { id: person.id });
        if (peopleEditingId === person.id) peopleEditingId = null;
        renderPeopleList();
        schedulePeopleSave();
      });
      actions.appendChild(delBtn);
      card.appendChild(actions);
      return card;
    }

    function buildPeopleEditor(person) {
      var card = document.createElement('div');
      card.className = 'tp-people-card is-editing';
      card.setAttribute('role', 'listitem');

      var editor = document.createElement('div');
      editor.className = 'tp-people-editor';

      function field(labelText, id, opts) {
        opts = opts || {};
        var label = document.createElement('label');
        label.className = 'tp-profile-field';
        var span = document.createElement('span');
        span.className = 'tp-profile-field-label';
        span.textContent = labelText;
        label.appendChild(span);
        var input = document.createElement(opts.textarea ? 'textarea' : 'input');
        input.className = opts.textarea ? 'tp-input tp-textarea' : 'tp-input';
        input.id = id;
        if (!opts.textarea) {
          input.type = opts.type || 'text';
          input.autocomplete = opts.autocomplete || 'off';
        } else {
          input.rows = opts.rows || 2;
        }
        if (opts.maxlength) input.maxLength = opts.maxlength;
        if (opts.placeholder) input.placeholder = opts.placeholder;
        if (opts.value) input.value = opts.value;
        label.appendChild(input);
        if (opts.hint) {
          var hint = document.createElement('p');
          hint.className = 'tp-people-chip-input-hint';
          hint.textContent = opts.hint;
          label.appendChild(hint);
        }
        editor.appendChild(label);
        return input;
      }

      var nameInput = field('Nom', 'peopleEditName', {
        value: (person && person.name) || '',
        placeholder: 'ex. Sylviane Mailhot',
        maxlength: PeopleApi.MAX_NAME,
        autocomplete: 'name'
      });
      var relationInput = field('Relation avec toi', 'peopleEditRelation', {
        value: (person && person.relation) || '',
        placeholder: 'ex. ma boss, mon collègue, client',
        hint: 'L’assistant s’en sert pour « ma boss » → ce contact.',
        maxlength: PeopleApi.MAX_RELATION || 80
      });
      var rolesInput = field('Rôles', 'peopleEditRoles', {
        value: person && person.roles ? person.roles.join(', ') : '',
        placeholder: 'ex. Directrice, N+1',
        maxlength: 120
      });
      var aliasesInput = field('Alias (optionnel)', 'peopleEditAliases', {
        value: (function () {
          if (!person || !person.aliases || !person.aliases.length) return '';
          var seeded = {};
          if (PeopleApi.aliasesFromRelation && person.relation) {
            PeopleApi.aliasesFromRelation(person.relation).forEach(function (s) {
              seeded[String(s).toLowerCase()] = true;
            });
          }
          return person.aliases
            .filter(function (a) {
              return !seeded[String(a).toLowerCase()];
            })
            .join(', ');
        })(),
        placeholder: 'ex. SM, Sylviane',
        hint: 'Surnoms en plus de la relation. La relation remplit déjà boss / patron…',
        maxlength: 200
      });
      var emailInput = field('Courriel', 'peopleEditEmail', {
        type: 'email',
        value: (person && person.email) || '',
        placeholder: 'ex. jane@exemple.com',
        maxlength: 120,
        autocomplete: 'email'
      });
      var phoneInput = field('Téléphone', 'peopleEditPhone', {
        type: 'tel',
        value: (person && person.phone) || '',
        placeholder: 'ex. 819-555-0199 poste 2252',
        maxlength: 40,
        autocomplete: 'tel'
      });
      var notesInput = field('Notes', 'peopleEditNotes', {
        textarea: true,
        value: (person && person.notes) || '',
        placeholder: 'ex. Préfère Teams, dispo le mardi…',
        maxlength: PeopleApi.MAX_NOTES
      });

      var actions = document.createElement('div');
      actions.className = 'tp-people-editor-actions';
      var saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'tp-button';
      saveBtn.textContent = 'Enregistrer';
      saveBtn.addEventListener('click', function () {
        var name = nameInput.value.trim();
        if (!name) {
          setStatus('Le nom est obligatoire.', true);
          nameInput.focus();
          return;
        }
        var patch = {
          name: name,
          relation: relationInput.value.trim(),
          aliases: NS.splitChipField(aliasesInput.value),
          roles: NS.splitChipField(rolesInput.value),
          email: emailInput.value.trim(),
          phone: phoneInput.value.trim(),
          notes: notesInput.value.trim()
        };
        if (person && person.id) patch.id = person.id;
        peopleDirectory = PeopleApi.upsert(peopleDirectory, patch);
        peopleEditingId = null;
        renderPeopleList();
        schedulePeopleSave();
      });
      actions.appendChild(saveBtn);

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'tp-button tp-button--secondary';
      cancelBtn.textContent = 'Annuler';
      cancelBtn.addEventListener('click', function () {
        peopleEditingId = null;
        renderPeopleList();
      });
      actions.appendChild(cancelBtn);
      editor.appendChild(actions);

      card.appendChild(editor);
      setTimeout(function () {
        nameInput.focus();
        resize();
      }, 0);
      return card;
    }

    var peopleAddBtn = document.getElementById('peopleAddBtn');
    if (peopleAddBtn) {
      peopleAddBtn.addEventListener('click', function () {
        peopleEditingId = '__new__';
        renderPeopleList();
      });
    }

    PeopleApi.load(t)
      .then(function (dir) {
        peopleDirectory = dir;
      })
      .catch(function (err) {
        console.error('People.load failed', err);
      })
      .then(renderPeopleList);
  };
})(window);
