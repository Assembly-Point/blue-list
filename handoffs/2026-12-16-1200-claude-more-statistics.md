# More statistics
## Asked
Add way more statistics to /app/statistics.
## Plan
- [x] statistics-insights.js (pure model) + tests
- [x] statistics-ui-extra.js + CSS, new card fields loaded in statistics-ui.js
- [x] Checked in browser with a mock Trello (tmp/stat-mock.html)
## Decisions
Done date stays last activity (Trello has none). Extra sections live in their own files to keep files small.
## Files touched
components/statistics/*, statistics.html, test/statistics-model.test.js, CHANGELOG.md
## Changelog line
Done.
## Retro
Duration: short. Verified: unit tests + mock page screenshot. Perfect? yes. Follow-up: performance.html (other session) fails npm run check.
