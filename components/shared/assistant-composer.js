/*
 * Role: the controls of the assistant message box, shared by the dock (assistant-dock.js) and the Assistant
 * page chat: attach files or images (button, paste, drop) and the settings chips (assistant-dock-settings.js).
 *
 *   AssistantComposer.attach({ root, host, input, t, onChange, onError }) -> api
 *     root   drop zone; host gets the bar under the text, and the file chips are inserted before it
 *     api    bar (append the send button), list(), take(), discard(list), attachments(list),
 *            prefs() (chosen settings, or null), runOptions(provider)
 */
(function (global) {
  'use strict';

  var MAX_FILE_BYTES = 10 * 1048576;
  var MAX_SHOTS = 4;
  var SHOT_EDGE = 1600;
  var IMG_RE = /^image\/(png|jpe?g|gif|webp|bmp)$/;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function icon(name) {
    var i = el('i', 'ti ti-' + name);
    i.setAttribute('aria-hidden', 'true');
    return i;
  }

  function stamp() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + 'h' + ('0' + d.getMinutes()).slice(-2);
  }

  /** Pasted screenshots are all called image.png: give them a readable, distinct name. */
  function named(file) {
    if (file.name && file.name !== 'image.png') return file;
    var ext = ((file.type || 'image/png').split('/')[1] || 'png').replace('jpeg', 'jpg');
    try { return new File([file], 'Capture ' + stamp() + '.' + ext, { type: file.type }); } catch (e) { return file; }
  }

  /** Image File → downscaled JPEG data URL for the model ('' when it cannot be decoded). */
  function toDataUrl(file) {
    return new Promise(function (resolve) {
      var url = global.URL && URL.createObjectURL ? URL.createObjectURL(file) : '';
      if (!url) return resolve('');
      var img = new Image();
      img.onload = function () {
        try {
          var k = Math.min(1, SHOT_EDGE / Math.max(img.naturalWidth, img.naturalHeight, 1));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.naturalWidth * k));
          c.height = Math.max(1, Math.round(img.naturalHeight * k));
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', 0.85));
        } catch (e) { resolve(''); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(''); };
      img.src = url;
    });
  }

  function button(title, name) {
    var b = el('button', 'ad-dock-btn');
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.appendChild(icon(name));
    return b;
  }

  function fileInput(accept) {
    var f = el('input');
    f.type = 'file';
    f.multiple = true;
    f.hidden = true;
    if (accept) f.accept = accept;
    return f;
  }

  function revoke(a) {
    if (a.thumb) try { URL.revokeObjectURL(a.thumb); } catch (e) { /* ignore */ }
  }

  function attach(opts) {
    var host = opts.host;
    var input = opts.input;
    var root = opts.root || host;
    var files = []; // { id, file, thumb }
    var seq = 0;

    var atts = el('div', 'ad-dock-atts');
    var bar = el('div', 'ad-dock-bar');
    var chips = el('div', 'ad-dock-chips');
    var picker = fileInput('');
    var photo = fileInput('image/*');
    var clip = button('Joindre des fichiers', 'paperclip');
    var photoBtn = button('Ajouter une image', 'photo');
    bar.appendChild(clip);
    bar.appendChild(photoBtn);
    bar.appendChild(chips);
    host.appendChild(bar);
    host.appendChild(picker);
    host.appendChild(photo);
    host.parentNode.insertBefore(atts, host);

    function changed() {
      if (opts.onChange) opts.onChange();
    }

    function render() {
      atts.innerHTML = '';
      atts.hidden = !files.length;
      host.classList.toggle('has-files', !!files.length);
      files.forEach(function (a) {
        var chip = el('span', 'ad-dock-att');
        chip.title = a.file.name;
        if (a.thumb) {
          var im = el('img', 'ad-dock-att-img');
          im.alt = '';
          im.src = a.thumb;
          chip.appendChild(im);
        } else {
          chip.appendChild(icon(a.file.type === 'application/pdf' ? 'file-type-pdf' : 'file'));
        }
        chip.appendChild(el('span', 'ad-dock-att-name', a.file.name));
        var x = el('button', 'ad-dock-att-x');
        x.type = 'button';
        x.title = 'Retirer';
        x.setAttribute('aria-label', 'Retirer');
        x.appendChild(icon('x'));
        x.addEventListener('click', function () {
          revoke(a);
          files = files.filter(function (f) { return f !== a; });
          render();
          input.focus();
        });
        chip.appendChild(x);
        atts.appendChild(chip);
      });
      changed();
    }

    function add(list) {
      Array.prototype.forEach.call(list || [], function (raw) {
        if (raw.size > MAX_FILE_BYTES) {
          if (opts.onError) opts.onError('« ' + raw.name + ' » dépasse 10 Mo (limite de Trello).');
          return;
        }
        var file = named(raw);
        var isImg = IMG_RE.test(file.type);
        files.push({ id: ++seq, file: file, thumb: isImg && global.URL && URL.createObjectURL ? URL.createObjectURL(file) : '' });
      });
      render();
    }

    clip.addEventListener('click', function () { picker.click(); });
    photoBtn.addEventListener('click', function () { photo.click(); });
    [picker, photo].forEach(function (field) {
      field.addEventListener('change', function () {
        add(field.files);
        field.value = '';
        input.focus();
      });
    });
    input.addEventListener('paste', function (e) {
      var fl = e.clipboardData && e.clipboardData.files;
      if (fl && fl.length) { e.preventDefault(); add(fl); }
    });
    root.addEventListener('dragover', function (e) {
      if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) {
        e.preventDefault();
        root.classList.add('is-drop');
      }
    });
    root.addEventListener('dragleave', function (e) {
      if (!root.contains(e.relatedTarget)) root.classList.remove('is-drop');
    });
    root.addEventListener('drop', function (e) {
      root.classList.remove('is-drop');
      var fl = e.dataTransfer && e.dataTransfer.files;
      if (!fl || !fl.length) return;
      e.preventDefault();
      add(fl);
      input.focus();
    });

    var cfg = global.AssistantDockSettings && global.AssistantDockPrefs
      ? global.AssistantDockSettings.attach({ bar: chips, host: host, t: opts.t })
      : null;
    atts.hidden = true;

    return {
      atts: atts,
      bar: bar,
      list: function () { return files.slice(); },
      /** Remove every file from the box and hand them to the caller. */
      take: function () {
        var out = files;
        files = [];
        render();
        return out;
      },
      /** Drop files that were sent (their previews are freed). */
      discard: function (sent) {
        sent.forEach(revoke);
        files = files.filter(function (f) { return sent.indexOf(f) < 0; });
        render();
      },
      /** What the model receives: names and types, plus the pixels of the first images. */
      attachments: function (list) {
        var shots = list.filter(function (a) { return IMG_RE.test(a.file.type); }).slice(0, MAX_SHOTS);
        return Promise.all(shots.map(function (a) { return toDataUrl(a.file); })).then(function (urls) {
          return list.map(function (a) {
            var i = shots.indexOf(a);
            return { name: a.file.name, type: a.file.type, dataUrl: i >= 0 ? urls[i] : '' };
          });
        });
      },
      prefs: function () { return cfg ? cfg.prefs() : null; },
      runOptions: function (provider) {
        return cfg ? global.AssistantDockPrefs.runOptions(cfg.prefs(), provider) : {};
      }
    };
  }

  global.AssistantComposer = { attach: attach, named: named, toDataUrl: toDataUrl, IMG_RE: IMG_RE };
})(typeof window !== 'undefined' ? window : this);
