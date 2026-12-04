# Crown of Ashes — Base-Game Audit Report (Pass 1)

Generated from static code inspection, live screenshot inspection (`art/review/baseline/`), and headless `node scripts/audit.js` (8,000 generated maps, 117 deterministic bot playthroughs, 100,000 rarity rolls, 26 boss simulations, 67 item tests, 39 character checks).

> **Policy:** Clear functional bugs will be fixed in **Phase 6**. Balance adjustments are documented separately and will be placed in `BALANCE_PROPOSALS.md` for explicit approval before any balance numbers are changed.

---

## Summary of Findings by Severity

| Severity | Count | Key Themes |
| --- | ---: | --- |
| **Critical** | 6 | Locked doors unenforced + 7.1% unsolvable maps if enforced; 5 bosses fire every 60 Hz tick (60–185 bullets/s); `summoner` spawns hostile enemies on top of the player; `challenge` rooms never spawn enemies; `gambler` can delete keys; `chaos` boss broken movement formula. |
| **High** | 9 | `stack: false` items duplicated (36/36); infinite item respawn on re-entering special rooms; `R` aborts online matches; `kael` passive does nothing; `mimic` fails to copy 28/37 passives; `endlessChoice` repeats on every floor ≥ 30; `render.js` online UI shows wrong player/keys; gamepad unusable in all menus. |
| **Medium** | 10 | Minimap overflows frame on 23.3% of floors; untelegraphed boss teleports & frame-1 enemy/boss shots; 5 item `desc` vs `apply` mismatches; `secret` room overlapping items; `save.js` missing schema version & `trapdoor`; emoji glyphs blank in bitmap font; `ET.shield.isShield` & `forge.shieldHp` unused; `pause`/`gameover` not clickable. |
| **Low** | 5 | `kraken` 4-digit hex color `#2688`; `bryn` hardcoded `charIdx === 1`; duplicate Italian item name `"Chiave"`; raw English `fx` keys in Italian inventory; `WIN_FLOOR = 29` vs 40 floors wording. |

---

## Detailed Findings

### Critical

1. **[Critical] Locked doors (`locked` / `biglock`) are never enforced, and 7.1% of maps are unsolvable if enforced**
   - **Evidence:** `shared/sim.js:341-350` checks `if (!room.doors[d]) continue;` — `'open'`, `'locked'`, and `'biglock'` are all truthy, so players walk straight through every locked door without keys and `nextFloor()` never resets `world.hasBigKey`. Furthermore, `scripts/audit.js` over 8,000 maps (40 floors × 200 seeds) found:
     - `missingKeyRoomWhenLocked = 150 / 8000`
     - `bigKeyBehindLock = 1,286 / 8000`
     - `unsolvableIfLocksEnforced = 572 / 8000 (7.1%)`
   - **Fix plan (Phase 6):** Guarantee in `genMap()` that `keyroom` and `bigkeyroom` are placed on the unlocked side of every lock they open (0/8,000 unsolvable), then enforce `smallKeys` / `biglock` checks in `sim.js` and reset `hasBigKey` on `nextFloor()`.

2. **[Critical] 5 bosses fire on every 60 Hz simulation tick (missing fire-rate timer)**
   - **Evidence:** `scripts/audit.js` 5-second boss simulation:
     - `eternal` (`shared/data.js:448-449`): **185.4 bullets/s**, first shot at `t = 0.02 s` (hits 300-bullet cap immediately).
     - `chaos` (`shared/data.js:417`): **113.4 bullets/s**, first shot at `t = 0.02 s` (mode 0 calls `bAimed` every tick without checking `e.t`).
     - `necro` (`shared/data.js:557`): **65.6 bullets/s**, first shot at `t = 0.02 s` (`bShootAt` outside timer).
     - `angel` (`shared/data.js:408`): **64.0 bullets/s**, first shot at `t = 0.02 s` (`bShootAt` outside timer).
     - `dragon` (`shared/data.js:473`): **60.0 bullets/s** during breath (`bAimed` 5-way every tick for 1.5 s).
   - **Fix plan (Phase 6):** Add explicit cooldown timers to those unthrottled boss fire calls (clear bug fix) and propose broader boss telegraph/fairness tuning in `BALANCE_PROPOSALS.md`.

