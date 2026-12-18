# Impact 0 to 5 with icons
- **Agent:** claude (Sonnet 5.5)

## Asked
Impact from 0 to 5: zero, thumbs up, person, team, organization, world.

## Decisions
- Stored value stays 0-10 (level x 2): no migration, score formula unchanged. Old odd values round up to the next level.
- The assistant's word suggestions (Personnel to Global, `IMPACT_REACH_CHIP`) are not changed.

## Files touched
- priority-ui-* (levels, picker), dashboard/triage-ui.js, agent context, icons

## Retro
- Verified how: check, unit tests, screenshots of card popover and Triage panel (desktop only; dark and phone not looked at).
- Perfect? no. Follow-up: align the assistant's reach words with the six levels.
