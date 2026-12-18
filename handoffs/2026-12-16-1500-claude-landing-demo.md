# Demo without sign-in
- **Agent:** claude (Sonnet 5.5)

## Asked
A "Voir une démo" button on the landing page: the app with demo data, no sign-in, edits stay client side.

## Plan
- [x] in-browser backend reusing the Worker's NativeBoard and rpc code
- [x] dist/demo/ pages built by build-site.js, seeded by DemoBlueberry
- [x] landing button, changelog, test
- [x] checks, commit, on `main`

## Decisions
- Data in sessionStorage: per tab, gone when the tab closes.
- Demo skips the onboarding and does not set `tp-onboarded` (real first launch unaffected).

## Files touched
- `scripts/demo/`, `scripts/build-demo.js`, `scripts/build-site.js`, `components/work/work-sdk.js`, `components/shared/view-tabs.js`, `index.html`, `test/demo-store.test.js`, `.claude/launch.json`

## Retro
- **Verified how:** unit tests, structure check, browser pane (desktop: dashboard, kanban, gantt, card; phone: dashboard), add card + reload.
- **Perfect?** no: AI assistant, Documents, Mindmap, Entités not clicked through in the demo; dark theme only.
- **Follow-up:** none.
