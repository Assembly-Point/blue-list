# Due date popover unusable on desktop
## Asked
"fix échéance panel is almost impossible to use" (screenshot: 360px popover, calendar and clock clipped).
## Plan
- [x] Wide due popover (640px), no repeated header, limit switch and Date fixe on one row
- [x] Popover slides up when its content grows
- [x] Check 1040x900 and 375px
## Decisions
CardFields popover only (all views open it). Phone sheet unchanged.
## Files touched
card-fields.css, card-fields.js, CHANGELOG.md
## Changelog line
In CHANGELOG.md under 2026-12-16.
## Retro
Duration: about 10 min. Verified how: fake Trello in browser pane, npm run check, test:unit. Wasted time on: CRLF-blind patch script. Faster next time: Edit tool directly. Perfect? yes.
Follow-up: none.
