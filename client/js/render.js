/**
 * Crown of Ashes — Modular Canvas 2D Renderer Coordinator
 *
 * Delegates rendering across focused modules in client/js/render/:
 *   effects.js  — biome tables, tilemap cache, sprite/anim mappers, scanlines/motes
 *   world.js    — arena, entities, projectiles, particles, trapdoor, vignette
 *   hud.js      — HUD, minimap, boss intro, item info cards, toasts, FPS badge
 *   menus.js    — title menu, charsel, guide, inventory, pause, endless, game over
 *   overlays.js — F3 netcode/hitbox debug & ?audio-debug overlays
 *
 * Legacy F2 geometric fallback branches (ui.useLegacyShapes) are retained
 * strictly as the F2 debug comparison toggle (see HEALTH.md).
 */

import { W, H } from '../shared/constants.js';
import { ctx, view, ui, client } from './state.js';
import { assetsState } from './assets.js';
import { setCanvasPixelFont } from './pixfont.js';
import { getSetting } from './settings.js';
import { drawSettings } from './settingsUi.js';
import { drawGame } from './render/world.js';
import { drawHUD, drawBossIntro, drawMsg, drawAchievementToast, drawFpsPingBadge, drawItemInfoCard } from './render/hud.js';
import { drawAssetLoader, drawMenu, drawCharSel, drawGuide, drawInventory, drawEndlessChoice, drawPause, drawGameOver } from './render/menus.js';
import { drawDebugOverlay, drawAudioDebugOverlay } from './render/overlays.js';

export function renderFrame() {
  ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  ctx.imageSmoothingEnabled = false;
  setCanvasPixelFont(ctx, !ui.useLegacyShapes);
  ctx.clearRect(0, 0, W, H);
  if (assetsState.status === 'loading' || assetsState.status === 'error') {
    drawAssetLoader();
    return;
  }
  if (ui.scene === 'menu' || ui.scene === 'online') drawMenu();
  else if (ui.scene === 'settings') drawSettings();
  else if (ui.scene === 'charsel') drawCharSel();
  else if (ui.scene === 'guide') drawGuide();
  else if (ui.scene === 'game' && client.world) {
    if (ui.showInv) {
      drawInventory();
    } else {
      drawGame();
      drawHUD();
      drawItemInfoCard();
      if (client.bossIntro && client.bossIntro.t > 0) drawBossIntro();
      if (client.world.msg && client.world.msg.t > 0 && !(client.bossIntro && client.bossIntro.t > 0 && !ui.useLegacyShapes)) drawMsg();
      if (client.achToast && client.achToast.t > 0) drawAchievementToast();
      if (ui.showDebug) drawDebugOverlay();
    }
  } else if (ui.scene === 'pause' && client.world) {
    drawGame();
    drawHUD();
    drawPause();
    if (ui.showDebug) drawDebugOverlay();
  } else if (ui.scene === 'endlesschoice' && client.world) {
    drawEndlessChoice();
  } else if (ui.scene === 'gameover' && client.world) {
    drawGameOver();
  }
  if (ui.showAudioDebug) drawAudioDebugOverlay();
  if (getSetting('showFpsPing') && !ui.showDebug) drawFpsPingBadge();
}
