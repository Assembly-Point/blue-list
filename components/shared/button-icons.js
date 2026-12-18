/**
 * Gives every text-only button the icon of its verb, in every view, including buttons built later.
 * Buttons that already hold an element (icon, chip, swatch) are left alone, as are labels that are
 * not actions (names, filter values). data-no-icon opts a button out.
 */
(function (global) {
  // First match wins. `+` stays reserved for creating or adding an item.
  const RULES = [
    [/^(ajouter|créer|nouveau|nouvelle|add|create|new)\b/, 'plus'],
    [/^(annuler|fermer|plus tard|ignorer|cancel|close|dismiss)\b/, 'x'],
    [/^(supprimer|retirer|effacer|vider|delete|remove|clear)\b/, 'trash'],
    [/^(enregistrer|sauvegarder|confirmer|valider|appliquer|accepter|terminer|terminé|ok\b|oui\b|save|confirm|apply|done)/, 'check'],
    [/^(actualiser|recharger|réessayer|réinitialiser|synchroniser|détecter|regénérer|régénérer|refresh|reload|retry|reset|sync)/, 'refresh'],
    [/^(modifier|renommer|changer|choisir|définir|personnaliser|edit|rename|choose)/, 'pencil'],
    [/^(copier|dupliquer|copy|duplicate)\b/, 'copy'],
    [/^(connecter|autoriser|se connecter|connexion|connect|authorize|sign in)/, 'plug-connected'],
    [/^(déconnecter|se déconnecter|disconnect|sign out)/, 'plug-connected-x'],
    [/^(afficher|voir|ouvrir|consulter|show|view|open)\b/, 'eye'],
    [/^(masquer|cacher|hide)\b/, 'eye-off'],
    [/^(précédent|retour|back|previous)\b/, 'arrow-left'],
    [/^(suivant|continuer|next|continue)\b/, 'arrow-right'],
    [/^(commencer|démarrer|lancer|reprendre|exécuter|start|run|resume)\b/, 'player-play'],
    [/^(pause|arrêter|suspendre|stop)\b/, 'player-pause'],
    [/^(envoyer|send)\b/, 'send'],
    [/^(importer|téléverser|import|upload)\b/, 'upload'],
    [/^(exporter|télécharger|export|download)\b/, 'download'],
    [/^(rechercher|chercher|search)\b/, 'search'],
    [/^(archiver|archive)\b/, 'archive'],
    [/^(restaurer|rétablir|restore|redo)\b/, 'arrow-back-up'],
    [/^(générer|suggérer|proposer|analyser|évaluer|generate|suggest)\b/, 'sparkles'],
  ];

  // Noun labels only get an icon inside a toggle group or dropdown, where every option is a choice.
  const CHOICES = [
    [/^(carte|card|map)s?$/, 'map-2'],
    [/^(projet|project)s?$/, 'stack-2'],
    [/^(tâche|task)s?$/, 'checkbox'],
    [/^(liste|list)$/, 'list'],
    [/^(tableau|table)$/, 'table'],
    [/^(kanban|colonnes|board)$/, 'layout-kanban'],
    [/^(gantt|chronologie|timeline)$/, 'chart-gantt'],
    [/^(mindmap|carte mentale)$/, 'binary-tree-2'],
    [/^(document|doc)s?$/, 'file-text'],
    [/^(entité|entity|entités|entities)$/, 'tag'],
    [/^(personne|person|people|personnes)$/, 'user'],
    [/^(lieu|place|lieux|places)$/, 'map-pin'],
    [/^(jour|day|aujourd.hui|today)$/, 'calendar-event'],
    [/^(semaine|week)$/, 'calendar-week'],
    [/^(mois|month)$/, 'calendar-month'],
    [/^(année|year|trimestre|quarter)$/, 'calendar-stats'],
    [/^(tout|toutes?|all)$/, 'list-details'],
    [/^(clair|light)$/, 'sun'],
    [/^(sombre|dark)$/, 'moon'],
    [/^(auto|système|system)$/, 'device-desktop'],
    [/^(information|info|détails|details)$/, 'info-circle'],
    [/^(propriétés|properties|options|paramètres|settings)$/, 'adjustments'],
    [/^(texte|text)$/, 'text-size'],
    [/^(aperçu|preview)$/, 'eye'],
    [/^(priorité|priority)$/, 'flag'],
    [/^(date|échéance|due)$/, 'calendar'],
    [/^(statut|status)$/, 'progress'],
    [/^(historique|history)$/, 'history'],
    [/^(oui|non|yes|no)$/, ''],
  ];
  const GROUP = '[role=radiogroup],[role=group],[role=tablist],[role=menu],[role=listbox],[class*="seg"],[class*="zoom"],[class*="range"],[class*="toggle"],[class*="switch"],[class*="tabs"],[class*="dropdown"],[class*="menu"]';

  function iconFor(label, inGroup) {
    const text = String(label || '').trim().toLowerCase();
    const rule = text && RULES.find(([pattern]) => pattern.test(text));
    if (rule || !inGroup) return rule ? rule[1] : '';
    const choice = CHOICES.find(([pattern]) => pattern.test(text));
    return choice ? choice[1] : '';
  }

  function decorate(button) {
    if (button.children.length || button.hasAttribute('data-no-icon')) return;
    const name = iconFor(button.textContent, !!button.closest(GROUP));
    if (!name) return;
    const icon = button.ownerDocument.createElement('i');
    icon.className = `ti ti-${name} bl-bi`;
    icon.setAttribute('aria-hidden', 'true');
    button.prepend(icon);
  }

  const PICK = 'button,[role=menuitem],[role=option],[role=tab]';

  function scan(node) {
    if (!node || node.nodeType !== 1) return;
    const own = node.closest(PICK);
    if (own) decorate(own);
    else node.querySelectorAll(PICK).forEach(decorate);
  }

  global.ButtonIcons = { iconFor, scan };

  const doc = global.document;
  if (!doc || !doc.documentElement || !global.MutationObserver) return;
  const style = doc.createElement('style');
  style.textContent = '.bl-bi{margin-right:.4em;vertical-align:-.1em}';
  (doc.head || doc.documentElement).appendChild(style);
  // A label rewritten through textContent drops the icon: the record's target puts it back.
  new global.MutationObserver((records) => {
    records.forEach((record) => {
      scan(record.target);
      record.addedNodes.forEach(scan);
    });
  }).observe(doc.documentElement, { childList: true, subtree: true });
  scan(doc.documentElement);
})(window);