3. **[Critical] `chaos` boss movement formula bug (`p.y * 1.5 * dt`)**
   - **Evidence:** `shared/data.js:417` calls `bMoveToward(e, p.x, p.y*1.5*dt, dt)`, multiplying target `y` by `1.5 * dt ≈ 0.025`, causing the boss to steer into the top wall (`y ≈ 7`) instead of chasing the player.
   - **Fix plan (Phase 6):** Fix to `bMoveToward(e, p.x, p.y, dt)`.

4. **[Critical] `summoner` passive spawns a hostile enemy on top of the player instead of an ally**
   - **Evidence:** `shared/entities.js:417-431` calls `bSpawn(...)` on every 10th kill, pushing a hostile `normal` enemy into `room.enemies` within ±30 px of the player. It damages the player and prevents room clear until killed. Bot audit confirms `summoner` is 3rd-worst character (`avgFloor 5.33`).
   - **Fix plan (Phase 6):** Implement actual friendly minion behavior (or orbiting/homing allied turret entity) instead of hostile `bSpawn`.

5. **[Critical] `challenge` rooms never spawn enemies**
   - **Evidence:** `shared/map.js:44` includes `'challenge'` in `autoClear`, so `room.cleared` is `true` on generation and `enterRoom()` (`map.js:225`) skips spawning the double enemy wave completely.
   - **Fix plan (Phase 6):** Remove `'challenge'` from `autoClear` and grant the challenge reward on clear.

6. **[Critical] `gambler` passive can permanently destroy floor keys (`_smallkey` / `_bigkey`)**
   - **Evidence:** `shared/entities.js:229-237` applies the 50/50 coinflip to *every* item passed to `addItem()`, including `_smallkey` and `_bigkey`. On a tails roll it returns early after the floor item is spliced out of `room.items`, permanently losing the key.
   - **Fix plan (Phase 6):** Exempt `_smallkey` and `_bigkey` from `gambler` (and `doubleHeal`).

---

### High

7. **[High] All 36 `stack: false` items can be duplicated via `addItem()`**
   - **Evidence:** `shared/entities.js:238-245` searches `p.inv.find(e => e.id === def.id && def.stack)`. When `def.stack === false`, `ex` is always `undefined`, so picking up a duplicate pushes a second inventory entry and re-applies `def.apply()`. Confirmed 36/36 by `scripts/audit.js`.
   - **Fix plan (Phase 6):** Prevent duplicate application/entry for non-stackable items (or convert duplicates cleanly / exclude owned `stack: false` items from drops).

8. **[High] Infinite item/key/coin respawn in `curse`, `keyroom`, `bigkeyroom`, and `secret` rooms**
   - **Evidence:** `shared/map.js:253, 262, 285, 308` only check `!room.items.length` (unlike `treasure` which uses `room.treasureOpened`). Leaving and re-entering any of those rooms after collecting items respawns them infinitely.
   - **Fix plan (Phase 6):** Track `room.lootSpawned` (like `treasureOpened`) on first entry.

9. **[High] Pressing `R` in an online match silently aborts it into a solo run**
   - **Evidence:** `client/js/input.js:364` lacks the `!client.onlineMatch` guard present in `pause` (`input.js:348`) and `gameover` (`input.js:341`), and does not call `leaveRoom()`.
   - **Fix plan (Phase 6):** Guard with `!client.onlineMatch` (and disable instant accidental restart without pause or confirm if desired).

10. **[High] `kael` passive (`Fortuna: Drop rarity +1 tier`) is completely unimplemented**
    - **Evidence:** `scripts/audit.js` confirmed `'kael'` is never referenced outside `shared/data.js`. `killEnemy()` uses `rollRarity(e.elite ? 0.35 : 0, rngLoot)` with zero bonus for Kael.
    - **Fix plan (Phase 6):** Wire Kael's passive in `killEnemy()` / rarity roll.

