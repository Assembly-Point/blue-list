# Update notice theme and button icons

## Asked
New-version notice matches the app style (light mode); icon on Actualiser and on all buttons.

## Plan
- [x] Notice uses theme tokens, inline SVG icons
- [x] components/shared/button-icons.js adds a verb icon to text-only buttons on every page

## Decisions
- "All buttons" read as app-wide; one label map instead of editing each view.
- Labels that are not actions (names, filters) get no icon; `data-no-icon` opts out.

## Files touched
version.js, button-icons.js, test/button-icons.test.js, pages that load theme.js.

## Changelog line
Buttons have icons; the new-version notice follows the light or dark theme.

## Retro
- Verified how: unit tests, npm run check, screenshots light, dark, 375 px (settings page).
- Perfect? no: action verbs outside the map stay without icon.
