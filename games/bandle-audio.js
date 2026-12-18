/**
 * Hybrid Web Audio API Engine for "Desbloquea la Pista" (TV only) — 7 Progressive Stages.
 *
 * Priority 1 (Real Stems): loads drums.mp3, bass.mp3, other.mp3, vocals.mp3 (+ optional keys/rhythm/guitar)
 * in parallel, starts all buffers sample-accurately, and progressively unlocks/filters 7 layers:
 *   1: drums lowpass 350 Hz (Bombo y Pulso)
 *   2: drums 100% unfiltered (Batería Completa)
 *   3: + bass 100%
 *   4: + keys/rhythm OR other @ 50% lowpass 900 Hz (Acompañamiento / Armonía)
 *   5: + other & guitar 100% unfiltered (Riff / Sinte Líder)
 *   6: + vocals @ 70%
 *   7: Full Master 100%
 *
 * Priority 2 (Smart Live Filter): runs 1 continuous buffer through 7 parallel
 * BiquadFilterNode + Mid-Side vocal cancellation buses without interrupting currentTime.
 */
(function (root) {
  'use strict';

  const TOTAL_STAGES = 7;

  let ctx = null;
  let masterGain = null;
  let analyser = null;
  let freqData = null;
  let muted = false;

  let activeToken = null;
  let activeMode = null; // 'stems' | 'filter'
  let activeStage = 1;
  let activeSources = [];
  let stemNodes = null; // { drumsKick, drumsFull, bass, harmony, otherWarm, otherFull, guitar, vocals, hasDedicatedHarmony }
  let busGains = null;  // [g1, g2, g3, g4, g5, g6, g7]

  let loadGen = 0;
  let isLoading = false;
  let desiredStage = 1;
  let activeAbortController = null;
  let activeSongGain = null;
  let activeCallbacks = null;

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

  function clearCurrentPlaybackNodes() {
    if (activeSongGain) {
      try {
        if (ctx) {
          const now = ctx.currentTime;
          activeSongGain.gain.cancelScheduledValues(now);
          activeSongGain.gain.setValueAtTime(0, now);
        }
        activeSongGain.disconnect();
      } catch (_e) {}
    }
    activeSongGain = null;

    for (const src of activeSources) {
      try {
        src.stop(0);
      } catch (_e) {}
      try {
        src.disconnect();
      } catch (_e) {}
    }
    activeSources = [];
    stemNodes = null;
    busGains = null;
    activeMode = null;
  }

  function stop() {
    loadGen += 1;
    isLoading = false;
    activeToken = null;
    activeCallbacks = null;

    if (activeAbortController) {
      try {
        activeAbortController.abort();
      } catch (_e) {}
      activeAbortController = null;
    }

    clearCurrentPlaybackNodes();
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
    desiredStage = Math.max(1, Math.min(TOTAL_STAGES, Number(stage) || 1));
    activeStage = desiredStage;
    if (!ctx) return;
    const now = ctx.currentTime;
    const rampTime = 0.08;

    if (activeMode === 'stems' && stemNodes) {
      const levels = {
        drumsKick: activeStage === 1 ? 1.0 : 0.0,
        drumsFull: activeStage >= 2 ? 1.0 : 0.0,
        bass: activeStage >= 3 ? 1.0 : 0.0,
        harmony: activeStage >= 4 ? 1.0 : 0.0,
        otherWarm: !stemNodes.hasDedicatedHarmony && activeStage === 4 ? 0.5 : 0.0,
        otherFull: activeStage >= 5 ? 1.0 : 0.0,
        guitar: activeStage >= 5 ? 1.0 : 0.0,
        vocals: activeStage >= 7 ? 1.0 : activeStage === 6 ? 0.7 : 0.0
      };
      for (const key of [
        'drumsKick',
        'drumsFull',
        'bass',
        'harmony',
        'otherWarm',
        'otherFull',
        'guitar',
        'vocals'
      ]) {
        if (stemNodes[key]) {
          stemNodes[key].gain.setTargetAtTime(levels[key], now, rampTime);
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

  async function fetchDecodedBuffer(url, signal) {
    const res = await fetch(url, signal ? { signal } : undefined);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const arr = await res.arrayBuffer();
    if (signal && signal.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    const c = ensureContext();
    if (!c) throw new Error('Sin soporte Web Audio API');
    return c.decodeAudioData(arr);
  }

  function buildStemsGraph(buffers, stage) {
    clearCurrentPlaybackNodes();
    const c = ensureContext();
    const songGain = c.createGain();
    songGain.gain.setValueAtTime(1, c.currentTime);
    songGain.connect(masterGain);
    activeSongGain = songGain;

    const allBufs = [
      buffers.drums,
      buffers.bass,
      buffers.other,
      buffers.vocals,
      buffers.keys,
      buffers.rhythm,
      buffers.guitar
    ].filter(Boolean);
    const durations = allBufs.map((b) => b.duration).filter((d) => Number.isFinite(d) && d > 1);
    const commonLoopEnd = durations.length > 0 ? Math.min(...durations) : 0;

    const startAt = c.currentTime + 0.06;
    const sources = [];

    const makeGain = () => {
      const g = c.createGain();
      g.gain.setValueAtTime(0, c.currentTime);
      g.connect(songGain);
      return g;
    };

    const makeSource = (buf) => {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = 0;
      if (commonLoopEnd > 1) {
        src.loopEnd = commonLoopEnd;
      }
      sources.push(src);
      src.start(startAt);
      return src;
    };

    // Drums: parallel lowpass 350 Hz branch (Stage 1) and full unfiltered branch (Stages 2-7)
    const srcDrums = makeSource(buffers.drums);
    const drumsKickFilter = c.createBiquadFilter();
    drumsKickFilter.type = 'lowpass';
    drumsKickFilter.frequency.value = 350;
    drumsKickFilter.Q.value = 0.707;
    const drumsKickGain = makeGain();
    const drumsFullGain = makeGain();
    srcDrums.connect(drumsKickFilter);
    drumsKickFilter.connect(drumsKickGain);
    srcDrums.connect(drumsFullGain);

    // Bass (Stage 3+)
    const srcBass = makeSource(buffers.bass);
    const bassGain = makeGain();
    srcBass.connect(bassGain);

    // Harmony / Accompaniment (Stage 4+): optional keys/rhythm or fallback warm lowpass 900 Hz other @ 50%
    const hasDedicatedHarmony = Boolean(buffers.keys || buffers.rhythm);
    const harmonyGain = hasDedicatedHarmony ? makeGain() : null;
    if (buffers.keys) {
      const srcKeys = makeSource(buffers.keys);
      srcKeys.connect(harmonyGain);
    }
    if (buffers.rhythm) {
      const srcRhythm = makeSource(buffers.rhythm);
      srcRhythm.connect(harmonyGain);
    }

    // Other: warm filtered harmony (Stage 4 when no dedicated keys/rhythm) + full unfiltered lead (Stages 5-7)
    const srcOther = makeSource(buffers.other);
    const otherWarmFilter = c.createBiquadFilter();
    otherWarmFilter.type = 'lowpass';
    otherWarmFilter.frequency.value = 900;
    otherWarmFilter.Q.value = 0.707;
    const otherWarmGain = makeGain();
    const otherFullGain = makeGain();
    srcOther.connect(otherWarmFilter);
    otherWarmFilter.connect(otherWarmGain);
    srcOther.connect(otherFullGain);

    // Optional separate guitar stem (Stage 5+)
    let guitarGain = null;
    if (buffers.guitar) {
      const srcGuitar = makeSource(buffers.guitar);
      guitarGain = makeGain();
      srcGuitar.connect(guitarGain);
    }

    // Vocals (Stage 6 @ 70%, Stage 7 @ 100%)
    const srcVocals = makeSource(buffers.vocals);
    const vocalsGain = makeGain();
    srcVocals.connect(vocalsGain);

    activeMode = 'stems';
    stemNodes = {
      drumsKick: drumsKickGain,
      drumsFull: drumsFullGain,
      bass: bassGain,
      harmony: harmonyGain,
      otherWarm: otherWarmGain,
      otherFull: otherFullGain,
      guitar: guitarGain,
      vocals: vocalsGain,
      hasDedicatedHarmony
    };
    activeSources = sources;
    applyStage(stage);
  }

  function buildFilterGraph(buffer, stage) {
    clearCurrentPlaybackNodes();
    const c = ensureContext();
    const songGain = c.createGain();
    songGain.gain.setValueAtTime(1, c.currentTime);
    songGain.connect(masterGain);
    activeSongGain = songGain;

    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const isStereo = buffer.numberOfChannels >= 2;
    let sideDiff = null;
    if (isStereo) {
      const splitter = c.createChannelSplitter(2);
      const invR = c.createGain();
      invR.gain.value = -1;
      sideDiff = c.createGain();
      sideDiff.gain.value = 1.0;

      src.connect(splitter);
      splitter.connect(sideDiff, 0);
      splitter.connect(invR, 1);
      invR.connect(sideDiff);
    }

    const createBusGain = () => {
      const g = c.createGain();
      g.gain.value = 0;
      g.connect(songGain);
      return g;
    };

    // Bus 1 (Etapa 1 — Bombo y Pulso): Lowpass 120 Hz
    const lp1 = c.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.value = 120;
    lp1.Q.value = 0.9;
    const g1 = createBusGain();
    src.connect(lp1);
    lp1.connect(g1);

    // Bus 2 (Etapa 2 — Batería Completa): Lowpass 210 Hz + hi-hats/cymbals side highpass 5200 Hz
    const lp2 = c.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 210;
    lp2.Q.value = 0.8;
    const lp2Gain = c.createGain();
    lp2Gain.gain.value = 0.95;
    const g2 = createBusGain();
    src.connect(lp2);
    lp2.connect(lp2Gain);
    lp2Gain.connect(g2);
    if (isStereo && sideDiff) {
      const hp2 = c.createBiquadFilter();
      hp2.type = 'highpass';
      hp2.frequency.value = 5200;
      const hp2Gain = c.createGain();
      hp2Gain.gain.value = 0.55;
      sideDiff.connect(hp2);
      hp2.connect(hp2Gain);
      hp2Gain.connect(g2);
    } else {
      const hp2Mono = c.createBiquadFilter();
      hp2Mono.type = 'highpass';
      hp2Mono.frequency.value = 5800;
      const hp2MonoGain = c.createGain();
      hp2MonoGain.gain.value = 0.25;
      src.connect(hp2Mono);
      hp2Mono.connect(hp2MonoGain);
      hp2MonoGain.connect(g2);
    }

    // Bus 3 (Etapa 3 — + Línea de Bajo): Lowpass 360 Hz + hi-hats side highpass 5200 Hz
    const lp3 = c.createBiquadFilter();
    lp3.type = 'lowpass';
    lp3.frequency.value = 360;
    lp3.Q.value = 0.75;
    const g3 = createBusGain();
    src.connect(lp3);
    lp3.connect(g3);
    if (isStereo && sideDiff) {
      const hp3 = c.createBiquadFilter();
      hp3.type = 'highpass';
      hp3.frequency.value = 5200;
      const hp3Gain = c.createGain();
      hp3Gain.gain.value = 0.45;
      sideDiff.connect(hp3);
      hp3.connect(hp3Gain);
      hp3Gain.connect(g3);
    }

    // Bus 4 (Etapa 4 — + Acompañamiento / Armonía): Sub foundation 280 Hz + side lowpass 900 Hz (0.55)
    const lp4Sub = c.createBiquadFilter();
    lp4Sub.type = 'lowpass';
    lp4Sub.frequency.value = 280;
    const lp4SubGain = c.createGain();
    lp4SubGain.gain.value = 0.8;
    const g4 = createBusGain();
    src.connect(lp4Sub);
    lp4Sub.connect(lp4SubGain);
    lp4SubGain.connect(g4);
    if (isStereo && sideDiff) {
      const sideLp4 = c.createBiquadFilter();
      sideLp4.type = 'lowpass';
      sideLp4.frequency.value = 900;
      sideLp4.Q.value = 0.7;
      const sideLp4Gain = c.createGain();
      sideLp4Gain.gain.value = 0.55;
      sideDiff.connect(sideLp4);
      sideLp4.connect(sideLp4Gain);
      sideLp4Gain.connect(g4);
    } else {
      const monoLp4 = c.createBiquadFilter();
      monoLp4.type = 'lowpass';
      monoLp4.frequency.value = 680;
      const monoLp4Gain = c.createGain();
      monoLp4Gain.gain.value = 0.75;
      src.connect(monoLp4);
      monoLp4.connect(monoLp4Gain);
      monoLp4Gain.connect(g4);
    }

    // Bus 5 (Etapa 5 — + Riff / Guitarra / Sintetizador Líder): Sub 250 Hz + side lowpass 4200 Hz (0.95)
    const lp5Sub = c.createBiquadFilter();
    lp5Sub.type = 'lowpass';
    lp5Sub.frequency.value = 250;
    const lp5SubGain = c.createGain();
    lp5SubGain.gain.value = 0.85;
    const g5 = createBusGain();
    src.connect(lp5Sub);
    lp5Sub.connect(lp5SubGain);
    lp5SubGain.connect(g5);
    if (isStereo && sideDiff) {
      const sideLp5 = c.createBiquadFilter();
      sideLp5.type = 'lowpass';
      sideLp5.frequency.value = 4200;
      sideLp5.Q.value = 0.7;
      const sideLp5Gain = c.createGain();
      sideLp5Gain.gain.value = 0.95;
      sideDiff.connect(sideLp5);
      sideLp5.connect(sideLp5Gain);
      sideLp5Gain.connect(g5);
    } else {
      const monoLp5 = c.createBiquadFilter();
      monoLp5.type = 'lowpass';
      monoLp5.frequency.value = 1600;
      const monoLp5Gain = c.createGain();
      monoLp5Gain.gain.value = 0.9;
      src.connect(monoLp5);
      monoLp5.connect(monoLp5Gain);
      monoLp5Gain.connect(g5);
    }

    // Bus 6 (Etapa 6 — + Voz al 70%): Highpass 120 Hz -> Lowpass 5000 Hz (0.7) + Lowpass 220 Hz (0.3) + side support
    const hp6 = c.createBiquadFilter();
    hp6.type = 'highpass';
    hp6.frequency.value = 120;
    const lp6 = c.createBiquadFilter();
    lp6.type = 'lowpass';
    lp6.frequency.value = 5000;
    const main6Gain = c.createGain();
    main6Gain.gain.value = 0.7;
    const subLp6 = c.createBiquadFilter();
    subLp6.type = 'lowpass';
    subLp6.frequency.value = 220;
    const sub6Gain = c.createGain();
    sub6Gain.gain.value = 0.3;
    const g6 = createBusGain();
    src.connect(hp6);
    hp6.connect(lp6);
    lp6.connect(main6Gain);
    main6Gain.connect(g6);
    src.connect(subLp6);
    subLp6.connect(sub6Gain);
    sub6Gain.connect(g6);
    if (isStereo && sideDiff) {
      const sideLp6 = c.createBiquadFilter();
      sideLp6.type = 'lowpass';
      sideLp6.frequency.value = 4200;
      const side6Gain = c.createGain();
      side6Gain.gain.value = 0.25;
      sideDiff.connect(sideLp6);
      sideLp6.connect(side6Gain);
      side6Gain.connect(g6);
    }

    // Bus 7 (Etapa 7 — Master Completo): Bypass 100%
    const g7 = createBusGain();
    src.connect(g7);

    activeMode = 'filter';
    busGains = [g1, g2, g3, g4, g5, g6, g7];
    activeSources = [src];
    src.start(c.currentTime + 0.05);
    applyStage(stage);
  }

  async function loadAndPlay(audioSpec, stage, callbacks) {
    const cb = callbacks || {};
    if (!audioSpec || !audioSpec.trackToken) return;

    const nextStage = Math.max(1, Math.min(TOTAL_STAGES, Number(stage) || 1));

    if (activeToken === audioSpec.trackToken && activeSources.length > 0) {
      desiredStage = nextStage;
      activeCallbacks = cb;
      applyStage(nextStage);
      return;
    }

    if (activeToken === audioSpec.trackToken && isLoading) {
      desiredStage = nextStage;
      activeCallbacks = cb;
      return;
    }

    stop();
    const myGen = loadGen;
    const myToken = audioSpec.trackToken;
    activeToken = myToken;
    isLoading = true;
    desiredStage = nextStage;
    activeCallbacks = cb;

    const c = ensureContext();
    if (!c) {
      isLoading = false;
      activeToken = null;
      activeCallbacks = null;
      if (cb.onError) cb.onError('Navegador sin soporte Web Audio API');
      return;
    }

    if (c.state === 'suspended') {
      c.resume().catch(() => {});
      if (c.state === 'suspended' && cb.onNeedUnlock) {
        cb.onNeedUnlock();
      }
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeAbortController = controller;
    const signal = controller ? controller.signal : undefined;

    if (cb.onLoading) cb.onLoading();

    try {
      if (audioSpec.mode === 'stems' && audioSpec.urls) {
        const urls = audioSpec.urls;
        const specs = [
          { key: 'drums', url: urls.drums, required: true },
          { key: 'bass', url: urls.bass, required: true },
          { key: 'other', url: urls.other, required: true },
          { key: 'vocals', url: urls.vocals, required: true }
        ];
        for (const optKey of ['keys', 'rhythm', 'guitar']) {
          if (urls[optKey]) {
            specs.push({ key: optKey, url: urls[optKey], required: false });
          }
        }

        const total = specs.length;
        let loaded = 0;
        if (activeCallbacks && activeCallbacks.onProgress) {
          activeCallbacks.onProgress(loaded, total);
        }

        const decoded = {};
        await Promise.all(
          specs.map(async (item) => {
            try {
              const buf = await fetchDecodedBuffer(item.url, signal);
              decoded[item.key] = buf;
              loaded += 1;
              if (loadGen === myGen && activeCallbacks && activeCallbacks.onProgress) {
                activeCallbacks.onProgress(loaded, total);
              }
            } catch (err) {
              if (
                item.required ||
                (err && err.name === 'AbortError') ||
                (signal && signal.aborted)
              ) {
                throw err;
              }
              decoded[item.key] = null;
              loaded += 1;
              if (loadGen === myGen && activeCallbacks && activeCallbacks.onProgress) {
                activeCallbacks.onProgress(loaded, total);
              }
            }
          })
        );

        if (loadGen !== myGen || activeToken !== myToken) return;
        isLoading = false;
        if (activeAbortController === controller) activeAbortController = null;
        buildStemsGraph(decoded, desiredStage);
      } else if (audioSpec.url) {
        if (activeCallbacks && activeCallbacks.onProgress) {
          activeCallbacks.onProgress(0, 1);
        }
        const buf = await fetchDecodedBuffer(audioSpec.url, signal);
        if (loadGen !== myGen || activeToken !== myToken) return;
        if (activeCallbacks && activeCallbacks.onProgress) {
          activeCallbacks.onProgress(1, 1);
        }
        isLoading = false;
        if (activeAbortController === controller) activeAbortController = null;
        buildFilterGraph(buf, desiredStage);
      } else {
        throw new Error('Sin fuente de audio');
      }

      if (c.state === 'suspended' && activeCallbacks && activeCallbacks.onNeedUnlock) {
        activeCallbacks.onNeedUnlock();
      }
      if (activeCallbacks && activeCallbacks.onReady) {
        activeCallbacks.onReady(audioSpec.mode, myToken);
      }
    } catch (err) {
      if (
        loadGen !== myGen ||
        activeToken !== myToken ||
        (err && err.name === 'AbortError')
      ) {
        return;
      }
      isLoading = false;
      if (activeAbortController === controller) activeAbortController = null;
      if (activeCallbacks && activeCallbacks.onError) {
        activeCallbacks.onError(err.message || 'Error al decodificar audio');
      }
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
