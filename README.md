# JotOS — The Investor's Republic

*A Tiny Mana Studios game (working title).* Become a citizen of Jottonia, read the news, trade satirical stocks on Robin U, buy absurd luxuries on Jotazon and climb the weekly Rich List — all on a fictional smartphone. **In Gold We Trust.**

> Current build: **Phase 2** — online season with real citizens (email sign-in, server-run market) plus an offline demo. Spenn is fictional and has no real-world value.
>
> Play: https://spenn.now/play/ (also https://tinymana.github.io/jot.os/play/, which redirects)

## Run it
```bash
npm install
npm run dev          # website: http://localhost:5173/   game: http://localhost:5173/play/
npm test             # engine tests
npm run build && npm run e2e   # end-to-end smoke test + screenshots in ./screenshots
npm run balance -- 200         # economy balance report
```
The production build (`npm run build` → `dist/`) is fully static and can be hosted anywhere (e.g. GitHub Pages). Online multiplayer (Phase 2) needs a hosted backend — see `ARCHITECTURE.md`.

## Docs
- [BIBLE.md](BIBLE.md) — game design · [ECONOMY.md](ECONOMY.md) — rules & numbers · [DECISIONS.md](DECISIONS.md) — what's approved / proposed
- [ARCHITECTURE.md](ARCHITECTURE.md) · [ROADMAP.md](ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md) · [ASSET_MANIFEST.md](ASSET_MANIFEST.md) · [CLAUDE.md](CLAUDE.md)
- Dev notes for the website live in [`devlog/`](devlog/README.md).
