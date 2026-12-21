# Self-hosting and development

A static site (HTML, JavaScript, CSS, no framework) on Cloudflare, plus a Cloudflare Worker for sign-in, boards and sync. Everything runs on the Cloudflare free plan to start.

## Make it yours

Everything that names this copy of Blue List lives in one file, `blue-list.config.json`:

| Setting | What it does |
|---|---|
| `appName`, `appAuthor` | Name shown in the app, the Power-Up and Trello's authorization screen |
| `repository` | Your GitHub `owner/name`, for links to the source |
| `siteDomain` | Where the site is served, for example `tasks.example.org` |
| `redirectDomains` | Other domains you own that should redirect to `siteDomain` (can be `[]`) |
| `trelloAppKey` | Public API key of your Trello Power-Up, from trello.com/power-ups/admin (`""` turns the Trello features off) |
| `timezone` | Time zone of the scheduled jobs, for example `Europe/Paris` |
| `trelloBoardApps` | Optional `/work` and `/life` apps on one Trello board each; `null` to leave them out |

After editing it, apply it and commit:

```
npm run configure
```

This rewrites the generated parts of `wrangler.jsonc`, `workers/trello-sheet-sync/wrangler.jsonc` and `components/shared/brand.js`. The tests fail when a file no longer matches the config, so it cannot drift.

## Deploy your own

1. Fork [the repository](https://github.com/Assembly-Point/blue-list) and edit `blue-list.config.json` as above.
2. Add your domain to a Cloudflare account.
3. Add two repository secrets on GitHub: `CLOUDFLARE_API_TOKEN` (a token that can edit Workers and the zone) and `CLOUDFLARE_ACCOUNT_ID`. On Windows, `setup-bluelist.bat` does this for you, plus the DNS and redirects.
4. Push to `main`: the tests run, then both Workers deploy. Without the secrets the deploy is skipped, not failed.
5. For Google sign-in at `/app`: create a Google OAuth client and run `npm run setup:work`, which stores its secrets in the Worker.

Optional secrets (assistant search, notifications, Drive backups) are listed in `workers/trello-sheet-sync/wrangler.jsonc`, each with the command that sets it. Nothing secret is ever stored in the repository.

## Run locally

Node.js 18 or later.

```
npm run dev            local server
npm run check          structure checks
npm run test:unit      unit tests
node scripts/build-demo.js --serve     site, demo and docs on http://localhost:4174
```

## Screenshots

```
node scripts/build-site.js
node scripts/screenshots.js
```

## Contributing

See [CONTRIBUTING.md](https://github.com/Assembly-Point/blue-list/blob/main/CONTRIBUTING.md). License: MIT.
