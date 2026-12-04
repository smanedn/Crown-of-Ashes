// ══ PIXEL-ART ANIMATION SYSTEM ══
// Tick/time-driven state machine supporting loops, one-shot animations, frame events,
// and a global slow-motion multiplier with zero per-frame allocations.

import { getAnim, hasAnim } from './assets.js';

export class Animator {
  static globalSlowMo = 1.0;

  constructor(initialState = null, { animLookup = null, speed = 1.0, onEvent = null } = {}) {
    this._lookup = animLookup || ((name) => (hasAnim(name) ? getAnim(name) : null));
    this.speed = speed;
    this.onEvent = onEvent;

    this.state = null;
    this._anim = null;
    this.frameIndex = 0;
    this._elapsed = 0;
    this.finished = false;
    this._nextState = null;
    this._onComplete = null;
    this._lastFiredFrame = -1;

    if (initialState) {
      this.setState(initialState, { force: true });
    }
  }

  setState(name, { reset = false, force = false, nextState = null, onComplete = null } = {}) {
    if (!force && !reset && this.state === name && !this.finished) {
      return this;
    }
    const anim = this._lookup(name);
    if (!anim || !anim.frames || !anim.frames.length) {
      return this;
    }
    this.state = name;
    this._anim = anim;
    this.frameIndex = 0;
    this._elapsed = 0;
    this.finished = false;
    this._nextState = nextState;
    this._onComplete = onComplete;
    this._lastFiredFrame = -1;
    this._emitFrameEvents(0);
    return this;
  }

  playOnce(name, nextState = null, onComplete = null) {
    return this.setState(name, { reset: true, force: true, nextState, onComplete });
  }

  _emitFrameEvents(frameIdx) {
    if (!this._anim || !this.onEvent || frameIdx === this._lastFiredFrame) return;
    this._lastFiredFrame = frameIdx;
    const events = this._anim.events;
    if (!events || !events.length) return;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.frame === frameIdx) {
        this.onEvent(ev.name, this.state, frameIdx);
      }
    }
  }

  update(dt) {
    if (!this._anim || this.finished) return;
    const count = this._anim.frames.length;
    if (count <= 1 && this._anim.loop) return;

    const fps = this._anim.fps > 0 ? this._anim.fps : 6;
    const stepDt = dt * this.speed * Animator.globalSlowMo;
    if (stepDt <= 0) return;

    const frameDur = 1 / fps;
    this._elapsed += stepDt;

    while (this._elapsed >= frameDur) {
      this._elapsed -= frameDur;
      const nextIdx = this.frameIndex + 1;
      if (nextIdx < count) {
        this.frameIndex = nextIdx;
        this._emitFrameEvents(this.frameIndex);
      } else if (this._anim.loop) {
        this.frameIndex = 0;
        this._lastFiredFrame = -1;
        this._emitFrameEvents(0);
      } else {
        this.frameIndex = count - 1;
        this.finished = true;
        this._elapsed = 0;
        const cb = this._onComplete;
        const next = this._nextState;
        this._onComplete = null;
        this._nextState = null;
        if (cb) cb(this.state);
        if (next) this.setState(next, { force: true });
        return;
      }
    }
  }

  getFrameKey() {
    if (!this._anim || !this._anim.frames.length) return null;
    return this._anim.frames[this.frameIndex] || this._anim.frames[0];
  }

  getPivot() {
    return this._anim?.pivot || null;
  }

  getState() {
    return {
      state: this.state,
      frameIndex: this.frameIndex,
      frameKey: this.getFrameKey(),
      finished: this.finished,
    };
  }
}
