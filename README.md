# Crown of Ashes v2.1.0

**Crown of Ashes** is a top-down roguelite / bullet-hell dungeon crawler built with Vanilla JavaScript ES modules, HTML5 Canvas 2D, procedural Web Audio, and an authoritative Node.js 22 WebSocket + SQLite server.

Play solo, local co-op, or **2–4 player online co-op** with invite codes, client-side prediction, smooth entity interpolation, reconnection, persistent unlocks/achievements, an original adaptive 14-track procedural soundtrack, and a full pixel-art Settings screen.

## Architecture

```
┌─────────────────────────────┐   WebSocket (JSON, protocol v1)   ┌───────────────────────────┐
│ Client 1..4                 │ ──────── input (60 Hz) ─────────▶ │ Node.js 22 Server         │
│ - Modular Canvas Renderer   │ ◀────── snapshot (20 Hz) ───────  │ - Static HTTP + /healthz  │
│ - Local prediction + interp │ ◀──── discrete events (reliable)  │ - Lobby (4-char codes)    │
│ - Procedural Audio Engine   │                                   │ - Room sim (60 Hz fixed)  │
│ - Settings + Item Info UI   │                                   │ - SQLite (node:sqlite)    │
└─────────────────────────────┘                                   └───────────────────────────┘
```

- **Authoritative server:** Clients stream sequenced inputs (`{ seq, mx, my, aim, fire, dash, interact }`), and the server runs `shared/sim.js` at a fixed 60 Hz step. The only simulation-adjacent client preference is the explicit, server-validated per-player `autoPickup` boolean (`Automatic` vs `Press E`).
- **Seeded procedural maps:** Maps are regenerated identically on server and clients from `runSeed` and `floorSeed(runSeed, floor)` using `mulberry32` (`shared/rng.js`), with mathematically guaranteed key/lock solvability.
- **Original Procedural Web Audio (`client/js/audio/`):** 14 original 16-bar adaptive themes (title, character select, 6 biome groups across all 40 floors, shop, treasure/secret, curse, 3 boss themes with Phase-2 escalation, and Endless Mode ramp), 24+ procedural SFX with pitch variation, stereo panning, 24-voice cap, and zero node leaks. Append `?audio-debug` to inspect live theme, layer, BPM, voices, and node counters.
- **Settings & Accessibility (`client/js/settings.js`, `settingsUi.js`):** Versioned `coa_settings` store with 5 tabs (Audio, Video, Gameplay, Controls, Accessibility), live slider previews, interactive key rebinding, color-blind bullet palettes, high-contrast bullets, reduce motion, integer pixel scale (`Auto/2x/3x/4x`), and full gamepad navigation across every menu.
- **Item Info Before Pickup (`client/js/itemInfo.js`):** Smart non-occluding pixel-art info card (`Off / Nearby / Hold key`) avoiding the player and enemy projectile lanes, plus optional `Press E` pickup mode and a keyboard/gamepad-navigable Inventory detail pane.
- **Persistence & Ops:** Passwordless 32-byte identity tokens (SHA-256 hashed in SQLite with `PRAGMA user_version` schema versioning), versioned local run saves (`v: 2`), graceful `SIGTERM`/`SIGINT` shutdown, `/healthz` endpoint, structured JSON logs, and Docker `HEALTHCHECK`.

## Project Structure

```
Crown-of-Ashes/
├── shared/                # Pure deterministic ES modules shared by client & server
│   ├── constants.js       # Arena geometry, doors, tick rate (60 Hz)
│   ├── math.js            # Pure math & collision helpers
│   ├── rng.js             # Seeded mulberry32 PRNG + subsystem RNGs
│   ├── data.js            # 39 characters, 67 items, 40 floors, 26 bosses, achievements
│   ├── entities.js        # Player/enemy factories, passives, combat helpers
│   ├── map.js             # Seeded dungeon generation (0% lock soft-locks) & room entry
│   ├── sim.js             # createWorld(), step(), movePlayer(), hashWorldState()
│   ├── saveFormat.js      # Pure versioned v2 run serializer/deserializer + v1 migration
│   ├── snapshot.js        # Snapshot hydration & floor map regeneration
│   ├── netcode.js         # Client prediction, reconciliation & interpolation
│   └── protocol.js        # Message constants, validation, encode/decode
├── server/
│   ├── index.js           # Static HTTP, /healthz, WS server, rate limiting, SIGTERM shutdown
│   ├── lobby.js           # 4-char invite codes, session tokens, host transfer
│   ├── room.js            # 60 Hz fixed-step loop, input queues, 20 Hz snapshots
│   ├── db.js              # SQLite persistence + PRAGMA user_version schema versioning
│   └── package.json
├── client/
│   ├── index.html
│   ├── css/style.css
│   ├── assets/atlases/    # 7 packed pixel-art sprite atlases + manifest.json (890 sprites)
│   └── js/
│       ├── audio/         # engine.js, sfx.js, music.js, themes.js, index.js
│       ├── render/        # effects.js, world.js, hud.js, menus.js, overlays.js
│       ├── settings.js    # Versioned settings store, validation & key rebind
│       ├── settingsUi.js  # Pixel-art 5-tab Settings screen
│       ├── itemInfo.js    # Pure pickInfoTarget() & layoutInfoCard()
│       └── ...            # main, state, assets, animator, pixfont, net, lobbyUi, input, save, utils
├── art/                   # 48-color master palette, source sprites, Python generators & QA validator
├── scripts/
│   ├── audit.js           # Headless base-game audit (maps, bots, economy, bosses, items, saves)
│   ├── bots.js            # Multi-room 4-player WebSocket stress bots
│   └── lint.js            # Zero-dependency syntax & ES import verifier
├── tests/                 # 43 Node tests (art, audio, settings, item-info, save, determinism, netcode, server)
├── eslint.config.mjs      # Dev-only ESLint 9 flat config (excluded from Docker image)
├── Dockerfile             # Non-root node:22-alpine image with HEALTHCHECK
└── docker-compose.yml
```

