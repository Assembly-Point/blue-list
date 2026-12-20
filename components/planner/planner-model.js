/*
 * Role: the background planner's pure logic (no DOM, no network, no Trello). When a task is created, a strong model
 * reads it and proposes a fuller version: spelling fixed in the title, a short description, subtasks in the order
 * they will be done, impact, ease, urgency, an estimate and a due date when the words give one. This file builds the
 * prompt, reads the reply, and decides what may be written. It never overwrites what the person typed: a field is
 * filled only when it is empty, and the title only changes for a spelling fix. Exposes window.TaskPlannerModel.
 */
(function (global) {
  'use strict';

  var URGENCIES = ['aucun', 'bientot', 'assez-vite', 'vite', 'au-plus-vite'];
  var MAX_SUBTASKS = 6;
  var MIN_SUBTASKS = 3;
  var SIMPLE_TITLE_WORDS = 4; // a short title with no description is one action, not a project
  var MAX_DESC = 240;
  var MAX_TITLE = 200;
  var MAX_MINUTES = 60 * 8 * 20; // twenty working days: past that the guess is noise

  function str(v) { return typeof v === 'string' ? v.trim() : ''; }

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  /** 0 to 10 in half steps, or null. */
  function axis(v) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    if (!isFinite(n)) return null;
    return Math.round(clamp(n, 0, 10) * 2) / 2;
  }

  function minutes(v) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    if (!isFinite(n) || n <= 0) return null;
    return Math.round(clamp(n, 5, MAX_MINUTES));
  }

  function isoDay(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(v));
    if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? m[0] : '';
  }

  /** Levenshtein distance, case kept: the guard that keeps a "spelling fix" from becoming a rewrite. */
  function distance(a, b) {
    if (a === b) return 0;
    var prev = [];
    var j;
    for (j = 0; j <= b.length; j++) prev.push(j);
    for (var i = 1; i <= a.length; i++) {
      var row = [i];
      for (j = 1; j <= b.length; j++) {
        row.push(Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      }
      prev = row;
    }
    return prev[b.length];
  }

  /**
   * True when `fixed` reads as `typed` with its spelling, accents or capitals corrected, not as a new title:
   * at most a quarter of the characters change (and at least 1, at most 12), and every original word that was
   * long enough to matter still starts the same way.
   */
  function isSpellingFix(typed, fixed) {
    typed = str(typed);
    fixed = str(fixed);
    if (!typed || !fixed || typed === fixed) return false;
    var d = distance(typed.toLowerCase(), fixed.toLowerCase());
    var budget = Math.min(12, Math.max(1, Math.floor(typed.length / 4)));
    if (d > budget) return false;
    var a = typed.split(/\s+/).length;
    var b = fixed.split(/\s+/).length;
    return Math.abs(a - b) <= 1;
  }

  /**
   * The chat messages for one card. `snap`: { name, desc, due, list, lists, subtasks, inputs, estimate,
   * neighbours, today, language, profileNotes }.
   */
  function buildMessages(snap) {
    snap = snap || {};
    var context = {
      today: snap.today || '',
      card: {
        title: str(snap.name),
        description: str(snap.desc).slice(0, 1500),
        due: snap.due || '',
        status: snap.list || '',
        subtasks: (snap.subtasks || []).slice(0, 20),
        impact: snap.inputs && snap.inputs.impact != null ? snap.inputs.impact : null,
        ease: snap.inputs && snap.inputs.ease != null ? snap.inputs.ease : null,
        urgency: (snap.inputs && snap.inputs.empressement) || '',
        estimateMinutes: snap.estimate || null,
      },
      statuses: (snap.lists || []).slice(0, 20),
      otherTasksOnBoard: (snap.neighbours || []).slice(0, 25),
      notesAboutThePerson: str(snap.profileNotes).slice(0, 600),
    };
    var system = [
      'Tu es le planificateur de Blue List. Une tâche vient d’être créée ; tu la complètes en arrière-plan, sans conversation.',
      'Réponds uniquement par un objet JSON :',
      '{"language":"fr|en|…","title":"…","description":"…","subtasks":[{"text":"…","minutes":30}],"impact":0-10,"ease":0-10,"urgency":"' +
        URGENCIES.join('|') +
        '","estimateMinutes":60,"due":"AAAA-MM-JJ ou vide"}',
      'Règles :',
      '- Langue (critique) : commence par repérer la langue dans laquelle la personne a écrit le titre (et la description si elle existe) et mets son code dans "language". Écris ensuite TOUT (description, sous-tâches) dans cette langue exacte, même si ces consignes sont en français : titre en anglais = tout en anglais, titre en français = tout en français. Ne mélange jamais deux langues. Si le titre est trop court pour trancher (un nom propre), prends la langue des autres tâches du tableau (otherTasksOnBoard) puis ' + (snap.language || 'français québécois') + '. Typographie québécoise en français, aucun tiret cadratin.',
      '- title : le titre tapé, avec seulement l’orthographe, les accents et les majuscules corrigés. Même sens, mêmes mots. S’il est déjà correct, renvoie-le tel quel.',
      '- Règle d’or : n’invente rien. Tu ne sais pas ce que la personne sait, a ou a déjà fait (un numéro de téléphone, une adresse, un compte, un outil). Ne suppose jamais un manque (« trouver le numéro de Kate », « créer un compte ») : une étape qui n’est pas dite dans le titre ou le contexte n’existe pas.',
      '- description : vide par défaut. Une seule phrase courte, seulement si elle ajoute un fait utile tiré du titre ou du contexte. Jamais de remplissage ni de reformulation du titre.',
      '- subtasks : liste vide par défaut. Une tâche d’une seule action (« Appeler Kate », « Ranger la chambre », « Acheter du lait ») n’a PAS de sous-tâches. N’en propose (3 à ' + MAX_SUBTASKS + ') que si le titre décrit clairement un projet à plusieurs étapes distinctes (« Organiser le déménagement »). Verbe d’action au début, très courtes, dans l’ordre, sans étape évidente ni supposée.',
      '- minutes : estimation réaliste par étape ; estimateMinutes : total de la tâche.',
      '- impact (0 à 10) : ce que la tâche apporte ; ease (0 à 10) : 10 = très facile et rapide.',
      '- urgency : déduite des mots (« urgent », « au plus vite », une date proche) ; « aucun » sans indice.',
      '- due : seulement si le texte donne ou implique clairement une date (« demain », « vendredi », « avant le 15 ») ; calcule-la depuis today. Sinon "".',
      '- Les champs déjà remplis dans card sont la vérité : appuie-toi dessus, ne les contredis pas.',
      'Contexte :',
      JSON.stringify(context),
    ].join('\n');
    return [
      { role: 'system', content: system },
      { role: 'user', content: 'Complète cette tâche.' },
    ];
  }

  /** The first JSON object in a reply (models sometimes wrap it in a code fence or a sentence). */
  function extractJson(text) {
    var s = String(text == null ? '' : text);
    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try { return JSON.parse(s.slice(start, end + 1)); } catch (e) { return null; }
  }

  /** A clean proposal from the model's reply, or null when it is unusable. */
  function parseReply(text) {
    var raw = typeof text === 'object' && text ? text : extractJson(text);
    if (!raw || typeof raw !== 'object') return null;
    var seen = {};
    var subtasks = (Array.isArray(raw.subtasks) ? raw.subtasks : [])
      .map(function (s) {
        var t = typeof s === 'string' ? str(s) : str(s && s.text);
        return { text: t.slice(0, 160), minutes: minutes(s && s.minutes) };
      })
      .filter(function (s) {
        var key = s.text.toLowerCase();
        if (!s.text || seen[key]) return false;
        seen[key] = true;
        return true;
      })
      .slice(0, MAX_SUBTASKS);
    var urgency = str(raw.urgency).toLowerCase();
    return {
      title: str(raw.title).slice(0, MAX_TITLE),
      description: str(raw.description).slice(0, MAX_DESC),
      subtasks: subtasks.length >= MIN_SUBTASKS ? subtasks : [],
      impact: axis(raw.impact),
      ease: axis(raw.ease),
      urgency: URGENCIES.indexOf(urgency) >= 0 ? urgency : '',
      estimateMinutes: minutes(raw.estimateMinutes),
      due: isoDay(raw.due),
    };
  }

  /**
   * What to write, given the card as it is now and the proposal. `card`: { name, desc, due, subtaskCount,
   * inputs (stored priority inputs or null), estimate }. Returns { name?, desc?, due?, subtasks?, inputs?,
   * estimate?, changes: [labels] }; `changes` is empty when there is nothing to do.
   */
  function planPatch(card, proposal, today) {
    card = card || {};
    var out = { changes: [] };
    if (!proposal) return out;
    if (isSpellingFix(card.name, proposal.title)) {
      out.name = proposal.title;
      out.changes.push('titre');
    }
    if (!str(card.desc) && proposal.description) {
      out.desc = proposal.description;
      out.changes.push('description');
    }
    var simple = !str(card.desc) && str(card.name).split(/\s+/).length <= SIMPLE_TITLE_WORDS;
    if (!card.subtaskCount && proposal.subtasks.length && !simple) {
      out.subtasks = proposal.subtasks;
      out.changes.push(proposal.subtasks.length + ' sous-tâches');
    }
    if (!card.due && proposal.due && (!today || proposal.due >= today)) {
      out.due = proposal.due;
      out.changes.push('échéance');
    }
    var stored = card.inputs || {};
    var inputs = {};
    if (stored.impact == null && proposal.impact != null) inputs.impact = proposal.impact;
    if (stored.ease == null && proposal.ease != null) inputs.ease = proposal.ease;
    if ((!stored.empressement || stored.empressement === 'aucun') && proposal.urgency && proposal.urgency !== 'aucun') {
      inputs.empressement = proposal.urgency;
    }
    if (Object.keys(inputs).length) {
      out.inputs = inputs;
      out.changes.push('priorité');
    }
    if (!card.estimate && !out.subtasks && proposal.estimateMinutes) {
      out.estimate = proposal.estimateMinutes;
      out.changes.push('durée');
    }
    return out;
  }

  /** The toast line: « Titre » complétée : description, 4 sous-tâches, priorité. */
  function summary(name, changes) {
    return '\u00ab\u00a0' + (str(name) || 'Carte') + '\u00a0\u00bb compl\u00e9t\u00e9e par l\u2019IA\u00a0: ' + changes.join(', ');
  }

  global.TaskPlannerModel = {
    URGENCIES: URGENCIES,
    MAX_SUBTASKS: MAX_SUBTASKS,
    isSpellingFix: isSpellingFix,
    buildMessages: buildMessages,
    parseReply: parseReply,
    planPatch: planPatch,
    summary: summary,
  };
})(typeof window !== 'undefined' ? window : this);
