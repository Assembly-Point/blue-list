# Task skeleton on open

## Asked
Opening a task shows a task skeleton with live loading details, not "Chargement…".

## Plan
- [x] `Skeleton.task` (skeleton.js/css): skeleton plus live read steps
- [x] Used by task-panel (Mindmap, Documents), card-quick, card-open

## Decisions
- popup.html already has its own skeleton and boot steps: unchanged.

## Files touched
skeleton.js, skeleton.css, task-panel.js, card-quick.js, card-open.html, view pages (cache version)

## Changelog line
À l'ouverture d'une tâche, silhouette et détail de lecture en direct.

## Retro
Duration: about 20 min. Verified how: npm run check, test:unit, Edge screenshot of the task panel on fake Trello; card-quick and card-open not looked at.
Wasted time on: long heredoc truncated. Faster next time: Write tool for scripts. Perfect? no. Follow-up: none.
