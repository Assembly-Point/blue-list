# Mon profil dans les réglages
## Asked
Mon profil modal is broken and ugly; make it part of Settings.
## Plan
- [x] Move profile sections into settings.html (autosave, no Save button)
- [x] Split profile.html script into components/profile/profile-{settings,people,places}.js
- [x] profile.html redirects to Settings
## Decisions
Worktree used: another session had uncommitted edits (icons) in the main checkout.
## Files touched
settings.html, profile.html, components/profile/*, trello-theme.css, smoke.spec.js, CHANGELOG.md
## Changelog line
« Mon profil » fait maintenant partie des réglages.
## Retro
Duration: ~15 min. Verified how: check, unit tests, temporary Playwright flow (desktop, phone), screenshots. Perfect? yes.
