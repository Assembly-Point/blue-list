<div align="center">

<img src="assets/icon.svg" width="112" height="112" alt="" />

# Blue List

**Your tasks, finally under a clear sky.**

A Trello Power-Up to decide what to do first: urgency / impact / ease priority, subtasks, Gantt, Kanban, Documents and an AI assistant, right inside your boards.

[![Website](https://img.shields.io/badge/Website-bluelist.io-4DA3FF?labelColor=161B22)](https://bluelist.io)
[![License](https://img.shields.io/badge/License-MIT-4DA3FF?labelColor=161B22)](LICENSE)
[![Deploy](https://github.com/Assembly-Point/trello-priority-powerup/actions/workflows/deploy.yml/badge.svg)](https://github.com/Assembly-Point/trello-priority-powerup/actions/workflows/deploy.yml)

<a href="README.md">Français</a> · <strong>English</strong>

</div>

> Tu as toujours plein de grandes choses à faire, mais si peu de temps? Avec un système qui fonctionne, tu passes moins de temps à faire des listes et plus de temps à profiter de la vie.
>
> *You always have so much to do and so little time? A system that works means less list-making, more living.*

<img width="683" alt="Priorité paramétrable" src="docs/img/priorite.png" />

## Features

- **Three-axis priority**: urgency (0–4), impact (0–4), ease (1–5). A score from 0 to 10 and a tier (Critical, Urgent…) are shown as a badge on the card.
- **Sort by priority** for a list, or automatically on every change.
- **Subtasks and progress**, precise due dates, history with undo.
- **Full-screen views**: Table, Gantt, Kanban, Mindmap, Documents, Dashboard.
- **Documents**: editor with `@` person, `@@` task, `@@@` document mentions, saved in Trello ([docs/documents.md](docs/documents.md)).
- **AI assistant** (ChatGPT, Gemini or OpenRouter) that knows your cards.
- **Optional syncs**: Outlook ([docs/outlook-entra-setup.md](docs/outlook-entra-setup.md)) and Google Sheets ([docs/sheet-sync.md](docs/sheet-sync.md)).

| Gantt | Subtasks |
|---|---|
| <img src="docs/img/gantt.png" /> | <img src="docs/img/sous-taches.png" /> |

## Quick start

The Power-Up is a static site (HTML/JS/CSS, no framework) hosted on Cloudflare (bluelist.io). Deployment stamps the build and copies the site into `dist/`.

1. **Fork** this repository, then run `setup-bluelist.bat` (Windows) to add the Cloudflare secrets. Every push to `main` deploys the site (`.github/workflows/deploy.yml`).
2. At [trello.com/power-ups/admin](https://trello.com/power-ups/admin), create a Power-Up with the connector URL `https://YOUR-DOMAIN/connector.html`.
3. Enable the capabilities `card-badges`, `card-detail-badges`, `card-back-section`, `board-buttons`, `list-sorters` and `on-enable`.
4. Add the Power-Up to a board.

The details (API key, automatic sorting, capabilities, troubleshooting) are in [docs/trello-setup.md](docs/trello-setup.md). To automate steps 1 and 2, see `scripts/setup.ps1` (Windows) or `scripts/setup.sh`.

## Development

Prerequisites: Node.js 18 or later.

```bash
launch.bat            # Windows: double-click, local server at https://localhost:8443
npm run dev           # local server
npm run test:unit     # unit tests
npm test              # unit tests + sandbox checks
npm run test:coverage # with coverage
```

The `npm test` and `npm run verify` suites include `verify:presets`, which requires Windows (`cscript`).

## Structure

| Path | Role |
|---|---|
| `index.html` | Animated landing page |
| `connector.html` | Power-Up connector |
| `config.html` | Install guide and deployed version |
| `popup.html`, `settings.html`, `profile.html`, `card-open.html` | Card and board modals |
| `table.html`, `gantt.html`, `kanban.html`, `mindmap.html`, `docs.html`, `dashboard.html`, `entities.html` | Full-screen views |
| `components/` | Code by domain (JS + CSS side by side); `shared/` for common code |
| `workers/trello-sheet-sync/` | Cloudflare Worker for Google Sheets sync |
| `docs/` | Setup guides and design notes |
| `scripts/` | Dev server, test runners, setup scripts, build timestamping |
| `sandbox/` | Prototypes and verification scripts, not deployed |
| `test/` | Unit tests |

## Contributing
See [CONTRIBUTING.md](CONTRIBUTING.md) (in French and English).

The interface is in French (Québec).

## License

[MIT](LICENSE)
