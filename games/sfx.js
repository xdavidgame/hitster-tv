/**
 * Independent Web Audio API SFX Engine strictly for "Completa la Frase" (TV screen).
 * Completely isolated from Hitster Musical's audio playback.
 */
(function (root) {
  'use strict';

  let ctx = null;
  let muted = false;
  let tickFlip = false;

  function ensureContext() {
    if (muted) return null;
    try {
      if (!ctx) {
        const Ctor = root.AudioContext || root.webkitAudioContext;
        if (!Ctor) return null;
        ctx = new Ctor();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch (_err) {
      return null;
    }
  }

  function playTone(freq, startOffset, duration, type, peakGain, slideToFreq) {
    const c = ensureContext();
    if (!c) return;
    try {
      const now = c.currentTime + (startOffset || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      if (slideToFreq) {
        osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peakGain || 0.08, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(c.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (_err) {}
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
  }

  function isMuted() {
    return muted;
  }

  function tick(urgent) {
    if (muted) return;
    tickFlip = !tickFlip;
    const base = urgent ? (tickFlip ? 980 : 820) : (tickFlip ? 660 : 540);
    playTone(base, 0, urgent ? 0.07 : 0.05, 'sine', urgent ? 0.075 : 0.045);
  }

  function playerDone() {
    if (muted) return;
    playTone(587.33, 0, 0.09, 'triangle', 0.065);
    playTone(880.0, 0.06, 0.14, 'triangle', 0.07);
  }

  function duelStart() {
    if (muted) return;
    playTone(440.0, 0, 0.1, 'triangle', 0.07);
    playTone(554.37, 0.08, 0.1, 'triangle', 0.07);
    playTone(659.25, 0.16, 0.2, 'triangle', 0.085);
  }

  function voteReveal() {
    if (muted) return;
    playTone(392.0, 0, 0.1, 'sine', 0.07);
    playTone(523.25, 0.08, 0.12, 'sine', 0.075);
    playTone(783.99, 0.17, 0.25, 'triangle', 0.09);
  }

  function quiplashBonus() {
    if (muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(n, idx * 0.065, 0.22, 'triangle', 0.09);
    });
  }

  function victoryFanfare() {
    if (muted) return;
    const seq = [
      { f: 523.25, t: 0.0, d: 0.12 },
      { f: 659.25, t: 0.11, d: 0.12 },
      { f: 783.99, t: 0.22, d: 0.14 },
      { f: 1046.5, t: 0.36, d: 0.38 },
      { f: 783.99, t: 0.56, d: 0.12 },
      { f: 1046.5, t: 0.7, d: 0.55 }
    ];
    seq.forEach((n) => {
      playTone(n.f, n.t, n.d, 'triangle', 0.095);
    });
  }

  root.PartySFX = {
    unlock,
    setMuted,
    isMuted,
    tick,
    playerDone,
    duelStart,
    voteReveal,
    quiplashBonus,
    victoryFanfare
  };
})(typeof window !== 'undefined' ? window : globalThis);
