## Asked
Network request logging and rabbit ASCII art in the console, ASCII art in the HTML, section comments.
## Plan
- [x] components/shared/console-log.js on every page
- [x] art and comments in the HTML
## Decisions
Credentials in URLs are masked; request and response bodies are not logged (public app).
## Files touched
*.html, components/shared/console-log.js, test/console-log.test.js
## Changelog line
La console du navigateur affiche les requêtes en cours.
## Retro
Verified: unit tests, check, Edge headless. Perfect? yes. Follow-up: none.
