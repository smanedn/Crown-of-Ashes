import { createPredictor } from '../shared/netcode.js';

const predictor = createPredictor({
  snapThreshold: 40,
  smoothFactor: 0.2,
  maxPending: 120,
});

export function resetPrediction() {
  predictor.reset();
}

export function applyLocalInput(me, input, dt) {
  predictor.applyLocalInput(me, input, dt);
}

export function reconcileLocalPlayer(me, serverPlayer, ackSeq, dt, opts) {
  return predictor.reconcile(me, serverPlayer, ackSeq, dt, opts);
}

export function decayVisualOffset() {
  predictor.decayVisualOffset();
}

export function getLocalRenderPosition(me) {
  return predictor.getRenderPosition(me);
}

export function getPredictionStats() {
  return predictor.getStats();
}
