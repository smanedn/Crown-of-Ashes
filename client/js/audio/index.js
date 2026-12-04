/**
 * Crown of Ashes — Public Audio API Facade
 *
 * Re-exports engine controls, music scheduler hooks, and all SFX functions.
 * Backwards-compatible with client/js/audio.js.
 */

import {
  unlockAudio as engineUnlock,
  isMuted,
  setMuted,
  toggleMute,
  setMasterVolume,
  setMusicVolume,
  setSfxVolume,
  setAudioVolumes,
  setPausedAudio,
  setMuffleOnPause,
  setMuteOnBlur,
  duckMusic,
  volumeToGain,
  createOfflineAudioGraph,
  getEngineDebugStats,
} from './engine.js';

import {
  startMusic,
  stopMusic,
  setMusicTheme,
  setMusicIntensity,
  setMusicContext,
  playStinger,
  renderThemePreviewOffline,
  getMusicDebugStats,
} from './music.js';

export * from './sfx.js';

export function unlockAudio() {
  const ctx = engineUnlock();
  if (ctx) startMusic();
  return ctx;
}

export {
  isMuted,
  setMuted,
  toggleMute,
  setMasterVolume,
  setMusicVolume,
  setSfxVolume,
  setAudioVolumes,
  setPausedAudio,
  setMuffleOnPause,
  setMuteOnBlur,
  duckMusic,
  volumeToGain,
  createOfflineAudioGraph,
  startMusic,
  stopMusic,
  setMusicTheme,
  setMusicIntensity,
  setMusicContext,
  playStinger,
  renderThemePreviewOffline,
};

export function getAudioDebugState() {
  return {
    ...getEngineDebugStats(),
    music: getMusicDebugStats(),
  };
}
