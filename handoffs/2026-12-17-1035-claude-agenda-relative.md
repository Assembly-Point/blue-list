# Agenda: relative date/time and list icons
- **Agent:** claude (Sonnet 5.5)

## Asked
Show "Aujourd'hui" for today's date, a relative time under 1 h, and one icon per list in the popup picker.

## Plan
- [x] calendar-relative.js overlay, icons by list name
- [x] tests, changelog, checks, `main`

## Decisions
- Overlay on the native inputs: focus shows the real value.
- Icons come from the list name (StatutMatch), only in selects labelled "Liste".

## Files touched
- components/calendar/*, components/shared/select-icons.js, calendar.html, test/

## Changelog line
Agenda : la date du jour affiche « Aujourd’hui », une heure à moins d’une heure devient « dans 25 min », et chaque liste a son icône.

## Retro
- **Verified how:** tests (calendar, select-icons), one render on a local harness, dark theme.
- **Perfect?** yes, light theme and Firefox not looked at.
- **Follow-up:** none.
