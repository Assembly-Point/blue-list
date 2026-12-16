# Standardize "add" buttons and placeholders
- **Agent:** none yet (written by claude, Sonnet 5.5; implementation not started)
- **Asked at:** 2026-12-16 14:43 (local)
- **Finished at:**

## Asked
Make "Nouvelle sous-tâche", "Cliquer pour ajouter…" and similar add controls consistent: each has an icon, same wording style, and says what it adds ("etc.": apply the same to any other add control found).

## Plan
- [ ] inventory every add button, add field and empty value across views
- [ ] one wording: "Ajouter une/un <chose>" (Ajouter une personne, un lieu, une étiquette, un projet, une sous-tâche, une tâche); no bare "Cliquer pour ajouter…"
- [ ] one shared helper and CSS: `ti-plus` icon for create/add; a set/choose value (e.g. Projet) gets no plus (AGENTS.md icon rule), so "Choisir un projet"; dimmed, brightens on hover
- [ ] include the sub-sub-task variants and assistant-independent UI only (not LLM prompt text)
- [ ] changelog, `npm run check`, `npm run test:unit`, browser pane at narrow width, on `main`

## Decisions
- AGENTS.md says empty values read "Cliquer pour ajouter…": this ask replaces it; update that line.

## Pointers
- `components/dashboard/triage-ui.js` ~l.229, 952, 1008
- `components/dashboard/triage-tree.js` ~l.588-720
- `components/completion/completion-tree.js` ~l.506-743, `completion-ui-nested.js` ~l.541-840, `completion-ui-master.js` ~l.1054
- `components/automations/automations-ui.js` ~l.268
- Related: `2026-12-16-1443-claude-add-label-button.md` (use the same helper)

## Changelog line
Suggested: "Les boutons d'ajout ont tous une icône et disent ce qu'ils ajoutent."

## Retro
