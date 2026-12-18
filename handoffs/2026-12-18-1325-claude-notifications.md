# Notification system (push, SendGrid, Gmail, Telegram bot, Signal)

- **Agent:** claude
- **Asked at:** 2026-12-18 13:25 (UTC, cloud session)
- **Finished at:** 2026-12-18 15:40

## Asked
A rich notification system Blue List can use to reach the user: web push, email through SendGrid and Gmail, a Telegram bot, Signal. Reading taken: one server-side service for the open app (/app) that any feature calls, with a Settings section to connect channels and choose what goes where. A second ask came mid-task (a task timer with play, countdown, add time, complete): done in a parallel worktree, see `2026-12-18-1327-claude-card-timer.md`, and wired to this system at the end.

## Plan
- [x] Worker: `src/work/notify/` (model, web push, channels, service, hub, account glue, routes)
- [x] Store: hidden buckets, alarm, due reminders, morning summary, scheduled notes
- [x] Telegram bot: one Blue List bot, linked by a `t.me/<bot>?start=<code>` link, `/stop`, `/aide`
- [x] Settings > Notifications (channels, what goes where, reminder lead, quiet hours)
- [x] Bell: the account's inbox feeds the existing bell (notices.js); service worker shows pushes
- [x] Automations block "Me notifier"; `BlueNotify.send / schedule / cancel` for the views (timers use it)
- [x] Tests, docs (both languages), changelog line
- [x] checks pass; committed; on `main`

## Decisions
- Channels the server has no secret for are not listed at all (no control for a feature that does not work).
- Web push needs no setup: the VAPID key pair is generated once and kept in a shared Durable Object instance (`notify`).
- Telegram is one platform bot (`TELEGRAM_BOT_TOKEN`), not the per-person bot of Automations: one tap to connect.
- Signal has no official API: the server talks to a self-hosted signal-cli-rest-api (`SIGNAL_API_URL`, `SIGNAL_NUMBER`); a number is confirmed by a code before anything else is sent to it.
- SendGrid email is opt-in (off until the person switches it on); it goes to the account's own Google address only.
- The old Resend path for /work card timers (`src/timers.js`) is left as it is.

## Files touched
- `workers/trello-sheet-sync/src/work/notify/*`, `store.js`, `index.js`, `app.js`, `automations/*`, `wrangler.jsonc`
- `components/work/notify-ui.js`, `notify.css`, `work-notify.js`, `work-sw.js`, `work-account.js`, `components/shared/notify-client.js`
- `settings.html`, `components/shared/settings-nav.js`, `settings-index.js`, `view-tabs.js`, `components/automations/automations-nodes.js`
- `test/notify-*.test.js`, `docs/notifications.md`, `docs/guide/{en,fr}/`

## Changelog line
- Notifications : nouveau dans Paramètres. Recevez vos échéances, minuteurs, automatisations et un résumé du matin sur cet appareil (notification push), par courriel, Gmail, Telegram ou Signal, et choisissez quoi va où. La cloche garde les dernières.

## Retro
- **Duration:** about 135 min.
- **Verified how:** unit tests (notify-*.test.js, push decrypted with node crypto), `npm run check`, Settings > Notifications looked at in a browser at 1280 and 390 px, dark and light, against a fake API (channels, Signal form, error line, options). No real SendGrid, Gmail, Telegram, Signal or push service was called.
- **Wasted time on:** nothing.
- **Faster next time:** a local wrangler recipe with a fake Google would let the routes be exercised end to end.
- **Perfect?** no: the channels are untested against the real services, and the owner must add the secrets.
- **Follow-up:** see `OPEN.md` (secrets to add, Gmail scope on the consent screen, one real test per channel).
