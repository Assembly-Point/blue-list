# Notifications (open app)

One service, in the account's Durable Object, that every feature of bluelist.io/app uses to reach the person. Code: `workers/trello-sheet-sync/src/work/notify/`.

## What a feature calls

| From | Call | Effect |
|---|---|---|
| A view (browser) | `BlueNotify.send(note)` | announce now |
| A view (browser) | `BlueNotify.schedule(note, at)` / `BlueNotify.cancel(key)` | announce at a time, even with every tab closed (timers) |
| The Worker | `store.notifications(user, 'send', { note })` | announce now |
| An automation | the block "Me notifier" | announce now |

A note is `{ kind, title, body, url, key, cardId }`. `kind` is `due`, `timer`, `automation` or `digest`. `url` must be inside `/app/`. A note with a `key` is announced once.

Every note lands in the bell (the last 100 are kept). It then goes out on each channel that is on and chosen for its kind in Settings > Notifications, unless the quiet hours are running. The store itself produces two kinds: `due` (a card's due date, by the chosen lead) and `digest` (the morning summary).

## Channels and their secrets

A channel is listed in Settings only when the Worker has what it needs (`wrangler secret put <NAME>` in `workers/trello-sheet-sync`).

| Channel | Needs | Notes |
|---|---|---|
| This device (web push) | nothing | The VAPID key pair is made once and kept in the Durable Object instance `notify`. On iPhone, the app must be on the home screen. |
| Email | `SENDGRID_API_KEY`, `NOTIFY_EMAIL_FROM` | SendGrid v3 `mail/send`. The sender must be verified in SendGrid. Goes to the account's Google address only, and is off until switched on. |
| Gmail | the Google sign-in client | Scope `gmail.send` (sensitive: add it to the consent screen). Sends from the person to themselves. |
| Telegram | `TELEGRAM_BOT_TOKEN` | One Blue List bot, made with @BotFather. The Worker registers its webhook (`/app/api/notify/telegram`) and commands by itself. Linked by `t.me/<bot>?start=<code>`, private conversations only; `/stop` unlinks. |
| Signal | `SIGNAL_API_URL`, `SIGNAL_NUMBER`, optional `SIGNAL_API_AUTH` | Signal has no public API: this is a [signal-cli-rest-api](https://github.com/bbernhard/signal-cli-rest-api) server you run, with a registered sender number. A number is confirmed by a code first. |

`NOTIFY_CONTACT` (optional) is the contact address given to push services; the default is `https://bluelist.io`.

## Limits

200 notes a day per account, 100 planned notes, 10 devices, 3 Signal codes a day. A service that fails is tried once more; a refusal (4xx) is recorded on the note and not repeated. A device the browser dropped (404, 410) is forgotten.

## Routes

Listed at the top of `notify/routes.js`. All need the session, except the bot's webhook, which Telegram signs with a secret derived from `SESSION_SECRET`.
