# Self-hosting and development

A static site (HTML, JavaScript, CSS, no framework) on Cloudflare, plus a Cloudflare Worker for sign-in, boards and sync.

## Deploy your own

1. Fork [the repository](https://github.com/Assembly-Point/blue-list).
2. Run `setup-bluelist.bat` (Windows) to add the Cloudflare secrets.
3. Every push to `main` runs the tests and deploys.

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
