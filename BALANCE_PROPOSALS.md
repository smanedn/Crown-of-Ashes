# Crown of Ashes — Balance Proposals (Approved & Applied in `v2.1.0`)

All 5 proposals below were approved by the user and applied in `v2.1.0` (verified by `scripts/audit.js`, `npm test`, `npm run lint`, and 4-player stress bots):

- **Proposal 1A (Applied):** `WIN_FLOOR = 39` — full 40-floor standard campaign (`Caverna` → `Trono`), Endless Mode begins at Floor 41.
- **Proposal 2 (Applied):** `0.5 s` boss opening `introGrace`, `≥ 0.5 s` initial ranged enemy `sCd`, `0.45 s` room-entry invulnerability in uncleared rooms, safe-distance (`≥ 135 px`) telegraphed boss teleports (`sfxTelegraph` + ring VFX), and capped `void` pull (`≤ 95 px`, `≥ 40 px` clearance).
- **Proposal 3 (Applied):** Shop price scaling tightened to `(1 + floorIdx * 0.36) * 1.35` (~2–3 meaningful purchases per floor).
- **Proposal 4 (Applied):** `ninja` buffed (`hp: 50 → 68`, `bulletLife: 0.30 → 0.44`); `nyx` 22% enemy-blink passive implemented; `lyra` description aligned with deterministic delayed echo shot.
- **Proposal 5 (Applied):** `ET.shield` 25% non-piercing damage reduction activated; `forge.shieldHp` 3-hit starting armor shield activated.

---

## Original Audit Evidence & Details

## Proposal 1 — Standard Campaign Length (`WIN_FLOOR = 29` vs `39`)
- **Current state:** `FLOORS` defines **40 unique floors** (Floor 1 `Caverna` through Floor 40 `Trono` with `reaper`), while `WIN_FLOOR = 29` (`shared/constants.js:30`) ends the standard campaign at Floor 30 (`Nucleo`). Floors 31–40 (`Abisso Marino` → `Trono`) are currently labeled `(Endless)` and only reachable after choosing to continue past victory.
- **Options:**
  - **1A (Recommended):** Move `WIN_FLOOR` to `39` so all 40 authored floors & bosses (`kraken`, `forge`, `necro`, `hydra`, `reaper`) are part of the standard campaign, and Endless starts at Floor 41.
  - **1B:** Keep `WIN_FLOOR = 29` (30 standard floors) and clarify in UI/Guide that Floors 31–40 are dedicated Endless biomes.

## Proposal 2 — Bullet-Hell Fairness: Opening Telegraph & Room-Entry Protection
- **Evidence (`scripts/audit.js` Check 6):**
  - Ranged enemies (`shooter`, `bomber`) initialize `sCd = t.si * rng.next()`, allowing frame-1 shots upon room entry while players receive `0 s` room-entry invulnerability.
  - Bosses `oblivion` (`t0 = 0.27 s`), `omega` (`0.32 s`), `kraken` (`0.32 s`), and `forge` (`0.17 s`) open fire below the 0.4 s reaction threshold.
  - `phantom` (`minDist 91 px`), `reaper` (`minDist 79 px`), and `void` (instant 140 px pull toward contact hitbox) have zero telegraph before teleporting/pulling.
- **Proposed change:**
  - Floor ranged enemy initial `sCd` to `Math.max(0.45, t.si * rng.next())` and give players `0.45 s` spawn invulnerability on entering an uncleared room.
  - Enforce a `≥ 0.45 s` initial attack grace on all bosses, plus a `0.5 s` visual/audio telegraph (`sfxTelegraph`) and minimum `130 px` distance from the player for boss teleports (`phantom`, `reaper`, `necro`, `chaos`).

## Proposal 3 — Shop Economy Scaling
- **Evidence (`scripts/audit.js` Check 3):**
  - Estimated floor coin income is `~201c` on Floor 1 (avg shop item `26.4c` → **7.6 items affordable per floor**), peaking at `~9.6 items/floor` on Floor 5 and still `~4.5 items/floor` on Floor 40, while each shop only stocks 3 items. Players can buy out nearly every shop without meaningful resource trade-offs.
- **Proposed change:**
  - Increase shop base price scaling slightly (`1 + floorIdx * 0.35`) or reduce normal enemy kill coin drop from `1–4` to `1–3`, targeting ~1.5–2.5 shop purchases per floor so choosing between items feels meaningful.

## Proposal 4 — Character Roster Outliers & Unimplemented Mechanics
- **Evidence (`scripts/audit.js` Check 5 — 117 deterministic bot runs, avg floor `7.10`):**
  - Bottom performers: `ninja` (`F4.33`, 50 HP + 0.3× bullet range), `voidc` (`F5.00`, 70 HP), `grave` (`F5.67`, starts 1 HP + 1 heart), `nyx` (`F5.67`, 68 HP, desc mentions unimplemented bullet enemy-teleport).
  - Top performers: `torr` (`F9.33`, gets BOTH split-on-hit AND Prism's 3-way split on shoot), `spark` (`F8.67`), `berserk` (`F8.67`).
- **Proposed changes:**
  - **`ninja`:** Increase `bulletLife` from `0.3` to `0.42` (or HP `50 → 65`) so close-range kiting isn't punished excessively on Floor 1.
  - **`nyx` & `lyra`:** Either implement `nyx`'s described enemy-teleport-on-hit and `lyra`'s true 0.3 s orbiting bullets, OR update their flavor text to match current mechanics.
  - **`torr`:** Clarify whether Torr is meant to have BOTH `fx.split` (Prism) and `splitOnHit` (currently double-dipping both).

## Proposal 5 — Unused Enemy / Boss Armor Flags (`ET.shield`, `forge.shieldHp`)
- **Evidence (`scripts/audit.js` Check 1):**
  - `ET.shield.isShield = true` (`shared/data.js:603`) and `BDEFS.forge.shieldHp = 3` (`shared/data.js:573`) are defined but never read in `shared/sim.js`.
- **Proposed change:**
  - Activate `ET.shield` (25% damage reduction from standard non-piercing bullets, bypassed by piercing/explosions) and `forge.shieldHp` (absorbs first 3 hits before cracking), OR remove the dead fields.