11. **[High] `mimic` passive fails to copy 28 of 37 eligible characters (~75% chance of blank passive)**
    - **Evidence:** `shared/entities.js:92-105` picks from all 37 non-`Nessuno` characters, then only implements `if` branches for 9 IDs (`zara`, `rex`, `mech`, `vael`, `torr`, `pyro`, `frost`, `luna`, `sol`).
    - **Fix plan (Phase 6):** Either restrict Mimic's pool to supported passives or implement full passive copying across the roster.

12. **[High] `endlessChoice` victory modal re-triggers after every single boss in Endless Mode**
    - **Evidence:** `shared/entities.js:464` checks `if (world.floorIdx >= WIN_FLOOR)` instead of `=== WIN_FLOOR`, so floors 31, 32, 33… repeatedly pop up `"HAI VINTO! Tutti i 30 piani sconfitti!"`.
    - **Fix plan (Phase 6):** Change to `world.floorIdx === WIN_FLOOR`.

13. **[High] Online Game Over, Endless Choice, and Pause screens show wrong player/controls**
    - **Evidence:** `client/js/render.js:1728, 1765` hardcode `world.players[0]` and `CHARS[world.charIdx]` instead of the local online player; `drawPause` (`render.js:1749`) shows `[F5] salva`, `[F9] carica`, `[R] ricomincia` in online mode; `drawGameOver` (`render.js:1774`) shows `[Invio] Riprova` in online mode where `Enter` is disabled.
    - **Fix plan (Phase 4/6):** Use local player lookup and hide solo-only key hints in online matches.

14. **[High] Gamepad cannot navigate any menu (`menu`, `charsel`, `guide`, `pause`, `gameover`, `endlesschoice`)**
    - **Evidence:** `client/js/input.js:13` (`readGamepadInput`) is only called inside `collectInputs()`, which only runs while `ui.scene === 'game'`. Even unpausing with a gamepad is impossible.
    - **Fix plan (Phase 4):** Poll gamepad menu navigation in `mainLoop` across all scenes including the new Settings screen.

