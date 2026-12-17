# /brand/design/language page
- **Agent:** claude (Sonnet 5.5)

## Asked
A page showing what each icon means, the design philosophy, reused elements, dos and don'ts, inspirations and fixes from past chats.

## Plan
- [x] content from AGENTS.md, docs/ux-philosophy.md and past chat requests
- [x] bilingual page, link from /brand, changelog, `main`

## Decisions
- Content in one data file; icons and colours are the real ones (vvd-icons, tokens.css).

## Files touched
- brand/design/language/*, brand/index.html, CHANGELOG.md

## Changelog line
Nouvelle page Langage visuel (bluelist.io/brand/design/language).

## Retro
- **Verified how:** renders at 1000 px dark and 375 px light (English); all icons draw.
- **Perfect?** no: "En cours" uses different icons in Gantt, Table and dropdowns (listed on the page).
- **Follow-up:** unify the "En cours" status icon.
