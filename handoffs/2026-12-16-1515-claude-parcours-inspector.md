# Parcours: spacing and inspector
- **Agent:** claude (Sonnet 5.5)

## Asked
Space Parcours nodes further apart by default; clicking an item shows it in a right-side inspector.

## Plan
- [x] column pitch 248 to 304, row gap 16 to 36
- [x] inspector (shared TaskPanel) replaces the queue while an item is selected
- [x] changelog, tests, check

## Decisions
- A click on the map no longer zooms to the task; the Tâche and Projet toggles still do.
- Positions the user dragged are kept, so those nodes do not move.

## Files touched
- components/journey/*, journey.html, sandbox/e2e/journey.html

## Changelog line
Parcours : inspecteur à droite, nœuds plus espacés.

## Retro
- **Verified how:** unit tests, npm run check, sandbox render desktop and phone. Dark mode and saving a field in the inspector not tried.
- **Wasted time on:** another server already on port 4173.
- **Perfect?** no
- **Follow-up:** none
