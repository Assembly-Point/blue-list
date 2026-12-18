# Phone: signed-in app opens Keep-like notes

## Asked
Mobile signed-in app shows the notes page, like Google Keep.
## Plan
- [x] phones land on /notes  - [x] Keep phone layout  - [x] screenshots, tests
## Decisions
Redirect only at entry points (/app/, sign-in). App bottom bar kept (Notes added first), assistant dock hidden on phone notes. No draw/mic/image buttons: features do not exist.
## Files touched
components/keep/keep-phone.{js,css}, keep-ui.js, notes.html, mobile-nav.js, work/app.js, work/index.js, icons map, tests.
## Changelog line
Sur téléphone, Blue List s’ouvre sur les notes, présentées comme Google Keep.
## Retro
Duration: ~25 min. Verified how: npm run check, test:unit 2267/0, Playwright screenshots on fake Trello. Wasted time on: heredoc truncation. Faster next time: write patch scripts with the Write tool. Perfect? no (not seen signed in on a real phone). Follow-up: check the account photo in the pill on bluelist.io/app.
