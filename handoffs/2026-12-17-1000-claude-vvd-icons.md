# Switch every icon to vvd-icons

## Asked
Switch Blue List to vvd-icons; create in vvd-icons any icon it lacks.

## Plan
- [x] Add missing icons to vvd-icons (about 110) and push
- [x] Replace the Tabler webfont by a generated stylesheet and vvd SVGs
- [x] Convert icon sets added upstream afterwards (select options, update notice, roadmap, legal and landing pages)
- [x] Checks, browser look, push

## Decisions
- `<i class="ti ti-name">` stays as markup; `npm run icons` generates CSS masks for those names.
- Exceptions kept: flags, Google logo, app logo, assistant face, emoji stored as data markers (card names), graph and skeleton drawings.

## Files touched
`scripts/sync-icons.mjs`, `scripts/icons.map.json`, `components/shared/vvd-icons.generated.*`, pages and views using icons.

## Changelog line
Toutes les icônes de l’application viennent maintenant de vvd-icons.

## Retro
- Duration: spread over two days, merged several times.
- Verified how: `npm run check`, unit tests, Table/Kanban/Gantt/Settings on the fake Trello.
- Wasted time on: repeated merges while other agents added icons.
- Faster next time: add a check that rejects new inline icon paths.
- Perfect?: no
- Follow-up: Mindmap, Documents and phone width not looked at.
