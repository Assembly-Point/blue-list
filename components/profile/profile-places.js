// Lieux directory editor, shown in the "Lieux" section of Settings.
(function (global) {
  'use strict';
  var NS = global.ProfileDirectory || (global.ProfileDirectory = {});

  NS.places = function (t, ui) {
    var PlacesApi = global.Places;
    if (!PlacesApi) return;
    var setStatus = ui.setStatus;
    var resize = ui.resize;
    var placesDirectory = PlacesApi.emptyDirectory();
    var placesEditingId = null;
    var placesSaveTimer = null;

    /* —— Places directory UI —— */
    function schedulePlacesSave() {
      if (!PlacesApi) return;
      clearTimeout(placesSaveTimer);
      placesSaveTimer = setTimeout(function () {
        persistPlaces(true).catch(function () {});
      }, 450);
    }

    async function persistPlaces(showOk) {
      if (!PlacesApi) return placesDirectory;
      try {
        placesDirectory = await PlacesApi.save(t, placesDirectory);
        if (
          window.PriorityTrello &&
          typeof PriorityTrello.getPlaceCatalog === 'function' &&
          typeof PriorityTrello.savePlaceCatalog === 'function' &&
          typeof PlacesApi.mergeIntoPlaceCatalog === 'function'
        ) {
          try {
            var catalog = await PriorityTrello.getPlaceCatalog(t);
            var merged = PlacesApi.mergeIntoPlaceCatalog(
              catalog,
              placesDirectory
            );
            if (merged && merged.changed) {
              await PriorityTrello.savePlaceCatalog(t, merged.catalog);
            }
          } catch (syncErr) {
            console.error('Places → catalog sync failed', syncErr);
          }
        }
        renderPlacesList();
        if (showOk) setStatus('Lieux enregistrés.');
        return placesDirectory;
      } catch (err) {
        console.error('Places.save failed', err);
        setStatus('Enregistrement des lieux impossible.', true);
        throw err;
      }
    }

    function renderPlacesList() {
      var list = document.getElementById('placesList');
      if (!list || !PlacesApi) return;
      list.replaceChildren();
      var places = (placesDirectory && placesDirectory.places) || [];

      if (placesEditingId === '__new__') {
        list.appendChild(buildPlacesEditor(null));
      }

      if (!places.length && placesEditingId !== '__new__') {
        var empty = document.createElement('p');
        empty.className = 'tp-people-empty';
        empty.textContent =
          'Aucun lieu pour l’instant. Ajoute ta maison, ton bureau, le chalet… ou laisse l’assistant te demander.';
        list.appendChild(empty);
        resize();
        return;
      }

      places.forEach(function (place) {
        if (placesEditingId === place.id) {
          list.appendChild(buildPlacesEditor(place));
        } else {
          list.appendChild(buildPlacesCard(place));
        }
      });
      resize();
    }

    function buildPlacesCard(place) {
      var card = document.createElement('div');
      card.className = 'tp-people-card';
      card.setAttribute('role', 'listitem');

      var avatar = document.createElement('span');
      avatar.className = 'tp-people-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.innerHTML = '<i class="ti ti-map-pin" aria-hidden="true"></i>';
      card.appendChild(avatar);

      var body = document.createElement('div');
      body.className = 'tp-people-body';

      var nameRow = document.createElement('div');
      nameRow.className = 'tp-people-name-row';
      var nameEl = document.createElement('span');
      nameEl.className = 'tp-people-name';
      nameEl.textContent = place.name;
      nameRow.appendChild(nameEl);
      if (place.kind) {
        var kindChip = document.createElement('span');
        kindChip.className = 'tp-people-role-chip';
        kindChip.textContent = place.kind;
        nameRow.appendChild(kindChip);
      }
      body.appendChild(nameRow);

      var geoBits = [];
      if (place.address) geoBits.push(place.address);
      if (typeof place.lat === 'number' && typeof place.lng === 'number') {
        geoBits.push(place.lat.toFixed(5) + ', ' + place.lng.toFixed(5));
      }
      if (geoBits.length) {
        var geoEl = document.createElement('div');
        geoEl.className = 'tp-people-meta';
        var geoIcon = document.createElement('i');
        geoIcon.className = 'ti ti-current-location';
        geoIcon.setAttribute('aria-hidden', 'true');
        geoEl.appendChild(geoIcon);
        var mapsHref = PlacesApi.mapsUrl ? PlacesApi.mapsUrl(place) : '';
        var geoText = document.createElement(mapsHref ? 'a' : 'span');
        geoText.textContent = ' ' + geoBits.join(' · ');
        if (mapsHref) {
          geoText.href = mapsHref;
          geoText.target = '_blank';
          geoText.rel = 'noopener noreferrer';
        }
        geoEl.appendChild(geoText);
        body.appendChild(geoEl);
      }

      if (place.notes) {
        var metaEl = document.createElement('div');
        metaEl.className = 'tp-people-meta';
        metaEl.textContent = place.notes;
        body.appendChild(metaEl);
      }

      if (place.aliases && place.aliases.length) {
        var aliases = document.createElement('div');
        aliases.className = 'tp-people-aliases';
        place.aliases.slice(0, 8).forEach(function (a) {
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
      editBtn.setAttribute('aria-label', 'Modifier ' + place.name);
      editBtn.innerHTML = '<i class="ti ti-pencil" aria-hidden="true"></i>';
      editBtn.addEventListener('click', function () {
        placesEditingId = place.id;
        renderPlacesList();
      });
      actions.appendChild(editBtn);

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'tp-people-icon-btn is-danger';
      delBtn.title = 'Supprimer';
      delBtn.setAttribute('aria-label', 'Supprimer ' + place.name);
      delBtn.innerHTML = '<i class="ti ti-trash" aria-hidden="true"></i>';
      delBtn.addEventListener('click', function () {
        placesDirectory = PlacesApi.remove(placesDirectory, { id: place.id });
        if (placesEditingId === place.id) placesEditingId = null;
        renderPlacesList();
        schedulePlacesSave();
      });
      actions.appendChild(delBtn);
      card.appendChild(actions);
      return card;
    }

    function buildPlacesEditor(place) {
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

      var nameInput = field('Nom', 'placesEditName', {
        value: (place && place.name) || '',
        placeholder: 'ex. Maison Montréal',
        maxlength: PlacesApi.MAX_NAME
      });
      var kindInput = field('Type', 'placesEditKind', {
        value: (place && place.kind) || '',
        placeholder: 'ex. maison, travail, chalet',
        hint: 'L’assistant s’en sert pour « chez moi » / « au bureau ».',
        maxlength: PlacesApi.MAX_KIND || 40
      });
      var addressInput = field('Adresse', 'placesEditAddress', {
        value: (place && place.address) || '',
        placeholder: 'ex. 12 chemin du Lac, Val-d’Or',
        hint: 'Reste privée : jamais partagée avec le tableau.',
        maxlength: PlacesApi.MAX_ADDRESS || 200
      });
      var gpsInput = field('Coordonnées GPS', 'placesEditGps', {
        value:
          place && typeof place.lat === 'number' && typeof place.lng === 'number'
            ? place.lat + ', ' + place.lng
            : '',
        placeholder: '48.1189, -77.7828 ou lien Google Maps',
        hint: 'Colle des coordonnées ou un lien Google Maps / OpenStreetMap.'
      });
      var aliasesInput = field('Alias (optionnel)', 'placesEditAliases', {
        value: (function () {
          if (!place || !place.aliases || !place.aliases.length) return '';
          var seeded = {};
          if (PlacesApi.aliasesFromKind && place.kind) {
            PlacesApi.aliasesFromKind(place.kind).forEach(function (s) {
              seeded[String(s).toLowerCase()] = true;
            });
          }
          return place.aliases
            .filter(function (a) {
              return !seeded[String(a).toLowerCase()];
            })
            .join(', ');
        })(),
        placeholder: 'ex. chez nous, le chalet',
        hint: 'Surnoms en plus du type.',
        maxlength: 200
      });
      var notesInput = field('Notes', 'placesEditNotes', {
        textarea: true,
        value: (place && place.notes) || '',
        placeholder: 'ex. Clé sous le paillasson…',
        maxlength: PlacesApi.MAX_NOTES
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
        var gpsRaw = gpsInput.value.trim();
        var gps = gpsRaw ? PlacesApi.parseCoordinates(gpsRaw) : null;
        if (gpsRaw && !gps) {
          setStatus('Coordonnées non reconnues (ex. 48.1189, -77.7828).', true);
          gpsInput.focus();
          return;
        }
        var patch = {
          name: name,
          kind: kindInput.value.trim(),
          aliases: NS.splitChipField(aliasesInput.value),
          notes: notesInput.value.trim(),
          address: addressInput.value.trim(),
          lat: gps ? gps.lat : null,
          lng: gps ? gps.lng : null
        };
        if (place && place.id) patch.id = place.id;
        placesDirectory = PlacesApi.upsert(placesDirectory, patch);
        placesEditingId = null;
        renderPlacesList();
        schedulePlacesSave();
      });
      actions.appendChild(saveBtn);

      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'tp-button tp-button--secondary';
      cancelBtn.textContent = 'Annuler';
      cancelBtn.addEventListener('click', function () {
        placesEditingId = null;
        renderPlacesList();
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

    var placesAddBtn = document.getElementById('placesAddBtn');
    if (placesAddBtn) {
      placesAddBtn.addEventListener('click', function () {
        placesEditingId = '__new__';
        renderPlacesList();
      });
    }

    PlacesApi.load(t)
      .then(function (dir) {
        placesDirectory = dir;
      })
      .catch(function (err) {
        console.error('Places.load failed', err);
      })
      .then(renderPlacesList);
  };
})(window);
