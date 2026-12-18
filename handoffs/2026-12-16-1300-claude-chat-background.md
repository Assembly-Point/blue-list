# Assistant: answers in the background

## Asked
Left badges for notifications; AI answers later so several conversations run at once. Study Orville (vvd-photo-metadata) and improve the assistant.

## Plan
- [x] Controller: working/unread status, saveBackground
- [x] Park a running answer on switch, finish it headless (actions still apply)
- [x] Left badge in the list, count on the folded "Conversations"
- [ ] Orville ports below (not done: skipped 2026-12-17, each port is a feature in a separate repo (vvd-photo-metadata) and needs its own design; see OPEN.md)

## Decisions
- Only plain answers are parked; lanes, queue and interview still lock switching.
- vvd-orville repo is a service orchestrator, not the assistant. The assistant Orville is in vvd-photo-metadata/src/vvd_photo/orville (home-threads.js, chat.py, toolbox.py, meter.py).

## Files touched
agent-chats.js, agent-chats-ui.js, agent-chats.css, agent-ui-chat.js, agent-ui-lane.js, agent-ui-btn.js, test/agent-chats.test.js

## Changelog line
Done (fr).

## Retro
Duration: ~40 min; Verified how: unit test, badge render in browser pane (list harness; real answer path not run, no provider); Perfect? no; Follow-up: see OPEN.md
