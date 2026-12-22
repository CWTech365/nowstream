# nowstream

> **Your application** — created from [`xuple/evolayer-base-starter`](https://github.com/xuple/evolayer-base-starter), **not the public starter.** See `AGENTS.md` / `CLAUDE.md` for agent guidance and the starter→app boundary.

A Laravel · React · Inertia application built on **EvoLayer Base** — the AI / ontology / blocks substrate for the `laravel/ai` SDK.

<!-- evolayer-application-profile:start -->
> **Operational profile: application.** Public registration, known demo credentials, and bundled example surfaces are disabled. Regenerate Wayfinder and ontology contracts, run the Starter verification gates, and deliberately update the exact Base pin when adopting a reviewed release.
<!-- evolayer-application-profile:end -->

## Getting started

The `create-project` hook already generated an app key, an SQLite database, ran migrations + seeders, and compiled the Wayfinder/ontology caches. To run it locally:

```bash
composer install
npm install
composer dev          # server + queue + logs + Vite together
```

## How the pieces fit

- **You own** your routes, models, config, branding, and any surface you eject.
- **EvoLayer Base manages** the AI runtime, ontology, `evolayer:*` commands, and example surfaces — kept current via `composer evolayer:resync` so your tree stays clean. **Never edit `vendor/`.**
- **Ejecting empowers you:** `php artisan evolayer:eject <surface>` hands you full ownership of a managed surface's code.

| Layer | Owns |
| --- | --- |
| `xuple/evolayer-base` (package) | Examples, blocks, agents, ontology, `evolayer:*` commands, the `evolayer.base.*` config shape |
| **this app** | Your routes, pages, models, config, branding, migrations, deployment |

## Example surfaces & feature flags

Every bundled surface toggles independently via an `EVOLAYER_BASE_EXAMPLE_*` flag in `.env` (substrate capabilities use `EVOLAYER_BASE_FEATURE_*`). Set a flag to `false` to drop that surface's routes and sidebar entry.

| Flag | What it adds |
| --- | --- |
| `EVOLAYER_BASE_EXAMPLE_MARKETING_PAGES` | Public `/about` explainer alias (authenticated `/home` is host-owned, always on) |
| `EVOLAYER_BASE_EXAMPLE_THREAD_STUDIO` | ThreadStudio — streaming AI compose with structured output |
| `EVOLAYER_BASE_EXAMPLE_PRD_STUDIO` | PRD Studio — turn notes into scoped requirements |
| `EVOLAYER_BASE_EXAMPLE_ADMIN_INBOX` | Admin inbox for contact-form submissions |
| `EVOLAYER_BASE_EXAMPLE_CONTACT_AI` | AI-assisted contact form (triage, auto-tagging) |
| `EVOLAYER_BASE_EXAMPLE_VOICE_INPUT` | Voice-input block |
| `EVOLAYER_BASE_EXAMPLE_AI_TEXT_FIELD` | `<AiTextField>` — inline streaming suggestions |
| `EVOLAYER_BASE_FEATURE_CONTACT_ATTACHMENTS` | Contact-form attachments (medialibrary) |

## AI providers

EvoLayer Base streams structured output via the `laravel/ai` SDK (defaults to **Gemini**; also supports OpenAI, Anthropic, DeepSeek, Groq, xAI, Mistral, Ollama). Set your provider key in `.env` (`GEMINI_API_KEY`, `OPENAI_API_KEY`, …) then verify end to end:

```bash
php artisan evolayer:ai:stream-check gemini
```

If streaming misbehaves, run `php artisan evolayer:doctor` — it health-checks the install (including the committed `laravel/ai` structured-streaming patch).

## Updating the framework

```bash
composer update xuple/evolayer-base
composer evolayer:resync
```

`evolayer:resync` is manifest-safe — it updates pristine stubs, keeps your edits, and skips ejected surfaces (`--force` to overwrite local edits, `--dry-run` to preview). Fix package internals [upstream](https://github.com/xuple/evolayer-base), then resync here — never by editing `vendor/`.

## Tooling & verification

```bash
composer dev          # server + queue + logs + Vite
php artisan evolayer:doctor
composer test         # Pest 4
composer lint         # Pint
npm run types:check   # tsc --noEmit
npm run build         # Vite client + SSR
```

This app is pre-wired for AI coding agents (Claude Code, Codex, OpenCode, Cursor) via [Laravel Boost](https://laravel.com/docs/boost) — see `AGENTS.md` / `CLAUDE.md`. Boost is a `require-dev` dependency, so the MCP layer needs dev dependencies installed.

## Notes

- Commit `composer.lock` for reproducible installs (team / CI / production).
- Optional: claim your own Composer package name with `composer config name app/nowstream`.
