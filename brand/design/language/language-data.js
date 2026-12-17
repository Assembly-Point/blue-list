/*
 * Role: the content of bluelist.io/brand/design/language. Every text is [French, English].
 * Change a rule or an icon here when the app changes; language.js only lays it out.
 */
window.DESIGN_LANGUAGE = {
  title: ['Langage visuel', 'Design language'],
  lede: ['Comment Blue List se présente, pourquoi, et ce qu’on réutilise.', 'How Blue List looks, why, and what we reuse.'],

  philosophy: {
    title: ['Philosophie', 'Philosophy'],
    cards: [
      ['Simple d’abord', 'Simple first', 'Le détail vient sur demande : sous-menus, repli, panneaux. L’interface parle d’elle-même, sans paragraphe d’aide.', 'Detail on demand: submenus, folding, panels. The interface speaks for itself, with no help paragraph.'],
      ['Manipulation directe', 'Direct manipulation', 'On modifie là où on voit : double-clic sur un titre, clic sur un cercle, glisser une barre. Ctrl+Z annule.', 'Edit where you look: double-click a title, click a circle, drag a bar. Ctrl+Z undoes.'],
      ['Une seule façon', 'One way', 'Une action se comporte pareil dans chaque vue, parce que le code est partagé.', 'An action behaves the same in every view, because the code is shared.'],
      ['Calme', 'Calm', 'Peu présent quand c’est peu utile : repères pâles, couleurs réservées au sens, aucun effet qui bouge sans raison.', 'Quiet when it matters less: faint placeholders, colour only for meaning, nothing moving for no reason.'],
      ['Taper d’abord', 'Type first', 'La personne écrit, les suggestions arrivent ensuite. L’IA connaît le contexte et parle un français clair.', 'The person types, suggestions come after. The AI knows the context and speaks plainly.'],
      ['Relier le pourquoi au quoi', 'Link why to what', 'De la vision à la prochaine action, sans perdre le fil.', 'From the vision to the next action without losing the thread.'],
    ],
  },

  icons: {
    title: ['Icônes et leur sens', 'Icons and their meaning'],
    note: ['Toutes viennent de vvd-icons, au trait, intégrées à l’application.', 'All come from vvd-icons, outlined, baked into the app.'],
    groups: [
      ['Statut', 'Status', [['inbox', 'Inbox', 'Inbox'], ['circle', 'À faire', 'To do'], ['half', 'En cours', 'In progress'], ['circle-check', 'Terminé', 'Done'], ['player-pause', 'Bloqué, un clic débloque', 'Blocked, click to unblock']]],
      ['Actions', 'Actions', [['plus', 'Créer ou ajouter, rien d’autre', 'Create or add, nothing else'], ['pencil', 'Choisir ou modifier', 'Choose or edit'], ['archive', 'Archiver, en haut du menu', 'Archive, top of the menu'], ['trash', 'Supprimer', 'Delete'], ['search', 'Rechercher', 'Search'], ['history', 'Historique', 'History'], ['eye-off', 'Terminés masqués', 'Done items hidden']]],
      ['Propriétés', 'Properties', [['flame', 'Urgence', 'Urgency'], ['flame-off', 'Aucune urgence', 'No urgency'], ['calendar', 'Échéance', 'Due date'], ['clock', 'Heure', 'Time'], ['user', 'Personne', 'Person'], ['map-pin', 'Lieu', 'Place'], ['folder', 'Projet', 'Project'], ['target', 'Objectif', 'Goal'], ['align-left', 'Description', 'Description']]],
      ['Estimation', 'Estimate', [['bolt', '5 min', '5 min'], ['rabbit', '15 min', '15 min'], ['biceps', '30 min', '30 min'], ['clock', '1 h', '1 h'], ['hourglass', '2 h', '2 h']]],
      ['Vues', 'Views', [['layout-dashboard', 'Dashboard', 'Dashboard'], ['sun', 'Aujourd’hui', 'Today'], ['timeline', 'Gantt', 'Gantt'], ['calendar', 'Calendrier', 'Calendar'], ['table', 'Tableau', 'Table'], ['layout-kanban', 'Kanban', 'Kanban'], ['hierarchy-2', 'Mindmap', 'Mindmap'], ['route', 'Parcours', 'Journey'], ['file-text', 'Documents', 'Documents'], ['post-it', 'Notes', 'Notes'], ['message-chatbot', 'Assistant', 'Assistant'], ['settings', 'Paramètres', 'Settings']]],
    ],
  },

  elements: {
    title: ['Éléments réutilisés', 'Reused elements'],
    note: ['Avant d’en créer un, prendre le plus proche.', 'Before creating one, take the nearest.'],
    items: [
      ['Sélecteur avec recherche', 'Searchable picker', 'linear-pick.js, raccourcis S, P, D, C'],
      ['Champs de carte', 'Card fields', 'card-fields.js'],
      ['Menu contextuel', 'Right-click menu', 'context-menu-*.js'],
      ['Nouvelle carte', 'New card', 'new-card.js, card-quick.js'],
      ['Masquer les terminés', 'Hide done', 'hide-done.js'],
      ['Icônes des listes déroulantes', 'Dropdown icons', 'select-icons.js'],
      ['Anneau et barre de progrès', 'Progress ring and bar', 'progress-ring.js'],
      ['Panneaux redimensionnables', 'Resizable panels', 'panel-resize.css'],
      ['Squelette de chargement', 'Loading skeleton', 'skeleton.js'],
      ['Couleurs, rayons, police', 'Colours, radius, font', 'tokens.css'],
    ],
  },

  colors: {
    title: ['Couleurs et formes', 'Colours and shapes'],
    note: ['Jetons du thème, clair et sombre. Rayon : 8 px pour un contrôle, 12 px pour un panneau. Police : Lexend.', 'Theme tokens, light and dark. Radius: 8 px for a control, 12 px for a panel. Font: Lexend.'],
    swatches: [['--tp-bg', 'Page', 'Page'], ['--tp-surface', 'Carte', 'Card'], ['--tp-surface-subtle', 'Creux', 'Well'], ['--tp-text', 'Texte', 'Text'], ['--tp-text-muted', 'Discret', 'Muted'], ['--tp-primary', 'Action et en cours', 'Action and in progress'], ['--tp-success', 'Terminé', 'Done'], ['--tp-danger-text', 'Bloqué, danger', 'Blocked, danger']],
  },

  rules: {
    title: ['À faire et à éviter', 'Dos and don’ts'],
    do: ['À faire', 'Do'],
    dont: ['À éviter', 'Don’t'],
    pairs: [
      ['Une colonne par propriété, alignée sur chaque ligne', 'One column per property, aligned on every row', 'Une largeur qui suit le texte', 'Width that follows the text'],
      ['Changer la couleur au survol', 'Change colour on hover', 'Déplacer ou grossir au survol', 'Move or grow on hover'],
      ['Faire passer le texte à la ligne', 'Let text wrap', 'Couper le texte ou le superposer', 'Crop or overlap text'],
      ['« Cliquer pour ajouter… », pâle et modifiable sur place', '“Click to add…”, faint and editable in place', 'Écrire « Vide »', 'Writing “Empty”'],
      ['Petits boutons avec icône', 'Small buttons with an icon', 'Boutons énormes et espace perdu', 'Huge buttons and wasted space'],
      ['Majuscule au début seulement', 'Sentence case', 'Tout en majuscules', 'All caps'],
      ['Une icône par menu, liste et onglet, alignée avec le texte', 'An icon for every menu, list and tab, aligned with text', 'Des icônes dépareillées', 'Mismatched icons'],
      ['Terminé : grisé, non gras, masqué par défaut', 'Done: greyed, not bold, hidden by default', 'Un terminé qui attire l’œil', 'Done items that catch the eye'],
      ['Champs sobres', 'Quiet inputs', 'Des boîtes dans des boîtes, des contours blancs', 'Boxes inside boxes, white outlines'],
      ['Dire une chose une fois', 'Say a thing once', 'Titres répétés et texte d’instructions', 'Repeated titles and instruction text'],
      ['Menu contextuel là où on clique', 'Context menu where you click', 'Un menu ailleurs ou absent', 'A menu elsewhere or missing'],
      ['Erreur visible, en mots simples, avec copie des détails', 'Visible error, plain words, copy details', '« J’ai eu la réponse, je peux reprendre »', 'Machine talk from the AI'],
    ],
  },

  inspiration: {
    title: ['Inspirations', 'Inspirations'],
    items: [
      ['Apple', 'Calme, clair, l’essentiel.', 'Calm, clear, essential.'],
      ['Linear', 'Sélecteurs au clavier, densité, menus.', 'Keyboard pickers, density, menus.'],
      ['Trello', 'Kanban et geste de la carte.', 'Kanban and card gestures.'],
      ['Miro, Draw.io', 'Sélection, grille, panoramique.', 'Selection, grid, panning.'],
      ['Google Agenda', 'Calendrier : glisser, étirer, créer sur place.', 'Calendar: drag, resize, create in place.'],
      ['Notion, Obsidian, ClickUp', 'Documents, notes, hiérarchie du travail.', 'Documents, notes, work hierarchy.'],
      ['Pylon', 'Une direction visuelle préférée aux variantes de couleurs.', 'A visual direction preferred over colour variants.'],
      ['Le bleuet', 'Le logo, et les jours du calendrier qui mûrissent.', 'The logo, and calendar days that ripen.'],
    ],
  },

  lessons: {
    title: ['Corrections apprises', 'Fixes we learned'],
    items: [
      ['Panneaux : tous redimensionnables et repliables.', 'Panels: all resizable and collapsible.'],
      ['Mode clair : vérifier chaque page, pas seulement le sombre.', 'Light mode: check every page, not only dark.'],
      ['Mobile : disposition pensée pour le téléphone, recherche repliée en bas.', 'Mobile: a real phone layout, search folded at the bottom.'],
      ['Une barre fixe ne doit jamais cacher le contenu.', 'A fixed bar never hides content.'],
      ['Liens et vues : tout est dans l’adresse, sans « .html ».', 'Links and views: everything is in the address, without “.html”.'],
      ['Enregistrement continu, jamais un bouton confus.', 'Continuous saving, never a confusing button.'],
      ['Chargement : icônes et pages déjà là, changement de vue instantané.', 'Loading: icons and pages preloaded, instant view switching.'],
      ['Une nouvelle version s’annonce en petit, en bas à droite, et se ferme.', 'A new version shows small, bottom right, and closes.'],
      ['Écart connu : « En cours » montre une icône différente dans le Gantt, le Tableau et les listes. À unifier.', 'Known gap: “In progress” shows a different icon in Gantt, Table and dropdowns. To unify.'],
    ],
  },
};
