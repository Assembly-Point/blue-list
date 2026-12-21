# One-line changes

Fixes too small for a handoff file. One line each, newest at the bottom: `YYYY-MM-DD HH:MM <agent>: what (files)`.

2026-12-10 claude: removed the duplicated stub block (360 lines) from priority-ui-mini-editors-api-mount.js (now 1377 lines), refreshed size-baseline.json; `npm run check` passes.
- 2026-12-16 claude: assignee roles settings (subtitles icon, aligned rows, trash button): settings.html, trello-theme.css, priority-ui-catalogs-member.js
2026-12-16 claude: account menu moved top right with icons and « Mon profil » link (work-sdk.js, view-tabs.js, side-nav.js/css, profile-settings.js).
2026-12-16 claude: Triage/Orchestrateur/Aujourd'hui nested under Dashboard in side panel (view-tabs.js, side-nav.css, dashboard-ui*.js)
2026-12-16 claude: OpenRouter « can only afford N » error now retried once with a lower max_tokens (agent-parse-suggestion.js).
2026-12-16 claude: settings footer pinned to the bottom (components/shared/trello-theme.css)
2026-12-16 claude: Triage/Orchestrateur/Aujourd'hui nested under Dashboard in side panel (view-tabs.js, side-nav.css, dashboard-ui*.js)
2026-12-16 claude: keep.html renamed notes.html with a redirect. Not looked at in a browser before push. (keep.html, notes.html, shared view lists)
2026-12-16 claude: completion circle icons on Avancement steps (triage-ui.js, triage-ui.css, CHANGELOG.md)
2026-12-16 claude: conversations nested under Assistant in the side panel (Afficher plus, fold) | components/agent/agent-chats-ui.js, agent-chats.css, test/agent-chats-list.test.js
- 2026-12-16 claude: mindmap links between side-by-side cards always leave by the facing sides (no looping curve); components/mindmap/mindmap-ui-node.js
2026-12-16 claude: task pane rows Priorité/Jour prévu/Sous-tâches expandable (calendar, per-subtask estimate), entities as property rows, no Affiner | components/dashboard/triage-ui.js, triage-ui.css, dashboard-trello.js, dashboard-ui-project.js, dashboard-ui-zoom.js
2026-12-16 claude: conversation menu adds pin, rename, mark read/unread, fork, copy id; fixed broken string literals in agent-ui-chat.js | components/agent/agent-chats*.js, agent-ui-chat.js, agent-ui-btn.js, shared/context-menu-builders.js
2026-12-16 claude: app icon is now a blueberry (assets/icon.svg/png, favicon.ico, brand/index.html text) | assets/icon.svg, assets/icon.png, favicon.ico, brand/index.html, CHANGELOG.md
2026-12-16 claude: Parcours drag a subtask onto a sibling to nest it | components/journey/journey-ui-sub.js, CHANGELOG.md
2026-12-16 claude: right-click a task note offers Nouveau sous-document, children nest under the task | components/docs/docs-ui-folder.js, docs-ui-cover.js
- 2026-12-16 claude: Afficher les raccourcis (Paramètres > Apparence) hides Ctrl K and key hints when off
2026-12-16 claude: icons on toggle/dropdown choices (Carte, Projet, Tâche...) | components/shared/button-icons.js, test/button-icons.test.js, CHANGELOG.md
2026-12-16 claude: npm run sync + multi-agent git config + AGENTS.md sync line | scripts/sync.mjs, package.json, AGENTS.md
2026-12-16 claude: skeletons draggable/clickable while loading | components/shared/skeleton.js, skeleton.css, CHANGELOG.md
2026-12-16 claude: pre-push reminder (never blocks) when commits have nothing in handoffs/ | .githooks/pre-push, scripts/handoff-check.mjs, scripts/sync.mjs, test/handoff-check.test.js, AGENTS.md
2026-12-16 claude: third-party script failures (Cloudflare beacon) no longer fatal; one line per console entry in error reports (components/shared/error-panel.js, test).
- 2026-12-16 claude: history buttons and isolation chip moved to the top bar (side-nav.js, side-nav.css)
- 2026-12-16 claude: top-left logo links to the Dashboard instead of folding the side panel (side-nav.js)
2026-12-16 claude: icons on Aujourd'hui section headers (today-ui-start.js, today-ui.css, dashboard.html)
2026-12-16 claude: wordmark in top bar links like the blueberry (components/shared/side-nav.js, side-nav.css)
2026-12-16 claude: larger new-version dialog (components/shared/version.js, CHANGELOG.md)
- 2026-12-16 claude: landed feat/triage-pickers (Impact drag bar) and vvd-all (vvd-icons, no Tabler webfont); fixed app-store test imports and triage-sub fake DOM.
- 2026-12-16 claude: task card choices fill the value column width (components/dashboard/triage-ui.css, CHANGELOG.md)
- 2026-12-16 claude: Trello button icons generated from vvd-icons into assets/trello (connector.html, sync-icons.mjs)
2026-12-16 claude: Parcours long task columns fold into a grid; orphan wires dropped past 6 (journey-model.js, test, journey.html)
- 2026-12-16 claude: restored search (Ctrl K) on the Assistant page (assistant.html, components/shared/side-nav.js).
- 2026-12-16 claude: dated Triage cards show in Orchestrateur (dashboard-model.js, test/orch-triage-dated.test.js, CHANGELOG.md)
2026-12-16 claude: icons on every dropdown/menu option (assistant dock, mindmap lens menu, kanban sort). Files: assistant-dock-settings.js/.css, mindmap-model-level.js, mindmap-ui-group.js, kanban-ui*.js, select-icons.js
- 2026-12-16 claude: saved Sauge theme reset to blue once (components/shared/theme.js)
- 2026-12-16 claude: indent Blue List.json in Drive (workers/trello-sheet-sync/src/work/google.js)
- 2026-12-16 claude: landing Google button goes straight to Google (index.html, work/app.js, test)
- 2026-12-16 claude: onboarding redesign (step dots, icons, dropdown icons): components/onboarding/*, onboarding.html.
2026-12-16 claude: Gantt right-click menu gets « Ajouter une sous-tâche » (context-menu-builders.js, gantt-ui-chart.js)
- 2026-12-16 claude: restored search (Ctrl K) on the Assistant page (assistant.html, components/shared/side-nav.js).
- 2026-12-16 claude: assistant dock (log height cap, 40px buttons, primary send). Files: assistant-dock.js/.css
- 2026-12-16 claude: Facilité scale colored red (0) to blue (10) (components/dashboard/triage-ui.js, .css)
2026-12-16 claude: assistant reach words match the six Impact levels; digits + icons on Impact and Facilite pickers (agent-*, priority-ui*, triage-ui).
2026-12-16 claude: flat style for the Echeance popover (components/shared/card-fields.css); checked desktop, phone, dark.
2026-12-16 claude: drag on Urgence/Facilité (Triage card), expanded panel hides the list (triage-ui.js/css, dashboard-ui.css, dashboard-ui-zoom.js).
- 2026-12-16 claude: + d'insertion suit la souris; « Supprimer la sous-tâche » -> « Archiver » (insert-gap.js, gantt, journey, completion, agent)
- 2026-12-16 claude: active toolbar button stays readable on hover (components/shared/page-toolbar.css).
- 2026-12-16 claude: "Blue" blue in side nav logotype (components/shared/side-nav.js, side-nav.css)
2026-12-16 claude: page Assistant reuses the dock message box (shared assistant-composer.js); files go through KanbanAI, text turns follow the chips.
- 2026-12-16 claude: saved Google Sheet formatted via Sheets API (work/google.js, test/app-native.test.js, CHANGELOG.md); needs sheets.googleapis.com enabled on the OAuth client project.
- 2026-12-16 claude: sidebar sub-items 14px/500, icon 18px (components/shared/side-nav.css, CHANGELOG.md)
2026-12-16 claude: notes page, search and composer merged into one field (components/keep/keep-ui.js, keep-ui.css, keep-phone.css, CHANGELOG.md)
- 2026-12-16 claude: assistant dock (phone composer under nav bar, log height cap, 40px input/send, primary send). Files: assistant-dock.js/.css, mobile-nav.css, view-shell.css
2026-12-16 claude: fix triage decision buttons wrapping on narrow screens (Annuler stranded right) - components/dashboard/triage-ui.css, triage-ui.js
2026-12-16 claude: triage segmented choices collapse to icons when words overflow (triage-ui.js, triage-ui.css)
2026-12-16 claude: Notes grid columns shrink and recount on panel resize (no sideways scroll); components/keep/keep-ui.css, keep-ui.js
2026-12-16 claude: return arrow top left on fullscreen note (phone) and task page; components/shared/back-button.{js,css}, keep-ui.js, keep-phone.css, popup.html
2026-12-16 claude: landing lite by default (Google sign-in only), details behind experimental 'landing' flag / ?details=1 (index.html, landing-page.css, user-profile.js)
2026-12-16 claude: landing lite = hero only; signed-in visitors auto-redirect via /app/api/me (index.html, landing-page.css)
2026-12-16 claude: Notes cards show relative created/edited time when sorted by date (keep-model.js, keep-ui.js, keep-ui.css, test/keep-model.test.js)
2026-12-16 claude: day page warning closable via x (docs-daily.js, docs-trello.js, docs-ui-paint.js, docs-rich.css)
2026-12-16 claude: sync icon on day page warning (docs-rich.css)
2026-12-16 claude: AgentConnect Autre fournisseur collapsible + 5 presets (agent-connect.js/.css, agent-base.js, agent-ui-btn.js)
2026-12-16 claude: landing page hides everything under the hero unless ?experimental=1 (index.html, components/landing/landing-page.js)
- 2026-12-16 claude: Parcours, box height now counts wrapped name and details (journey-model.js, journey-ui-sub.js, journey.html, test); fixed a CHANGELOG line stamped into its own header.
2026-12-16 | claude | retrait de « tout doux » sur l'accueil | index.html, CHANGELOG.md
- 2026-12-16 claude: image de marque Blue List et préparation open source (README.md, README.en.md, CONTRIBUTING.md, package.json, --help retiré, description GitHub)
2026-12-16 claude: update notice icons (inline SVG for Actualiser, Plus tard, sparkle) - components/shared/version.js, CHANGELOG.md
2026-12-16 | claude | lueur du fond coupee en haut de l'accueil | components/landing/landing-page.css, CHANGELOG.md
2026-12-16 claude: Cloudflare 1027 (160k/100k requests): version check 30s -> 5 min, hidden tabs silent; Drive status 6s -> 60s. components/shared/version.js, components/work/work-saves.js
- 2026-12-16 claude: merged the 5 pending claude/* branches (triage icons, fullscreen back arrow, landing redirect and setting, AI providers and note times, mobile Plus sheet), fixed the triage test failure | triage-ui.js, index.html, landing-page.js
2026-12-16 claude: privacy link stays visible on the landing page (index.html, components/landing/landing-page.css)
2026-12-16 claude: landing footer stays at the bottom of the window (components/landing/landing-page.css)
- 2026-12-16 claude: progress cell tint matches bar colour (components/table/table-ui-statut.js, table-ui.css)
2026-12-16 claude: removed every all-caps style (55 rules) and added a guard in scripts/check-structure.js.
2026-12-16 claude: Automations rebuilt as node workflows (vvd-photo-metadata Studio model) on GraphCanvas; components/automations/, test/automations-model.test.js.
- 2026-12-16 claude: Notes search offers to configure the AI assistant (keep-ai, keep-ui, agent-ui-lane ?connect=1).
2026-12-16 claude: assistant dock without wide panel, pages keep room for it (components/shared/assistant-dock.css).
2026-12-16 claude: brand page logotype downloads (SVG, PNG transparent, PNG on background) | brand/index.html, brand/brand-logotype.js, assets/logotype.svg, CHANGELOG.md
2026-12-16 claude: renamed the GitHub repo to Assembly-Point/blue-list, updated repo links (localStorage keys and local folder unchanged)
2026-12-17 claude: Gantt rows on one line, faint off-hours, chevrons, period label on the today button (shipped 2026-12-16) | components/gantt/, test/gantt-model.test.js
2026-12-17 claude: history and page navigation buttons moved top left (side-nav.js, side-nav.css, nav-tools.js, CHANGELOG.md)
2026-12-17 claude: triage phone, label column of expandable rows (components/dashboard/triage-ui.css)
2026-12-17 claude: ViewTabs test no longer freezes the full view list (CI broke when About was added); checks core order and unique keys | test/card-fields.test.js
- 2026-12-17 claude: calendar right-click menu opens at cursor (components/calendar/calendar-grid.js)
2026-12-17 claude: side panel: Notes is top level with a post-it icon (view-tabs.js, icons.custom.json)
2026-12-17 claude: icons on Gantt En cours / À faire / Bloqué headers (gantt-ui-chart.js, gantt-ui.css)
- 2026-12-17 claude: pin Paramètres to bottom of side panel (components/shared/side-nav.css, side-nav-items.js)
2026-12-17 claude: no inner box in wrapped search inputs (components/shared/trello-polish.css)
- 2026-12-17 claude: update notice is a small bottom-right card, Actualiser always reloads (components/shared/version.js, CHANGELOG.md)
- 2026-12-17 claude: side panel: Console under Développeur, À propos under Paramètres (view-tabs.js, side-nav.css)
- 2026-12-17 claude: Documents side panel: Tâches, Notes (loose docs), Documents (folders) with icons, collapsible (docs-ui-folder.js, docs-task.css, docs.html)
- 2026-12-17 claude: open sub-page highlighted at mount, context menu resize error (view-tabs.js, context-menu-core-agent.js)
- 2026-12-17 claude: open sub-page highlighted at mount, context menu resize error (view-tabs.js, context-menu-core-agent.js)
2026-12-17 claude: calendar date circles drawn as blueberries by ripeness (calendar-grid.js, calendar-ui.css)
2026-12-17 claude: demo removal also takes people, places and the created list, also when cards were already gone (components/shared/demo-{remove,panel,blueberry}.js, test)
- 2026-12-17 claude: sidebar New task button, left padding, dark contrast (side-nav.js/css, linear-keys.js)
2026-12-17 claude: Blue List DevTools console banner (components/shared/brand.js, CHANGELOG.md)
2026-12-17 claude: console banner also on the landing page (index.html)
2026-12-17 claude: HTML rabbit now eats a blueberry (all *.html).
2026-12-17 claude: reverted blueberry calendar dates at user request (calendar-grid.js, calendar-ui.css)
2026-12-17 claude: « Bloqué » uses the II pause icon in Table and card statut field (table-model.js, statut-match.js, priority-ui-statut-field.js).
2026-12-17 claude: a missing /components/ chunk is served no-store by the site Worker (worker/index.js, wrangler.jsonc, bundle-site.js new chunk names).
2026-12-17 claude: Automatisations tab Connecteurs (?tab=connectors): components/automations/automations-connectors.js, -ui.js, -ui.css, automations.html, guide, changelog.
- 2026-12-17 claude: add missing folder-open, stopwatch, login-2 icons (scripts/icons.map.json, generated icons, CHANGELOG.md)
- 2026-12-17 claude: Backspace/Delete removes the selection in Table, Kanban, Gantt (TableMenu.onDeleteKey in table-menu.js, test, docs, CHANGELOG.md)
- 2026-12-17 claude: History view names capitalized (history-page.js, test)
2026-12-17 claude: round Stop and Send buttons in the assistant composer (assistant-dock, assistant-chat-composer, kanban-ai isStopped)
- 2026-12-17 claude: performance page redesign (verdict, charts, sortable table); components/performance/*, test/performance.test.js. Dark/phone checked.
2026-12-17 claude: role is now multiple tags with suggestions (onboarding and settings). Files: components/shared/tag-field.js/.css, onboarding-ui.js, profile-settings.js, user-profile.js, onboarding.html, settings.html.
2026-12-17 claude: light-mode calendar styled like Google Agenda (components/calendar/calendar-ui.css)
2026-12-18 claude: side nav sub pages: full-pill right edge, smaller indents (components/shared/side-nav.css). Timing: see handoffs/2026-12-18-timing-ask-to-done.md
2026-12-18 claude: top search bar fills the page width, and on the dashboard matches the widget cards' left/right edges (components/shared/side-nav.css, side-nav.js followContent)
2026-12-18 claude: card side panel (TaskFocus) now pushes the view on wide screens in side-nav pages: padding-right needed !important to beat side-nav.css. components/shared/task-focus.css. Checked padding in Chromium at 1730/1000/700 px; not looked at in the full app.
- 2026-12-17 claude: fix CI, board catalog reads run in parallel; dropped 3 boot-perf markup tests for a lost, never-pushed refactor. Files: components/priority/priority-trello-board-card-badge.js, test/boot-perf.test.js.
2026-12-17 claude: changelog on the About page shows the time of each change (from git blame at deploy; deploy checkout now full history). Files: scripts/stamp-build.js, components/about/about-page.js/.css, .github/workflows/deploy.yml, test/changelog-build.test.js.
2026-12-18 claude: nicer Settings footer (link pills, build row with icons, exact time on hover). Files: settings.html, components/shared/trello-theme.css.
2026-12-18 claude: empty description placeholder says "Ajouter une description…" (components/dashboard/triage-ui.css, components/shared/card-quick.js)
2026-12-18 claude: removed unused leftovers from the repo audit (nested duplicate folder, old icons and docs, runner bat, gym, landing-lab, completion, setup/). See handoffs/2026-12-18-0935-claude-repo-audit.md.
2026-12-18 claude: Assistant new-conversation screen no longer shows the fixed starting points under the AI's suggestions (components/agent/assistant-welcome.css).
2026-12-18 claude: focus-bar points: a card with no saved progress starts at 0, so finishing it in one go earns points, never 0 (components/shared/focus-bar.js, test/focus-bar-model.test.js)
2026-12-18 claude: Table gets an Étoiles column (focus-bar points per task, min 1, blank for non-tasks) (components/table/table-model.js, table.html, components/shared/side-nav.js)
2026-12-18 claude: focus bar (top): click the task name opens its card; click or drag the bar sets progress via CardQuick.setCardProgress, 100 % completes (components/shared/focus-bar.js, focus-bar.css, card-quick.js)
2026-12-18 claude: Parcours canvas right-click 'Créer un nœud' and drag-a-link-and-release-on-empty-space creates a linked card there (components/shared/graph-canvas.js onContextMenu, components/journey/journey-ui-sub.js createNodeAt, e2e/specs/journey-create-node.spec.js)
2026-12-18 claude: failed notification trial shows channel, service reason, a hint and a copy button (components/work/notify-error.js, notify-ui.js, notify.css, worker notify routes.js and service.js; the Worker must be deployed for the service reason)
2026-12-19 claude: Gantt phone toolbar overflowed by 8 px at 375 px (more button cut, page scrolled sideways); fixed in components/gantt/gantt-table-look.css, checked by e2e/specs/gantt-phone-fit.spec.js. Today's header label was cut at phone width: scroll anchor in components/gantt/gantt-ui-chart.js. Playwright now uses /opt/pw-browsers/chromium when no channel is set (playwright.config.js).
2026-12-20 claude: orchestrator crashed with 'toClock is not a function' while dragging a card over a day column: dashboard-ui-zoom.js called toClock on TableModel (S.TM) instead of TodayModel (components/dashboard/dashboard-ui-zoom.js)
2026-12-20 claude: Gantt row actions (blocked, done, archive) moved into a ⋯ menu that opens the row context menu: gantt-ui-subtask.js, gantt-ui-chart.js, context-menu-builders.js, gantt-ui.css, gantt-table-look.css. Not looked at in a browser.
2026-12-20 claude: planner prompt now detects the title language and writes everything in it (no FR/EN mix); components/planner/planner-model.js, test/planner.test.js
2026-12-20 claude: assistant now gets real LLM model name in system prompt (context.llmModel). Files: components/agent/agent-chat-turn-rewrite.js, agent-context-system.js
2026-12-21 | claude | save status icons + offline journal verified (offline amber, 500 red, replay green); landed via other sessions' commits | components/work/work-saves.js work-sw.js work-sdk.js
2026-12-21 claude: QA pass: removed the deleted completion page from the smoke spec; changelog lines for the Mindmap lone group and install-page phone fixes (30e6993b). CHANGELOG.md, e2e/specs/smoke.spec.js
2026-12-21 claude: Terminer in the Mindmap right-click menu; longer explorer timeout (6 runs failed on teardown only). mindmap-ui-group.js, e2e/specs
2026-12-21 claude: browser tests (all specs but the explorer) run in CI and block the deploy. .github/workflows/e2e.yml, ci.yml, deploy.yml
