# Settings > Security has no account info and no session list

## Asked
Found by a review agent on 2026-12-17 (no user request). The Security section is thin.

## Evidence
- `components/work/security-ui.js:110`: the panel is only `row(T.data)` and `row(T.account)`.
- `components/work/security-ui.js:17` and `:21`: the account row offers only "Delete my account" (and its French twin).
- No row shows which account is signed in, or lists active sessions or devices, and none can be revoked. Grep for "session" in this file finds only the local-storage clear on sign-out (line 50).

## Plan
- [ ] Add an account row: signed-in identity (name and email as the provider gives them), sign-in provider, and when it was created
- [ ] Add a sessions row: list active sessions (browser or device, last seen, approximate place), mark the current one
- [ ] Add "Sign out this session" and "Sign out all other sessions" actions, with a confirm step for the second
- [ ] Back the list with a Worker endpoint that lists and revokes sessions for the caller only
- [ ] Both languages: strings in the i18n file (en and fr, Québec French)

## Decisions still open
- Whether session records are stored (needs a store and retention) or only the current session is shown. Ask Alex before adding storage.

## Done when
- The Security section shows the account and a session list, and a revoke action signs that session out (tested against the endpoint with a fake session store).
- `npm run check` passes; screenshots at phone and desktop widths, light and dark.
