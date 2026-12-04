# Changelog

All notable changes to **Crown of Ashes** are documented in this file.

## [2.1.0] — 2026-12-04

### Added
- **Original Procedural Web Audio Engine & Soundtrack (`client/js/audio/`):**
  - Modular bus graph (`sfxBus` + `musicBus` → low-pass/pause/duck + cached impulse-response `ConvolverNode` reverb → `masterBus` → `DynamicsCompressorNode` → destination) with perceptual `v * v` volume curves, -6 dB stinger ducking, 24-voice SFX cap, and automatic `disconnect()` cleanup on `ended`.
  - Look-ahead `ctx.currentTime` music scheduler (`LOOKAHEAD = 0.12 s`, `TICK_MS = 25 ms`) using an isolated local PRNG (`makeAudioRng`) that never touches `shared/rng.js`.
  - **14 original 16-bar adaptive themes**: Title, Character Select, 6 biome groups covering all 40 floors (`crypt`, `inferno`, `abyss`, `sanctuary`, `wilds`, `clockwork`), Shop, Treasure/Secret, Curse (detuned Locrian), and 3 Boss themes (`boss_generic`, `boss_titan`, `boss_apex`) with Phase-2 escalation, Endless Mode tempo/intensity ramp, 3 smooth adaptive layers (`Explore` / `Combat` / `Danger`), and low-HP heartbeat + low-pass filter.
  - **15+ new procedural SFX** (menu navigation, toggle, shop buy/deny, doors, boss intro, heartbeat, dash ready, level up, rarity-tiered pickups, chest, revive, victory, game over) with ±3% pitch variation, 50 ms per-sound rate limit, and subtle stereo panning.
  - Live `?audio-debug` HUD overlay and `OfflineAudioContext` verification in `tests/browser-test.html`.
- **Versioned Settings System & Pixel-Art Settings Screen (`client/js/settings.js`, `client/js/settingsUi.js`):**
  - Persisted under `coa_settings` (`{ v: 1, ... }`) with validation, clamping, legacy `coa_sfx_muted` migration, `onChange` pub-sub, reset, and safe in-memory fallback.
  - Reachable from Main Menu (`[I]`), Pause Menu (`[I]`), and Online Lobby (`Impostazioni`), with 5 tabs (`AUDIO`, `VIDEO`, `GIOCO`, `COMANDI`, `ACCESSO`), live audio/video preview, interactive key rebinding (reserving `Escape` and rejecting duplicates), accessibility palettes (`Deuteranopia`, `Protanopia`, `Tritanopia`), high-contrast bullets, reduce motion, integer pixel scale (`Auto/2x/3x/4x`), FPS & ping badge, and full keyboard/mouse/gamepad navigation across all menus.
- **Item Info Before Pickup (`client/js/itemInfo.js`, Tier A & Tier B):**
  - Pixel-art info card within 110 px (`Off / Nearby / Hold key` modes, default `Nearby`; hold key `Alt` or gamepad `Y`) using rarity frames (`ui_frame_*`) and smart non-occluding placement (`pickInfoTarget` / `layoutInfoCard`) avoiding the player and enemy projectile lanes.
  - Persistent inventory detail pane with keyboard/gamepad/mouse item selection.
  - Validated per-player `autoPickup` flag (`Automatic` vs `Press E`) in `shared/sim.js` and online room setup (`MSG.READY`), backwards-compatible with legacy clients; magnet pulls items to the player's feet without auto-pickup in Press E mode.
- **Headless Base-Game Audit, Lint & Ops Tooling:**
  - `scripts/audit.js` (8 automated checks across 8,000 maps, 117 bot runs, 100k rarity rolls, 26 bosses, 67 items, 39 chars, saves, text).
  - `GAME_AUDIT.md`, `HEALTH.md`, `BALANCE_PROPOSALS.md`.
  - Dev-only `eslint.config.mjs` + `scripts/lint.js` wired into `.github/workflows/ci.yml`.
  - Modularized `client/js/render.js` into `client/js/render/{effects,world,hud,menus,overlays}.js` with verified pixel parity.
  - Server `/healthz` endpoint, graceful `SIGTERM`/`SIGINT` shutdown, SQLite `PRAGMA user_version` schema versioning (`server/db.js`), and Docker `HEALTHCHECK`.

### Balanced (Approved)
- **Full 40-floor campaign:** Moved `WIN_FLOOR` from `29` to `39` so all 40 authored floors & bosses (`Caverna` → `Trono`) are part of the standard campaign, with Endless Mode starting at Floor 41.
- **Bullet-hell fairness:** Added `0.5 s` boss opening grace (`introGrace`), `≥ 0.5 s` ranged enemy initial fire cooldown, `0.45 s` room-entry invulnerability on entering uncleared rooms, safe-distance (`≥ 135 px`) telegraphed boss teleports (`bossTelegraph` event + `sfxTelegraph`), and capped `void` boss pull distance.
- **Shop economy:** Adjusted shop scaling (`(1 + floorIdx * 0.36) * 1.35`) for meaningful ~2–3 item choices per floor.
- **Characters & Armor:** Buffed `ninja` (`HP 50 → 68`, `bulletLife 0.30 → 0.44`), implemented `nyx` 22% enemy-blink passive, aligned `lyra` description, activated `ET.shield` (25% DR vs non-piercing shots) and `forge.shieldHp` (3-hit starting shield).

### Fixed
- **Map solvability & locked doors:** `genMap()` guarantees `keyroom` and `bigkeyroom` on the unlocked side of every lock (`0/8,000` unsolvable maps, down from `7.1%`); `shared/sim.js` now enforces `smallKeys` and `hasBigKey` locks and resets `hasBigKey` per floor.
- **Boss bugs:** Fixed `chaos` boss broken movement (`p.y * 1.5 * dt` → `p.y`), added missing fire-rate timers to `eternal`, `chaos`, `necro`, `angel`, and `dragon`, and fixed `kraken` color `#2688` → `#226688`.
- **Characters, items & rooms:** Fixed `summoner` spawning hostile enemies (now fires allied homing spirit bolts), `challenge` rooms never spawning enemies, `gambler` destroying keys, `kael` unimplemented rarity passive, `mimic` 75% blank rolls, `bryn` hardcoded index, `endlessChoice` repeating on every boss ≥ floor 30, `stack: false` item duplication (`0/36`), infinite room loot respawn on re-entry, overlapping `secret` room items, 5 item description mismatches, and `doExplode` kill attribution.
- **Save v2 & UI:** Added versioned `v: 2` save format (`shared/saveFormat.js`) preserving `room.trapdoor`, doors, and exact `hashWorldState` round-trip with v1 migration; clipped/centered minimap around `currentRoom`; localized inventory effects; fixed online Game Over/Endless/Pause UI and clickable Game Over buttons; guarded `R` shortcut in online matches.

## [2.0.0] — 2026-12-03
- Original 48-color pixel-art rework (890 sprites, 419 animations, 7 packed atlases, crisp 5×7 bitmap `pixfont`, integer scaling, `F2` legacy comparison toggle, `F3` hitbox/netcode overlay).
- Authoritative Node.js 22 WebSocket + SQLite online multiplayer (2–4 players, invite codes, client prediction + reconciliation, 100 ms interpolation, 30 s reconnect grace, persistent profiles/achievements).
