# Weather and greeting cards in light mode

## Asked
Weather not dark in light mode, light background too, bigger upcoming icons and text.

## Plan
- [x] Pastel sky and dark ink in light mode (weather and greeting cards), dark mode unchanged
- [x] Bigger hourly and daily forecast
- [x] Verify light and dark

## Decisions
- Theme colours live in `--wx-*` variables in weather-ui.css.

## Files touched
weather-ui.css, today-ui.css, today-ui.js (done ring uses currentColor), CHANGELOG.md

## Changelog line
Aujourd'hui : en mode clair, la météo et l'accueil ont un ciel pâle au texte foncé; icônes et texte des prévisions plus gros.

## Retro
- Verified how: demo build in a scratch copy, Edge screenshots at 1440 px light and dark; npm run check, test:unit (0 fail). Phone (390 px) checked after fixing the squeezed dashboard and crammed hours (mobile-nav.css).
- Wasted time on: `build-demo.js` failed in the repo folder (dist files vanished mid-build, probably another session); building from a copy worked.
- Faster next time: build the demo from a copy when another dev server runs.
- Perfect? yes
- Follow-up: none. Also fixed: the sky painted over the greeting card's text.
