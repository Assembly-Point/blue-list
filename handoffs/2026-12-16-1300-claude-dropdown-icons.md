# Dropdown and search icons

## Asked
Every dropdown shows an icon that says what it means; search icon in the settings search.
## Plan
- [x] select-icons.js (icons on field and list, via LinearPick)
- [x] loupe in settings search
- [x] check, unit tests, screenshots
## Decisions
Native select stays the value; its popup is replaced by LinearPick. New selects get an icon by adding a rule in `iconName`, or `data-icon` on an option.
## Files touched
components/shared/{select-icons,linear-pick}.js, linear-pick.css, trello-theme.css, pages with selects, test/select-icons.test.js
## Changelog line
In CHANGELOG.md under 2026-12-16.
## Retro
Duration: ~15 min. Verified how: check, unit tests, Edge screenshots of settings (900 px light, 390 px).
Wasted time on: heredoc ate escapes in an edit script. Faster next time: Write/Edit only. Perfect? no.
Follow-up: popup, landing and task-card dropdowns not looked at; native picker may still show on some phones.