## Quick Start (Docker Compose)

```bash
docker compose up -d --build
```

Open **http://localhost:8080** in your browser (or **http://localhost:8080/?audio-debug** for live audio telemetry).

### Running Without Docker (Node.js 22+)

```bash
cd server && npm install --omit=dev && cd ..
npm start
```

### Server Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8080` | HTTP & WebSocket listen port |
| `HOST` | `0.0.0.0` | Bind address |
| `MAX_ROOMS` | `50` | Maximum concurrent active rooms |
| `DB_PATH` | `data/ashes.db` | SQLite database file path (or `:memory:`) |
| `NODE_ENV` | `development` | Set `production` to disable serving `/tests/` |
| `LOG_SILENT` | `0` | Set `1` to silence structured JSON logs |

Health probes: `GET /health` and `GET /healthz` return `{ ok, status, version, rooms, maxRooms, protocolVersion, dbSchemaVersion, uptimeSec }`.

### HTTPS / `wss://` Production Deployment

Put the container behind HTTPS using [deploy/Caddyfile](deploy/Caddyfile) or [deploy/nginx.conf](deploy/nginx.conf). SQLite data persists in the `ashes-data` Docker volume (`/app/data/ashes.db`).

## Controls

All core gameplay keys can be rebound in **Impostazioni → Comandi** (`Escape` is reserved for Pause/Back). Every menu and the Settings screen are fully navigable with keyboard, mouse, or gamepad.

| Default Input | Gamepad | Action |
| --- | --- | --- |
| `W A S D` (rebindable) | Left Stick / D-Pad | Move / Navigate menus |
| Mouse | Right Stick | Aim |
| Left Click | Right Stick / `RT` / `A` | Shoot (swappable with Dash on pad) |
| `Shift` (rebindable) | `LT` / `LB` / `B` | Dash |
| `E` (rebindable) | `X` / `RB` | Interact / Shop Buy / Pickup (Press E mode) |
| `Alt` (rebindable) | `Y` | Hold for Item Info Card (in Hold Key mode) |
| `TAB` (rebindable) | `Select` | Inventory (Arrows/Mouse inspect items) |
| `P` (rebindable) / `Esc` | `Start` | Pause |
| `V` (rebindable) | — | Mute / Unmute all audio |
| `I` (Menu / Pause) | — | Open Settings screen |
| `O` (Menu) | — | Open Online Lobby |
| `F2` | — | Debug toggle: Pixel-Art Sprites / Legacy Geometric Shapes |
| `F3` | — | Debug overlay: FPS, Netcode telemetry & Hitbox outlines |
| `F4` | — | Toggle Simulated Latency (`120 ms ±30 ms, 3% loss`) |
| `F5` / `F9` (Solo) | — | Quick Save / Quick Load local run |

## Testing, Linting & Audit Scripts

```bash
# Run all 43 unit, audio, settings, item-info, save, determinism, netcode & server tests
npm test

# Syntax & ES import verification (zero dependencies)
npm run lint

# Dev-only ESLint check (no-undef, no-unused-vars, no-unreachable)
npx eslint shared server client/js scripts tests

# Validate 48-color master palette, sprite naming & packed atlas integrity
python3 -B art/tools/validate_art.py

# Run automated headless base-game audit (8,000 maps, 117 bots, 26 bosses, 67 items)
npm run audit:game

# Run 4-player WebSocket stress bots
npm run bots
```

## Credits

- **Original Art & Audio:** All pixel-art sprites, animations, bitmap fonts (`art/`), procedural sound effects, and the 14-track adaptive soundtrack (`client/js/audio/`) are **100% original work generated entirely in code** for Crown of Ashes, with zero third-party or copyrighted media assets.
- See [CHANGELOG.md](CHANGELOG.md), [HEALTH.md](HEALTH.md), [GAME_AUDIT.md](GAME_AUDIT.md), and [BALANCE_PROPOSALS.md](BALANCE_PROPOSALS.md) for detailed engineering reports.
