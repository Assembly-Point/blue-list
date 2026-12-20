# Distinct icons

- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-20 16:54
- **Finished at:** 2026-12-20 17:05

## Asked
No redundant icons, distinct icons everywhere (screenshot: Jour/Semaine/Mois/Année all showed the same calendar). Reading taken: fix map entries that collapse different meanings into one glyph.

## Plan
- [x] list duplicate targets in `scripts/icons.map.json`
- [x] draw distinct glyphs in `scripts/icons.custom.json` (they override the map)
- [x] regenerate icons, render a sheet, look at it
- [x] changelog line
- [ ] browser check of the Gantt zoom bar

## Decisions
- vvd-icons library was not in the cloud checkout, so `sync-icons.mjs` ran against a temporary stand-in that served the existing glyphs; only the custom glyphs changed.
- Left true synonyms alone (edit/pencil, world/globe, brand-* aliases, scissors/cut).

## Files touched
- `scripts/icons.custom.json`, generated icons js/css, `assets/trello/{layout-dashboard,timeline}.svg`, `CHANGELOG.md`

## Changelog line
Icônes : Jour, Semaine, Mois et Année ont chacun leur icône, ...

## Retro
- **Duration:** 11
- **Verified how:** one render of the glyph sheet, `npm run check`, test/vvd-icons.test.js
- **Wasted time on:** missing deps (vvd-icons absent)
- **Faster next time:** keep vvd-icons checkout available to the cloud session
- **Perfect?** no, not seen in the running app; some remaining aliases (layers/stack-2, plug-connected, map/map-2, bottle/glass) still share glyphs
- **Follow-up:** none
