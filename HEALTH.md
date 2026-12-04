# Crown of Ashes — Project Health Report (`v2.1.0`)

Tracks baseline state (`v2.0.0`) vs final verified state (`v2.1.0`) across all workstreams.

## 1. Verification Results (`v2.1.0` Final)

| Check | Command | Baseline (`v2.0.0`) | Final (`v2.1.0`) |
| --- | --- | --- | --- |
| Unit & integration tests | `npm test` (Docker `node:22-alpine`) | 24/24 PASS (`357 ms`) | **43/43 PASS** (`~400 ms`) |
| Static lint & import check | `npm run lint` | Not present | **PASS (0 errors across all JS modules)** |
| Art pipeline validation | `python -B art/tools/validate_art.py` | PASS (890 sprites, 0 errors) | **PASS (890 sprites, 0 errors)** |
| Multiplayer bot smoke test | `node scripts/bots.js --self-hosted --rooms=2 --players=4 --seconds=4` | PASS (0 errors, +3.38 MB) | **PASS (0 errors)** |
| Headless base-game audit | `node scripts/audit.js` | 6 Critical, 9 High, 572/8,000 unsolvable maps, 36/36 stack bugs | **0 Critical bugs, 0/8,000 unsolvable maps, 0/36 stack bugs, 0 desc mismatches** |
| Renderer visual parity | Pixel diff `menu_phase4.png` vs `menu_post_refactor.png` | Monolith `render.js` (1,884 LOC) | **Modular `render/` (63 LOC coordinator); 98.91% pixel identity** (diff strictly animated stars/idle frames) |

## 2. Health & Infrastructure Closure Matrix

| Area | `v2.0.0` Baseline | `v2.1.0` Status |
| --- | --- | --- |
| **Audio engine** | 9 SFX only; no buses/music/voice cap | **DONE** — `client/js/audio/` bus graph, compressor, reverb, 14 original 16-bar themes, 24+ SFX, 24-voice cap, node cleanup, `?audio-debug`. |
| **Settings** | None (`coa_sfx_muted` only) | **DONE** — `client/js/settings.js` (`coa_settings` v1) + 5-tab pixel-art Settings screen, key rebind, gamepad nav across all menus, accessibility palettes. |
| **Item info** | Name only before contact pickup | **DONE** — Tier A smart non-occluding card + Inventory detail pane; Tier B server-validated per-player `autoPickup` (`Automatic` / `Press E`). |
| **Client & protocol tests** | 0 tests for audio/settings/item-info/save | **DONE** — +19 new tests (`audio-themes`, `settings`, `item-info`, `save`, `/healthz` + `PRAGMA user_version`, `OfflineAudioContext`). |
| **Linting & CI** | No linter | **DONE** — Dev-only `eslint.config.mjs` (`no-undef`, `no-unused-vars`, `no-unreachable`), zero-dep `scripts/lint.js`, wired into `.github/workflows/ci.yml`. |
| **Legacy `F2` render code** | Mixed in 1,884-LOC `render.js` | **DOCUMENTED & KEPT AS DEBUG TOGGLE** — Retained cleanly as the `F2` legacy shape comparison view (`ui.useLegacyShapes`), isolated inside modular `client/js/render/`. |
| **Renderer modularization** | 1,884-LOC monolith `render.js` | **DONE** — Split into `render.js` (63 LOC) + `render/{effects,world,hud,menus,overlays}.js`, verified by screenshot comparison. |
| **Save schema** | Unversioned `coa_run`, missing `trapdoor` | **DONE** — `shared/saveFormat.js` (`v: 2`), full room state, exact `hashWorldState` round-trip, automatic v1 migration. |
| **Server ops** | `/health` only, no `SIGTERM`, no DB schema version | **DONE** — `/healthz` + `/health`, graceful `SIGTERM`/`SIGINT` shutdown, env vars (`PORT`, `HOST`, `MAX_ROOMS`, `DB_PATH`, `LOG_SILENT`), SQLite `PRAGMA user_version = 1`. |
| **Docker** | Non-root `USER node`, no `HEALTHCHECK` | **DONE** — Added built-in Node `fetch` `HEALTHCHECK` against `/healthz`, tightened `.dockerignore` (excludes `art`, `eslint.config.mjs`, docs, `.github`). |
| **Docs & version** | `2.0.0`, no changelog/credits | **DONE** — Bumped to `2.1.0`, updated `README.md` (with Credits), added `CHANGELOG.md` and `BALANCE_PROPOSALS.md`. |

## 3. Determinism Baseline Note
- `v2.0.0` golden hash: `fdaf4634e314a65e` (unchanged through Phases 1–5).
- `v2.1.0` golden hash: `5be20428d7ce4758` (deliberately updated in Phase 6 after fixing `genMap()` lock-solvability, enforcing locked doors in `shared/sim.js`, fixing `challenge` room spawns, and fixing `stack: false` duplication).
