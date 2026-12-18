# Open follow-ups

One line each: `YYYY-MM-DD <agent>: what is left, and the exact command or decision that finishes it.`
Delete a line when it is done. Ideas outside a task's scope go here too, with their evidence.

2026-12-09 claude: no /brand, /changelog or /tests pages (ensure-high-quality items 30 to 32). Start with /changelog: `build-info.json` already holds `releases`; add `changelog.html` using the shared view shell and link it from settings.html footer.
2026-12-09 claude: URL state (item 23) only covers view tabs and `hl`; open menus, dialogs, filters, sort and search are not in the URL. Needs a shared `UrlState` helper in components/shared/, then wire Table, Kanban, Gantt first.
2026-12-09 claude: no launch.bat / setup.bat (item 12); dev server is `npm run dev` on port 8443 (PORT env). Add the .bat pair with a `pause` guard, ASCII only.
2026-12-09 claude: browser console tagging, global error toast, crash report, health, backups (items 17 to 19, 2): audit says n/a or partial for a static Trello Power-Up; confirm with the owner before building them for the Worker (workers/trello-sheet-sync).
- 2026-12-10 · claude: Deploy to bluelist.io fails at "Check the Cloudflare secrets exist" (run 48619909577): CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are empty on Assembly-Point/trello-priority-powerup. Not a code bug; owner runs `.\setup-bluelist.bat` (signed in to gh as a repo admin), then re-runs the workflow.
- 2026-12-10 · claude: optional, in the Trello Power-Up admin set the connector URL to `https://bluelist.io/connector.html` (saves the redirect from `/index.html`).
2026-12-14 claude: items 17 and 18 logging: dev server logs to the console only (`scripts/dev-server.js`), and `components/shared/debug-log.js` is opt-in with no fetch/XHR wrap and no `window.onerror` capture. Follow ensure-high-quality items 17 and 18 (tagged `[app:net]` lines, error toast).
2026-12-14 claude: item 32 `/tests`: no page. Write a JSON report from `scripts/run-tests.js` in CI, then render it at `/tests` (the owner's table rules apply).
2026-12-14 claude: item 33 CI: only `.github/workflows/deploy.yml` (tests run on push to `main` only). Add `ci.yml` on `push` and `pull_request` with `npm run check` and `npm run test:unit`.
2026-12-14 claude: item 36 OpenAPI: `openapi.json` exists but no browsable `/docs`. Add `docs.html` with Scalar pointing at `./openapi.json`, then a clean URL.
2026-12-14 claude: item 28: about 386 em dashes in `*.html` and `components/**/*.js`. Replace per AGENTS.md section 10, UI strings from the i18n files, checked in each view.
2026-12-14 claude: items 3, 20, 27 (never discard input, never hang silently, button loading states) were not checked in a browser: run the smoke pass at phone and desktop widths and record what fails.
2026-12-14 claude: README step 2 still points the connector at a GitHub Pages URL: change it to `https://bluelist.io/connector.html` in both READMEs.
2026-12-14 claude: stale lines above: "no launch.bat" (launch.bat exists now), "no /brand" (brand/ exists and is linked from settings since 2026-12-14). Delete them when the owner agrees.
2026-12-16 claude: /app, owner only, in Google Cloud Console (project 882908900896): add the `drive.file` scope on the consent screen and publish the app (redirect URI added 2026-12-16). Details in docs/app.md.
2026-12-16 claude: /app was exercised against a local Durable Object and a fake Google, never against real Google. Next: sign in at https://bluelist.io/app/, open /app/backup, connect Drive, press "Sauvegarder maintenant", and check that "Blue List.json" and the "Blue List" sheet appear in Drive (the Sheet is written by updating a CSV-converted file: if Drive refuses the update it is created again each time, see `saveFile` in src/work/google.js).
2026-12-16 claude: /app has no Trello-only features (Sheet sync, webhooks, the /sheet proxy). The Documents view's Drive/Keep sync and Unsplash covers still need their own Worker secrets and were not checked for the open app.
- 2026-12-16 claude: Annuler, Rétablir and Historique are disabled on Dashboard, Parcours, Notes, Entités, Assistant, Réglages (no HistoryPanel there); give each a HistoryPanel.create with its own apply.
2026-12-16 claude: a goal link drawn in the Mindmap starts at `t:<cardId>`, but `WorkOS.places` keys on the card id, so check that Tableau "Projet" shows it (components/shared/work-os.js `places`, `withTaskProject`).
- 2026-12-16 claude: try "Se connecter avec OpenRouter" with a real account on bluelist.io and inside Trello (only tested with a mock).
2026-12-16 claude: Google verification (owner, Console > Google Auth Platform): Branding = home https://bluelist.io, privacy https://bluelist.io/privacy, domain bluelist.io; Data access = only openid, email, profile, drive.file; Audience = publish; then verify branding.
- 2026-12-16 claude: Orville ports for the assistant (from vvd-photo-metadata): instant router before the model (chat.py), plan-cards for tool calls with missing fields (toolbox.py), per-answer cost meter (meter.py), queued bubbles per thread (home-threads.js), running-jobs bar. Start with queued bubbles in components/agent/agent-ui-lane.js.
- 2026-12-16 claude: background answer path (finishParkedTurn in agent-ui-chat.js) is untested end to end; send a message, switch conversation, wait, check badge and stored reply.

- 2026-12-16 claude: move the Dashboard triage host (dashboard-ui-project.js / dashboard-ui-zoom.js: setProgress, plan, subtasks, images, project) into shared code so components/shared/task-panel.js stops duplicating it; then use TaskPanel for the Gantt, Kanban and Tableau side views (they open the TaskFocus modal today).
2026-12-16 claude: `playwright test` hung past 5 min with no output here (worktree with a node_modules junction); run: npm run test:pw -- table
- 2026-12-16 claude: Drive folder saves not tried against real Google; connect Drive on bluelist.io and check Mon Drive > Blue List.
- 2026-12-16 claude: try the assistant on bluelist.io with an empty-credit OpenRouter account and with a real Gemini key (only mocked).
2026-12-16 claude: style: move hard-coded hex colours left in agent-blocks, docs-*, work-sdk, weather-ui to --tp-* tokens (rg "background: *#" components), and add the context menu, TaskPanel and side nav real widgets to /testing/gym.
2026-12-16 claude: the Parcours map lays a project with many tasks in one long column with a fan of wires (components/journey/journey-model.js layout): wrap it into a grid.
- 2026-12-16 claude: on a 375x812 phone the Assistant composer sits partly under the bottom bar (assistant.html, mobile-nav.css).
2026-12-16 claude: Documents, Notes, Entités, Dashboard and Statistiques still keep their own headers; move them onto components/shared/page-toolbar.js. e2e/specs/zz-scratch-*.spec.js are committed scratch specs (zz-scratch-fda fails on the dashboard): delete them.
- 2026-12-16 claude: Trello sync of /app was tested only against a fake Trello. Owner: add https://bluelist.io to the Allowed origins of the Power-Up key at trello.com/power-ups/admin, then Réglages > Synchronisation Trello with a test board. Drive by default also needs the drive.file scope on the Google consent screen.
2026-12-16 claude: landing page has no contact link or paid edition mention (mockup had "Blue Moon"): needs a real contact address from the owner.
- 2026-12-16 claude: on a 375x812 phone the Assistant composer sits partly under the bottom bar (assistant.html, mobile-nav.css).
- 2026-12-16: decide whether Mindmap wires should also route around cards (components/shared/graph-route.js).
2026-12-16 claude: look at the mobile Plus sheet at 390px (indents, Avancé heading): open any page, tap Plus.
2026-12-16 claude: mobile Plus edit mode reorders with arrows; add drag handles if wanted (components/shared/mobile-nav.js renderEdit).
- 2026-12-16 claude: /app "Ajouter un compte" not tried against real Google: on bluelist.io add a second account and switch. Browser-level settings in localStorage are shared by all accounts.
- Old unmerged remote branches (autobots/2be6565f, claude/admiring-bell, loving-carson, project-thread, relaxed-cannon, upbeat-noether): most features already on main; upbeat-noether's Notes slash menu is not. Decide: port it or delete the branches.
- 2026-12-16 claude: owner: Cloudflare dashboard > Billing > Spend Management: spending limit Workers 3, Durable Objects 2 (USD), so the bill stays at about 10 with the 5 plan. Then check Analytics the next day: requests should be far down.
2026-12-16 claude: Automations is a concept (components/automations/): build the Worker side (webhooks, encrypted secrets, runner) using the provider and action registry.
2026-12-16 claude: ux100 partial or blocked (rg 'Status:.*(blocked|partial)' handoffs/ux100): card panel icon titles (093), search create action (008), Assistant page connect check (029), context menu shortcuts (095, 096), settings readouts (098). Most fixes were not looked at one by one.
2026-12-16 claude: any Trello Power-Up still registered on assembly-point.github.io/trello-priority-powerup broke with the repo rename: set its connector URL to https://bluelist.io/connector.html in trello.com/power-ups/admin.
2026-12-16 claude: Statistics on the demo data shows impossible values (median 9482 days, a negative figure): check the dates in demo-blueberry.js / demo backend against the statistics model.
- 2026-12-17 claude: Calendrier: in Google Cloud Console, enable the Google Calendar API and add scopes calendar.events and calendar.calendarlist.readonly to the consent screen; until Google verifies them, connecting shows the "unverified app" warning.
2026-12-17 claude: the hover prefetch inside Trello (components/shared/view-stack.js prefetch) and the bundled pages were not tried inside real Trello: open the board, hover Gantt, click it, and check the console.
2026-12-17 claude: open a conversation on /app/assistant with a connected AI and reload: check ?chat= restores it (not testable in the demo); same for a task opened from the Calendar.
2026-12-17 claude: Drive page tested only with a fake Google. Owner: Google Cloud Console, add the drive.readonly scope (restricted) to the consent screen, then on bluelist.io/app/drive connect and import a folder.
2026-12-17 claude: the hover prefetch inside Trello (components/shared/view-stack.js prefetch) and the bundled pages were not tried inside real Trello: open the board, hover Gantt, click it, and check the console.
- 2026-12-17 claude: automations: try Telegram, Discord and the OpenRouter block with real accounts on bluelist.io/app/automations (only tested with a fake fetch and a local webhook).
- 2026-12-17 claude: automations are not in the Drive backup or the export (hidden buckets), disconnecting Telegram does not call deleteWebhook, and "card late" / email / Slack triggers are not built.
2026-12-17 claude: "En cours" has three icons (Gantt player-play, Table circle-half-2, dropdowns half); unify in one shared statut icon map.
- 2026-12-17 claude: assistant welcome suggestions not clicked with a real AI: open bluelist.io/app/assistant, new conversation, click one.
- 2026-12-17 claude: roadmap vote identity is a client header (x-voter), spoofable. See handoffs/2026-12-17-1447-claude-roadmap-vote-identity.md
- 2026-12-17 claude: Settings > Security has no account info or session list. See handoffs/2026-12-17-1447-claude-security-account-sessions.md
2026-12-18 claude: still jump on reorder: Kanban project shells (moveProject). Use Flip.capture/play from components/shared/flip.js around the rebuild and add flip.js to the page.
2026-12-18 claude: calendar day panel (calendar-ui.js dayPanel) opens scrolled to about 01:00, not 07:00. The `dockScroll || 7 * HOUR_PX` default is set before layout; check the scroll after layout (requestAnimationFrame) in the dock, then look at phone width (<900px sends a selected day to the day view).
- 2026-12-17 claude: boot-perf deferred loading was lost (only its test reached main in 654ddfd4): card-open.html still loads priority-ui parts in <head>, popup.html loads ~50 agent scripts in <head>. Defer them after first paint, then add markup tests on the split file names.
- 2026-12-18 claude: "Renommer" (F2) exists only in the Dashboard card menu (`menuEntries` in components/dashboard/dashboard-ui.js). Add the same entry to the card menus of Table, Gantt, Kanban and Mindmap through a shared builder in components/shared/context-menu-builders.js, and rename subtask lines of the triage tree by double-click (`subEl` in components/dashboard/triage-tree.js).
2026-12-18 claude: focus bar points are per browser (localStorage `bl-points:<board>`), so phone and computer count apart. Decide: sync them to member private pluginData. Scripts have no version in their URL (cached 1 h), so a deploy can stay invisible for an hour: add `?v=<build>` at deploy.
2026-12-18 claude: assistant face CSS still has about 300 lines for mouths, brows and cheeks that the eyes-only blob no longer draws (components/agent/agent-ui.css, .agent-face-mouth/.agent-face-brow/.agent-face-cheek) and FACE_STYLE_FEATURES still carries their data in agent-ui-play.js: delete both, then run node scripts/check-structure.js --update-baseline.
2026-12-18 claude: the dock avatar (components/shared/assistant-dock.js avatar()) always draws the "blue" shade, not the member's agentColor, and the chat face was checked on a render sheet only (app pages need Trello to draw it): open the assistant on a board once.
2026-12-18 claude: assistant error panel not seen with a real provider failure; on bluelist.io send a message with an out-of-credit or wrong key and check the panel in the Assistant page and in the open dock.
2026-12-18 claude: Sheet look (Lexend, banding, alignment) was only tested against fakes; deploy the Worker, open the real Sheet in light and dark, check the banding does not hide the progress gradient.
2026-12-18 claude: Drive page still holds the audio/image link-only documents imported before the text-only filter; remove them by re-importing (delete the folder import in /app/drive) or decide to purge them.
2026-12-18 claude: Documents sidebar: a document dragged beside a root folder lands in Notes (loose documents are the notes). Decide whether root documents may live in the Documents section in manual order (components/docs/docs-ui-folder.js paintListNow buckets).
2026-12-18 claude: error panel everywhere was not seen on a failing view: run `npm run test:pw -- smoke`, then go offline on bluelist.io and open Tableau, Kanban, Gantt, Mindmap (panel plus Réessayer).
2026-12-18 claude: errors still shown the old way: Parcours toasts (components/journey/journey-ui-sub.js M.toast has no error kind), about 85 one-line status messages (setStatus/say in gantt, mindmap, drive, settings.html), boot screens of popup.html and auth-return.html, and roadmap.html / backup.html which do not load components/shared/error-panel.js. Decide which should use TpErrors.notify.
- 2026-12-18 claude: "Renommer" is in the card menus of Dashboard, Tableau, Gantt, Kanban and Mindmap, not yet in Calendrier (`menu` in components/calendar/calendar-ui.js), Parcours or the Documents task menu; subtask lines of the triage tree (`subEl` in components/dashboard/triage-tree.js) still rename only from the pane.
- Statistiques: "Terminées" dates are the card's last activity, so editing a done card re-dates it. Needs Trello `updateCard:dueComplete` actions (new API call) or a stored completion date (calendar-stats, 2026-12-18).

- 2026-12-18 claude: Gantt toolbar is cut off on a phone (sort, filters, completed toggle hidden, no hint it scrolls): belongs to the shared toolbar in components/shared/page-toolbar.css, left to the shell work; wrap or fade the `.pt-bar` overflow there.
- Phone header: breadcrumb (.vt-iso-label) overlaps the "Se connecter" pill at 390 px when a task is open (kanban); shell header fix, not the task sheet.

- Mindmap still says "Cliquer pour ajouter…" for empty property rows (components/mindmap/mindmap-ui-edge.js:1002, class mm-empty): reword with + or pencil per AGENTS.md once the mindmap agent is done.
- Tableau: Ctrl+C / Ctrl+V only checked with synthetic clipboard events (headless Edge fires none for real keys); try the real keys in a headed browser, Tableau and Kanban.
