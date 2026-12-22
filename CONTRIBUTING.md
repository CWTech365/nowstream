# Contributing to nowstream

This is a private application generated from `xuple/evolayer-base-starter`. These
notes are for people working on **this app** — not on the public starter.

## Boundaries

- **Don't edit `vendor/`.** Framework features, ontology, and `evolayer:*` commands
  live in the `xuple/evolayer-base` package — change them upstream, then pull with
  `php artisan evolayer:resync`.
- App-owned code (your pages, routes, config, marketing) is yours to change freely.

## Before you push

```bash
composer test
npm run types:check
composer lint:check && npm run lint:check
npm run build
```

## Agent guidance

See `AGENTS.md` / `CLAUDE.md` for the full starter→app boundary and conventions.
