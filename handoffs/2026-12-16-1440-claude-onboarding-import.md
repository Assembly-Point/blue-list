# Onboarding import

## Asked
Allow importing from a Google Sheet, a document, a list, etc. during onboarding.

## Plan
- [x] "Importer" step (paste, file, Google Sheets link)
- [x] Hand the text to the Triage Document for review before creating cards
- [x] Tests and visual check

## Decisions
- Reuse the Triage Document instead of a second creation path.
- Files: txt, md, csv, tsv, docx, xlsx (first sheet), pdf (pdf.js from jsdelivr, loaded on demand; text PDFs only, no OCR).
- Sheet must be shared by link (read from the browser); private sheets: paste the cells.

## Files touched
components/onboarding/ (import-files.js, import-model.js, import-ui.js, onboarding-ui.js, onboarding.css), onboarding.html, dashboard-ui-today.js, dashboard-ui-zoom.js, test/import-model.test.js

## Changelog line
In CHANGELOG.md under 2026-12-16.

## Retro
- Verified how: check, unit tests, headless Edge walkthrough (fake Trello) up to the Document's Analyser button.
- Not run: a real Google Sheet link in the UI, card creation after an AI analysis.
- Perfect? no
- Follow-up: none.
