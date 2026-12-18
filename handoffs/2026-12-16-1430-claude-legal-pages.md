# Nicer privacy and terms pages
- **Agent:** claude (Sonnet 5.5)
- **Asked at:** 2026-12-16 14:20
- **Finished at:** 2026-12-16 14:35

## Asked
Make the privacy policy much nicer, same with terms. No terms page existed, so one was written.

## Plan
- [x] redesign privacy.html, add terms.html (components/legal/)
- [x] footer link, changelog line
- [x] structure check, render (desktop, phone, dark), on `main`

## Decisions
- Own stylesheet: site-page.css stays for changelog, status, roadmap.
- One language at a time, `?lang=en` (`#en` still works).
- Privacy wording unchanged. Terms wording is a new draft (Quebec law).

## Files touched
- `privacy.html`, `terms.html`, `components/legal/*`, `index.html`, `CHANGELOG.md`

## Changelog line
Les pages de confidentialité et de conditions d’utilisation (nouvelle) sont plus claires.

## Retro
- **Duration:** 15 min.
- **Verified how:** renders in tmp/legal-*.png (Edge, file://).
- **Wasted time on:** other: long heredoc truncated; main tree had another session's merge, used a worktree.
- **Faster next time:** Write files directly.
- **Perfect?** no: terms text needs the owner's review.
- **Follow-up:** owner reads bluelist.io/terms.