15. **[High] `nyx` and `lyra` character descriptions do not match implementation**
    - **Evidence:** `nyx` (`shared/data.js:59`) states `"bullet teleportano un nemico casuale"` (unimplemented); `lyra` (`shared/data.js:77`) states `"Bullet orbitano 0.3s prima di partire"` (actually fires 1 delayed bullet at `0.12 s` offset `+0.3 rad`, no orbit). `torr` (`shared/data.js:49`) says splits into 3 on hit (`sim.js:488` spawns 2 on hit, while `entities.js:62` also grants Prism's `fx.split` on shoot).
    - **Fix plan (Phase 6):** Align descriptions or implement intended mechanics (documented in `BALANCE_PROPOSALS.md` where power changes).

---

### Medium

16. **[Medium] Minimap rooms draw outside the minimap frame on 23.3% of floors**
    - **Evidence:** `scripts/audit.js`: `1,864 / 8,000 (23.3%)` maps generate rooms with `|gx| > 4` or `|gy| > 4`. `render.js:1610` uses fixed `(gx + 4) * S` with `hw = 9`, drawing outside the box.
    - **Fix plan (Phase 6):** Center/clip the minimap around `currentRoom` or dynamically bound it inside the frame.

17. **[Medium] Frame-1 attacks & untelegraphed teleports (bullet-hell fairness)**
    - **Evidence:** `scripts/audit.js` Check 6:
      - 9 bosses fire before `t = 0.4 s` (`angel`, `chaos`, `eternal`, `necro`, `forge`, `oblivion`, `omega`, `kraken`).
      - `phantom` (`minDist 91 px`), `reaper` (`minDist 79 px`), `necro`, and `chaos` teleport with zero telegraph and fire a bullet ring on the exact teleport frame; `void` (`data.js:397`) instantly pulls the player 140 px toward its contact hitbox.
      - `mkEnemy()` (`entities.js:208`) initializes `sCd = t.si * rng.next()`, allowing shooters/bombers to fire on frame 1 while players get `0 s` room-entry invulnerability.
    - **Fix plan:** Document combat timing changes in `BALANCE_PROPOSALS.md` for approval before altering enemy/boss cadence.

18. **[Medium] 5 item `desc` vs `apply` mismatches**
    - **Evidence:** `scripts/audit.js` Check 2:
      - `lens`: desc `+10% vel bullet` vs apply `+0.12` (+12%).
      - `magnet`: desc `Monete attratte auto.` vs actual behavior (pulls floor **items**; coins are never floor drops).
      - `soul`: desc `+tutto +15.` vs apply `+15 dmg, +20 spd, +25 maxHp, -0.03 fr`.
      - `curse`: desc `+50 DMG, HP -1/s.` vs `sim.js:238` `-1.2 HP/s`.
      - `wrath`: desc `+25 DMG, fuoco++.` omits hidden `+35% damage taken` (`sim.js:579, 637`).
    - **Fix plan (Phase 6):** Update descriptions to accurately state real effects (no silent balance changes).

19. **[Medium] `secret` room spawns both items at identical coordinates `(W/2, H/2)`**
    - **Evidence:** `shared/map.js:311-314` pushes both items at `{ x: W / 2, y: H / 2 }`, completely overlapping each other.
    - **Fix plan (Phase 6):** Offset to `W/2 - 48` and `W/2 + 48`.

20. **[Medium] `save.js` lacks schema version (`v`) and omits `room.trapdoor`**
    - **Evidence:** `scripts/audit.js` Check 7 (`versionField=false`, `savesTrapdoor=false`). Saving in a cleared boss room and reloading loses the trapdoor (soft-locking the floor!).
    - **Fix plan (Phase 6):** Add `v: 2` schema with migration from unversioned v1 saves and persist `trapdoor` + `lootSpawned` + `treasureOpened`.

21. **[Medium] 20 emoji glyphs in canvas strings render blank in `pixfont`**
    - **Evidence:** `scripts/audit.js` Check 8 + `art/review/baseline/menu_1120x900.png` (visible blank gap before `ONLINE` button). Also affects mute toast (`🔇`/`🔊`), warning banners (`⚠`), coins (`💰`), keys (`🗝`/`🔑`), etc.
    - **Fix plan (Phase 4/6):** Replace emoji in canvas strings with pixel sprites or crisp ASCII/pixfont symbols.

22. **[Medium] `ET.shield.isShield` and `BDEFS.forge.shieldHp` are dead fields**
    - **Evidence:** `scripts/audit.js` Check 1 (`ET.shield.isShield` never read) and `shared/data.js:573` (`e.shieldHp = 3` never read).
    - **Fix plan:** Document in `BALANCE_PROPOSALS.md` whether to activate or remove.

23. **[Medium] Pause and Game Over screens have no mouse click handlers**
    - **Evidence:** `client/js/input.js:194-249` (`handleClick`) handles `menu`, `charsel`, `guide`, `endlesschoice`, and `shop`, but ignores `pause` and `gameover`.
    - **Fix plan (Phase 4/6):** Make Pause and Game Over options clickable + keyboard/gamepad selectable.

24. **[Medium] `doExplode` kills attributed to `players[0]` and skip `damageDealt`**
    - **Evidence:** `shared/entities.js:370` subtracts HP without adding to `src.damageDealt` or calling `killEnemy(..., src)`, so `sim.js:516` attributes explosion/DoT kills to `world.players[0]` in co-op/online.
    - **Fix plan (Phase 6):** Track `lastAttackerId` on enemies and record `damageDealt` in `doExplode`.

25. **[Medium] Co-op / Online parity gaps**
    - **Evidence:** Local `duo` co-op only lets `p1` (`isPrimary`) use doors, trapdoors, and shops (`sim.js:339, 358, 365`). Online `killEnemy` gives kill coins only to `primary` (`entities.js:398`), while room-clear bonus goes to all alive players (`entities.js:450`). Online disconnect grace works cleanly, and dead online players revive at 50% HP on next floor (`sim.js:200`), which local `duo` does not do.

---

### Low

26. **[Low] `kraken` boss color `#2688` is a 4-digit `#RGBA` hex (semi-transparent)** — `shared/data.js:563`. Fix to `#226688`.
27. **[Low] `bryn` passive checks hardcoded `p.charIdx === 1`** — `shared/entities.js:221`. Use `CHARS[p.charIdx]?.id === 'bryn'`.
28. **[Low] Duplicate Italian item name `"Chiave"`** — regular common item `id: 'key'` (`+8 monete`) shares its display name with `_smallkey` (`Apre una porta chiusa a chiave`).
29. **[Low] Inventory `EFFETTI` panel prints raw English internal keys** — `client/js/render.js:1659` (`• poison`, `• wrath`, `• double`) and omits newer effects (`regen`, `reflect`, `bossDmg`, `crit`, `chronoDash`, `plagueDash`, `voidAbsorb`).
30. **[Low] `WIN_FLOOR = 29` (30 floors) vs 40 defined floors in `FLOORS`** — Floors 31–40 (`Abisso Marino` → `Trono`) are currently only accessible inside Endless Mode while the main menu footer says `30 PIANI STANDARD`. Put in `BALANCE_PROPOSALS.md` whether standard victory should move to floor 40 or stay at 30.

---

## Automated Audit Metrics Snapshot

- **Content:** 39 chars, 67 items, 40 floors, 26 bosses, 7 enemy types, 8 achievements, 890 atlas frames (0 missing sprites).
- **Economy (`rollRarity` 100k rolls):**
  - Normal (`bias = 0`): Common `62.26%`, Rare `27.80%`, Legendary `5.96%`, Cursed `3.97%`.
  - Elite (`bias = 0.35`): Common `56.99%`, Rare `29.68%`, Legendary `6.59%`, Cursed `6.75%`.
  - Price vs rarity is strictly monotonic: Common `8–16` (avg `11.7`), Rare `22–40` (avg `28.5`), Legendary `42–70` (avg `54.2`), Cursed `0`.
  - Estimated floor coin income scales from `~201c` (F1, ~7.6 shop items affordable) to `~1,270c` (F40, ~4.5 shop items affordable) — shops are very affordable across the full run (note for `BALANCE_PROPOSALS.md`).
- **Bot Playthroughs (39 chars × 3 seeds = 117 deterministic runs, 10,000 ticks cap):**
  - Determinism verified (`true`).
  - Overall avg floor reached: `7.10` (`died = 8`, `timedOut = 109`, `wins = 0` within 166 s cap).
  - Top 5 performers: `torr (F9.33)`, `spark (F8.67)`, `berserk (F8.67)`, `vael (F8.33)`, `vex (F8.00)`.
  - Bottom 5 performers: `ninja (F4.33)`, `voidc (F5.00)`, `summoner (F5.33)`, `grave (F5.67)`, `nyx (F5.67)`.
  - Earliest deaths clustered on Floor 1 (`boss:slime: 3`, `enemy:normal: 2`, `enemy:tank: 2`, `enemy:bomber: 1`).

---

## Resolution Status (`v2.1.0`)

All **6 Critical**, **9 High**, **10 Medium**, and **5 Low** findings above were resolved across Phase 6 and the user-approved `BALANCE_PROPOSALS.md` updates, verified by a clean `0`-finding pass of `node scripts/audit.js`:

- **0 missing sprites**, **0 bad boss colors**, **0 unused passives**, **0 unused enemy/boss armor flags**
- **0/36 `stack: false` duplication bugs**, **0 item description mismatches**
- **`0/8,000` unsolvable maps**, **0 missing shops/treasures/keyrooms**
- **`0` boss bullet-fairness findings** across all 26 bosses (every boss opens `≥ 0.68 s`, safe telegraphed teleports `≥ 135 px`)
- **Save v2** (`shared/saveFormat.js`) preserves RNG, keys, doors, `lootSpawned`, and `trapdoor` with exact `hashWorldState` round-trip and v1 migration
- **43/43 tests passing**, **0 lint errors**, **890/890 art sprites passing**, **multiplayer bot stress test passing**
