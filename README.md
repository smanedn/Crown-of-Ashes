# Crown of Ashes v2.0 (Online Multiplayer)

**Crown of Ashes** is a top-down roguelite / bullet-hell dungeon crawler built with Vanilla JavaScript, HTML5 Canvas, Web Audio, and an authoritative Node.js 22 WebSocket + SQLite server.

Play solo, local co-op, or **2–4 player online co-op** with invite codes, client-side prediction, smooth entity interpolation, reconnection, and persistent unlocks/achievements.

## Architecture

```
┌─────────────────────────┐   WebSocket (JSON, protocol v1)   ┌───────────────────────────┐
│ Client 1..4             │ ──────── input (60 Hz) ─────────▶ │ Node.js 22 Server         │
│ - HTML5 Canvas + HUD    │ ◀────── snapshot (20 Hz) ───────  │ - Static HTTP + WS (ws)   │
│ - Local prediction      │ ◀──── discrete events (reliable)  │ - Lobby (4-char codes)    │
│ - 100ms interpolation   │                                   │ - Room sim (60 Hz fixed)  │
│ - Gamepad + Web Audio   │                                   │ - SQLite (node:sqlite)    │
└─────────────────────────┘                                   └───────────────────────────┘
```

- **Authoritative server:** Clients never send positions, HP, damage, or loot. They stream sequenced inputs (`{ seq, mx, my, aim, fire, dash, interact }`), and the server runs `shared/sim.js` at a fixed 60 Hz step.
- **Seeded procedural maps:** Maps are never sent over the network — server and clients regenerate identical floors from the shared `runSeed` and `floorSeed(runSeed, floor)` using `mulberry32` (`shared/rng.js`).
- **Lag compensation:** Instant local movement/dash prediction with `ack` reconciliation (smooth 20% correction under 40 px, snap over 40 px) + 100 ms buffered remote entity interpolation & linear bullet extrapolation.
- **Resilience & anti-cheat:** 30 s disconnect grace period (invulnerable standing still) with `resumeToken` tab-reload/reopen recovery, two-tab replacement, 60 s empty-room cleanup, 1 KB client message cap, and 90 inputs/s rate limiting.
- **Persistence:** Passwordless 32-byte identity tokens (only SHA-256 hashes stored in SQLite) tracking unlocks, server-evaluated achievements, and run history across server restarts.

## Project Structure

```
Crown-of-Ashes/
├── shared/                # Deterministic ES modules shared by client & server
│   ├── constants.js       # Arena geometry, doors, tick rate (60 Hz)
│   ├── math.js            # Pure math & collision helpers
│   ├── rng.js             # Seeded mulberry32 PRNG + subsystem RNGs
│   ├── data.js            # 39 characters, 40 floors, items, bosses, achievements
│   ├── entities.js        # Player/enemy factories, passives, combat helpers
│   ├── map.js             # Seeded dungeon generation & room entry
│   ├── sim.js             # createWorld(), step(), movePlayer(), hashWorldState()
│   ├── snapshot.js        # Snapshot hydration & floor map regeneration
│   ├── netcode.js         # Client prediction, reconciliation & interpolation
│   └── protocol.js        # Message constants, validation, encode/decode
├── server/
│   ├── index.js           # Static HTTP + WebSocket server + rate limiting
│   ├── lobby.js           # 4-char invite codes, session tokens, host transfer
│   ├── room.js            # 60 Hz fixed-step loop, input queues, 20 Hz snapshots
│   ├── db.js              # SQLite persistence (players, unlocks, achievements, runs)
│   └── package.json
├── client/
│   ├── index.html
│   ├── css/style.css
│   ├── assets/atlases/    # Packed pixel-art sprite atlases + manifest.json
│   └── js/                # main, state, assets, animator, pixfont, net, lobbyUi, predict, interp, input, audio, render, save, utils
├── art/
│   ├── palette/           # 48-color master palette (palette.json + palette.png)
│   ├── source/            # Source pixel-art PNGs (characters, enemies, bosses, tiles, items, fx, ui)
│   ├── tools/             # Zero-dependency Python sprite generators, atlas packer, validator & preview.html
│   └── review/            # Phase contact sheets & automated QA checks
├── scripts/bots.js        # Multi-room 4-player WebSocket stress bots
├── deploy/                # Caddyfile & nginx.conf templates for HTTPS/wss://
├── tests/                 # Determinism, purity, lobby, netcode, boss, reconnect & SQLite suites
├── Dockerfile
└── docker-compose.yml
```

## Quick Start (Docker Compose)

```bash
docker compose up -d --build
```

Open **http://localhost:8080** in your browser. To test online multiplayer locally, open two browser tabs, press **`O`** (or click **🌐 Online**) in both, create a room in Tab 1, and join with the 4-character invite code in Tab 2.

### Running Without Docker (Node.js 22+)

```bash
cd server && npm install --omit=dev && cd ..
npm start
```

### HTTPS / `wss://` Production Deployment

Browsers block `ws://` from `https://` pages. Put the container behind HTTPS using the included reverse-proxy templates in [deploy/Caddyfile](deploy/Caddyfile) (automatic Let's Encrypt) or [deploy/nginx.conf](deploy/nginx.conf) (includes `Upgrade` and `Connection "upgrade"` WebSocket headers). SQLite data persists in the `ashes-data` Docker volume (`/app/data/ashes.db`).

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / Left Stick / D-Pad | Move |
| Mouse / Right Stick | Aim |
| Left Click / Right Stick / `RT` / `A` | Shoot |
| `Shift` / `LT` / `LB` / `B` | Dash |
| `E` / `X` / `RB` | Interact / Buy in Shop |
| `TAB` / `Select` | Inventory |
| `P` / `Esc` / `Start` | Pause |
| `O` (Menu) | Open Online Lobby |
| `V` | Mute / Unmute chiptune SFX |
| `F2` | Toggle Pixel-Art Sprites / Legacy Geometric Shapes |
| `F3` | Toggle Netcode Debug Overlay + Exact Hitbox Outlines |
| `F4` | Toggle Simulated Latency (`120 ms ±30 ms, 3% loss`) — or append `?lag=120&jitter=30&loss=0.03` |
| `F5` / `F9` (Offline) | Quick Save / Quick Load local run |

## Testing, Art Pipeline & Stress Bots

```bash
# Validate 48-color master palette, outlines, naming & packed atlas integrity
python3 -B art/tools/validate_art.py

# Rebuild packed sprite atlases into client/assets/atlases/
python3 -B art/tools/pack_atlas.py

# Run all unit, art-pipeline, determinism, purity guard, netcode & server tests
docker run --rm crown-of-ashes-game npm test

# Run 4-player WebSocket stress bots (4 rooms x 4 bots for 10s)
docker run --rm crown-of-ashes-game node scripts/bots.js --self-hosted --rooms=4 --players=4 --seconds=10
```

## Roadmap (v2.1+)

- Binary snapshot encoding (`DataView` / MessagePack) and delta compression against the last acknowledged snapshot.
- Public matchmaking and optional account linking.
- Match replays (recorded seed + input log) and Daily Run leaderboards.
- Spectator mode and synchronized puzzle rooms / environmental hazards.
- Mobile touch controls and optional voice chat.
