/**
 * Hybrid Web Audio API Engine for "Desbloquea la Pista" (TV only).
 *
 * Priority 1 (Real Stems): loads drums.mp3, bass.mp3, other.mp3, vocals.mp3 in parallel,
 * starts all 4 buffers at the exact same sample-accurate AudioContext time, and unmutes channels per stage.
 *
 * Priority 2 (Smart Live Filter): loads a single full mix and runs 1 continuous buffer through
 * 5 parallel BiquadFilterNode + Mid-Side vocal cancellation buses without ever interrupting currentTime.
 */
(function (root) {
  'use strict';

  let ctx = null;
  let masterGain = null;
  let analyser = null;
  let freqData = null;
  let muted = false;

  let activeToken = null;
  let activeMode = null; // 'stems' | 'filter'
  let activeStage = 1;
  let activeSources = [];
  let stemGains = null; // { drums, bass, other, vocals }
  let busGains = null;  // [g1, g2, g3, g4, g5]

  function ensureContext() {
    if (!ctx) {
      const Ctor = root.AudioContext || root.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 1;

      analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      freqData = new Uint8Array(analyser.frequencyBinCount);

      masterGain.connect(analyser);
      analyser.connect(ctx.destination);
    }
    return ctx;
  }

  function unlock() {
    const c = ensureContext();
    if (!c) return Promise.resolve(false);
    if (c.state === 'suspended') {
      return c.resume().then(() => c.state === 'running').catch(() => false);
    }
    return Promise.resolve(c.state === 'running');
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.04);
    }
  }

  function isMuted() {
    return muted;
  }

  function stop() {
    activeToken = null;
    activeMode = null;
    for (const src of activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch (_e) {}
    }
    activeSources = [];
    stemGains = null;
    busGains = null;
  }

  function getLevel() {
    if (!analyser || !freqData || activeSources.length === 0 || muted) return 0;
    try {
      analyser.getByteFrequencyData(freqData);
      let sum = 0;
      const len = Math.min(24, freqData.length);
      for (let i = 0; i < len; i++) sum += freqData[i];
      return Math.min(1, sum / (len * 185));
    } catch (_e) {
      return 0;
    }
  }

  function applyStage(stage) {
    activeStage = Math.max(1, Math.min(5, Number(stage) || 1));
    if (!ctx) return;
    const now = ctx.currentTime;
    const rampTime = 0.08;

    if (activeMode === 'stems' && stemGains) {
      const levels = {
        drums: 1.0,
        bass: activeStage >= 2 ? 1.0 : 0.0,
        other: activeStage >= 3 ? 1.0 : 0.0,
        vocals: activeStage >= 5 ? 1.0 : activeStage === 4 ? 0.7 : 0.0
      };
      for (const key of ['drums', 'bass', 'other', 'vocals']) {
        if (stemGains[key]) {
          stemGains[key].gain.setTargetAtTime(levels[key], now, rampTime);
        }
      }
      return;
    }

    if (activeMode === 'filter' && busGains) {
      const targetIdx = activeStage - 1;
      for (let i = 0; i < busGains.length; i++) {
        busGains[i].gain.setTargetAtTime(i === targetIdx ? 1.0 : 0.0, now, rampTime);
      }
    }
  }

  async function fetchDecodedBuffer(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arr = await res.arrayBuffer();
    const c = ensureContext();
    return c.decodeAudioData(arr);
  }

  function buildStemsGraph(buffers, stage) {
    const c = ensureContext();
    const startAt = c.currentTime + 0.06;
    const gains = {};
    const sources = [];

    for (const key of ['drums', 'bass', 'other', 'vocals']) {
      const src = c.createBufferSource();
      src.buffer = buffers[key];
      src.loop = true;

      const g = c.createGain();
      g.gain.setValueAtTime(0, c.currentTime);
      src.connect(g);
      g.connect(masterGain);

      src.start(startAt);
      gains[key] = g;
      sources.push(src);
    }

    activeMode = 'stems';
    stemGains = gains;
    activeSources = sources;
    applyStage(stage);
  }

  function buildFilterGraph(buffer, stage) {
    const c = ensureContext();
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    // Bus 1: Lowpass 130 Hz (kick / sub rhythm pulse)
    const lp1 = c.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.value = 130;
    lp1.Q.value = 0.9;
    const g1 = c.createGain();
    g1.gain.value = 0;
    src.connect(lp1);
    lp1.connect(g1);
    g1.connect(masterGain);

    // Bus 2: Lowpass 290 Hz (drums + bassline)
    const lp2 = c.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 290;
    lp2.Q.value = 0.8;
    const g2 = c.createGain();
    g2.gain.value = 0;
    src.connect(lp2);
    lp2.connect(g2);
    g2.connect(masterGain);

    // Bus 3: Mid-Side vocal cancellation (L - R) up to 1400 Hz + sub-bass foundation
    const g3 = c.createGain();
    g3.gain.value = 0;
    if (buffer.numberOfChannels >= 2) {
      const splitter = c.createChannelSplitter(2);
      const invR = c.createGain();
      invR.gain.value = -1;
      const sideSum = c.createGain();
      sideSum.gain.value = 0.9;

      const sideLp = c.createBiquadFilter();
      sideLp.type = 'lowpass';
      sideLp.frequency.value = 1400;
      sideLp.Q.value = 0.7;

      const subLp = c.createBiquadFilter();
      subLp.type = 'lowpass';
      subLp.frequency.value = 240;
      const subGain = c.createGain();
      subGain.gain.value = 0.65;

      src.connect(splitter);
      splitter.connect(sideSum, 0);
      splitter.connect(invR, 1);
      invR.connect(sideSum);
      sideSum.connect(sideLp);
      sideLp.connect(g3);

      src.connect(subLp);
      subLp.connect(subGain);
      subGain.connect(g3);
    } else {
      const monoLp = c.createBiquadFilter();
      monoLp.type = 'lowpass';
      monoLp.frequency.value = 1400;
      src.connect(monoLp);
      monoLp.connect(g3);
    }
    g3.connect(masterGain);

    // Bus 4: Bandpass 200 - 4500 Hz (vocals + instruments)
    const hp4 = c.createBiquadFilter();
    hp4.type = 'highpass';
    hp4.frequency.value = 200;
    const lp4 = c.createBiquadFilter();
    lp4.type = 'lowpass';
    lp4.frequency.value = 4500;
    const g4 = c.createGain();
    g4.gain.value = 0;
    src.connect(hp4);
    hp4.connect(lp4);
    lp4.connect(g4);
    g4.connect(masterGain);

    // Bus 5: Bypass Master (100% full spectrum)
    const g5 = c.createGain();
    g5.gain.value = 0;
    src.connect(g5);
    g5.connect(masterGain);

    src.start(c.currentTime + 0.05);

    activeMode = 'filter';
    busGains = [g1, g2, g3, g4, g5];
    activeSources = [src];
    applyStage(stage);
  }

  async function loadAndPlay(audioSpec, stage, callbacks) {
    const cb = callbacks || {};
    if (!audioSpec || !audioSpec.trackToken) return;

    if (activeToken === audioSpec.trackToken && activeSources.length > 0) {
      applyStage(stage);
      return;
    }

    stop();
    const myToken = audioSpec.trackToken;
    activeToken = myToken;

    const c = ensureContext();
    if (!c) {
      if (cb.onError) cb.onError('Navegador sin soporte Web Audio API');
      return;
    }

    if (c.state === 'suspended') {
      c.resume().catch(() => {});
      if (c.state === 'suspended' && cb.onNeedUnlock) {
        cb.onNeedUnlock();
      }
    }

    if (cb.onLoading) cb.onLoading();

    try {
      if (audioSpec.mode === 'stems' && audioSpec.urls) {
        const [drums, bass, other, vocals] = await Promise.all([
          fetchDecodedBuffer(audioSpec.urls.drums),
          fetchDecodedBuffer(audioSpec.urls.bass),
          fetchDecodedBuffer(audioSpec.urls.other),
          fetchDecodedBuffer(audioSpec.urls.vocals)
        ]);
        if (activeToken !== myToken) return;
        buildStemsGraph({ drums, bass, other, vocals }, stage);
      } else if (audioSpec.url) {
        const buf = await fetchDecodedBuffer(audioSpec.url);
        if (activeToken !== myToken) return;
        buildFilterGraph(buf, stage);
      } else {
        throw new Error('Sin fuente de audio');
      }

      if (c.state === 'suspended' && cb.onNeedUnlock) {
        cb.onNeedUnlock();
      }
      if (cb.onReady) cb.onReady(audioSpec.mode);
    } catch (err) {
      if (activeToken !== myToken) return;
      if (cb.onError) cb.onError(err.message || 'Error al decodificar audio');
    }
  }

  root.BandleAudio = {
    unlock,
    setMuted,
    isMuted,
    stop,
    getLevel,
    applyStage,
    loadAndPlay
  };
})(typeof window !== 'undefined' ? window : globalThis);
