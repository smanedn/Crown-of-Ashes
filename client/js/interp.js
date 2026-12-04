import { createInterpolator } from '../shared/netcode.js';

const interpolator = createInterpolator({
  delayMs: 100,
  maxBuffer: 30,
});

export function resetInterpolation() {
  interpolator.reset();
}

export function pushSnapshot(snap, atMs = performance.now()) {
  interpolator.pushSnapshot(snap, atMs);
}

export function sampleInterpolated(nowMs = performance.now()) {
  return interpolator.sample(nowMs);
}

export function getInterpBufferLength() {
  return interpolator.getBufferLength();
}
