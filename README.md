<div align="center">

<img src="assets/icon.svg" width="96" height="96" alt="" />

# Blue List

**Bring your own knowledge. Kanban, gantt, lists, notes, documents and wiki, with assistant support.**

[App](https://bluelist.io/app/) · [Demo](https://bluelist.io/demo/) · [Documentation](https://bluelist.io/docs/) · [MIT](LICENSE)

**English** · [Français](README.fr.md)

<img src="docs/img/dashboard.png" alt="Dashboard" />

</div>

| Gantt | Kanban |
|---|---|
| <img src="docs/img/gantt.png" alt="Gantt" /> | <img src="docs/img/kanban.png" alt="Kanban" /> |
| **Table** | **Documents** |
| <img src="docs/img/table.png" alt="Table" /> | <img src="docs/img/docs.png" alt="Documents" /> |
| **Mind map** | **Journey** |
| <img src="docs/img/mindmap.png" alt="Mind map" /> | <img src="docs/img/journey.png" alt="Journey" /> |

## Features

- **Priorities** from urgency, impact and ease.
- **One set of tasks, many views**: dashboard, table, gantt, kanban, mind map, journey.
- **Documents and notes** linked to tasks and people.
- **Assistant** that knows your cards (ChatGPT, Gemini or OpenRouter).
- **Optional sync** with Google Drive, Trello and Outlook. Also a Trello Power-Up.

## Start

Open [bluelist.io/app](https://bluelist.io/app/) and sign in with Google, or try the [demo](https://bluelist.io/demo/) without an account.

## Host your own

Blue List is plain HTML, JavaScript and CSS (no framework, no build needed to develop) on Cloudflare, with one Worker for sign-in, boards and sync.

1. Fork this repository.
2. Put your name, domain and Trello Power-Up key in [`blue-list.config.json`](blue-list.config.json), then run `npm run configure`.
3. Add the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets and push to `main`.

The full guide: [Self-hosting and development](https://bluelist.io/docs/self-hosting).

## Development

Node.js 18 or later.

```
npm run dev          local server
npm run check        page structure and file sizes
npm run test:unit    unit tests
```

| Folder | What is in it |
|---|---|
| `*.html` | One page per view (dashboard, table, gantt, kanban, mind map...) |
| `components/` | The views and shared code, one folder per feature |
| `workers/trello-sheet-sync/` | The Worker: sign-in, boards, sync, notifications |
| `worker/` | The small Worker in front of the static site |
| `docs/` | Architecture notes and the user guide (`docs/guide/`) |
| `scripts/` | Build, deploy, setup and checks |
| `test/`, `e2e/` | Unit tests and browser tests |

Read [docs/architecture.md](docs/architecture.md) before changing a view, and [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

[MIT](LICENSE). Security issues: see [SECURITY.md](SECURITY.md).
