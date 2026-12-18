/**
 * Desbloquea la Pista (estilo Bandle / Multitrack Progresivo) — TV Stage Renderer
 */
(function (root) {
  'use strict';

  const STYLES_ID = 'bandle-tv-styles';
  const STYLES_CSS = `
    .bd-tv-root {
      display: flex;
      flex-direction: column;
      gap: 20px;
      flex: 1;
    }

    .bd-top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 18px;
      background: var(--bg-surface);
      border: 1px solid var(--line-subtle);
      border-radius: var(--radius-lg);
      padding: 18px 26px;
      box-shadow: var(--shadow-lg);
      flex-wrap: wrap;
    }

    .bd-badges {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .bd-pill {
      padding: 6px 13px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      background: var(--bg-elevated);
      border: 1px solid var(--line-strong);
      color: var(--text-secondary);
    }

    .bd-pill-amber {
      background: rgba(245, 158, 11, 0.16);
      border-color: rgba(245, 158, 11, 0.45);
      color: var(--accent-amber);
    }

    .bd-pill-emerald {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.45);
      color: #34d399;
    }

    .bd-pill-cyan {
      background: rgba(6, 182, 212, 0.16);
      border-color: rgba(6, 182, 212, 0.45);
      color: #22d3ee;
    }

    .bd-headline {
      font-family: 'Syne', sans-serif;
      font-size: 1.7rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      margin-top: 4px;
    }

    .bd-bounty-cluster {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-left: auto;
      flex-wrap: wrap;
    }

    .bd-bounty-box {
      padding: 8px 18px;
      border-radius: 14px;
      background: rgba(245, 158, 11, 0.14);
      border: 1.5px solid rgba(245, 158, 11, 0.45);
      text-align: center;
    }

    .bd-bounty-label {
      font-size: 0.68rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--text-secondary);
      font-weight: 800;
    }

    .bd-bounty-pts {
      font-family: 'JetBrains Mono', monospace;
      font-size: 1.45rem;
      font-weight: 800;
      color: var(--accent-amber);
      line-height: 1.1;
    }

    .bd-clock {
      font-family: 'JetBrains Mono', monospace;
      font-size: 2.2rem;
      font-weight: 800;
      color: var(--text-primary);
      min-width: 68px;
      text-align: right;
    }

    .bd-clock.urgent {
      color: var(--accent-coral);
    }

    .bd-timer-track {
      width: 100%;
      height: 7px;
      background: var(--bg-elevated);
      border-radius: 999px;
      overflow: hidden;
    }

    .bd-timer-fill {
      height: 100%;
      background: var(--accent-amber);
      transition: width 0.2s linear;
    }

    .bd-timer-fill.urgent {
      background: var(--accent-coral);
    }

    /* Studio Console Channels */
    .bd-console-card {
      background: var(--bg-surface);
      border: 1px solid var(--line-subtle);
      border-radius: var(--radius-lg);
      padding: 26px 28px;
      box-shadow: var(--shadow-lg);
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .bd-channels-grid {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 10px;
    }

    .bd-channel {
      background: var(--bg-elevated);
      border: 1.5px solid var(--line-subtle);
      border-radius: 18px;
      padding: 14px 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 8px;
      opacity: 0.55;
      transition: transform 0.22s ease, border-color 0.22s ease, opacity 0.22s ease, background 0.22s ease;
      position: relative;
    }

    .bd-channel.is-unlocked {
      opacity: 1;
      background: rgba(16, 185, 129, 0.09);
      border-color: rgba(16, 185, 129, 0.55);
    }

    .bd-channel.is-current {
      opacity: 1;
      background: rgba(245, 158, 11, 0.14);
      border-color: var(--accent-amber);
      transform: translateY(-3px);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.35);
    }

    .bd-led-row {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.72rem;
      font-weight: 800;
      color: var(--text-muted);
    }

    .bd-led {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #333947;
    }

    .bd-channel.is-unlocked .bd-led {
      background: var(--accent-emerald);
      box-shadow: 0 0 8px rgba(16, 185, 129, 0.7);
    }

    .bd-channel.is-current .bd-led {
      background: var(--accent-amber);
      box-shadow: 0 0 10px rgba(245, 158, 11, 0.85);
    }

    .bd-channel.is-standby {
      opacity: 0.78;
      border-color: rgba(245, 158, 11, 0.35);
    }

    .bd-channel.is-standby .bd-led {
      background: rgba(245, 158, 11, 0.65);
      box-shadow: 0 0 6px rgba(245, 158, 11, 0.45);
    }

    .bd-ch-icon {
      font-size: 1.85rem;
      line-height: 1;
    }

    .bd-ch-title {
      font-weight: 800;
      font-size: 0.86rem;
      line-height: 1.2;
      color: var(--text-primary);
    }

    .bd-ch-pts {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--accent-amber);
    }

    .bd-vu-meter {
      width: 100%;
      height: 30px;
      background: var(--bg-deep);
      border-radius: 8px;
      padding: 5px 8px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 4px;
    }

    .bd-vu-bar {
      width: 6px;
      height: 4px;
      border-radius: 3px;
      background: var(--accent-emerald);
      transition: height 0.08s ease;
    }

    .bd-channel.is-current .bd-vu-bar {
      background: var(--accent-amber);
    }

    .bd-channel:not(.is-unlocked):not(.is-current) .bd-vu-bar {
      background: #2f3542;
      height: 4px !important;
    }

    /* Player Padlock Grid */
    .bd-players-panel {
      background: var(--bg-surface);
      border: 1px solid var(--line-subtle);
      border-radius: var(--radius-lg);
      padding: 22px 26px;
      box-shadow: var(--shadow-lg);
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .bd-players-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 12px;
    }

    .bd-player-card {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
      background: var(--bg-elevated);
      border: 1.5px solid var(--line-subtle);
      border-radius: 15px;
      transition: all 0.2s ease;
    }

    .bd-player-card.is-solved {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.65);
      transform: translateY(-2px);
    }

    .bd-player-card.is-locked {
      border-color: rgba(239, 68, 68, 0.45);
      background: rgba(239, 68, 68, 0.08);
    }

    .bd-avatar {
      width: 40px;
      height: 40px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 1.08rem;
      color: #0e1015;
      flex-shrink: 0;
    }

    .bd-padlock {
      font-size: 1.35rem;
      flex-shrink: 0;
    }

    /* Reveal Card */
    .bd-reveal-stage {
      background: var(--bg-surface);
      border: 1px solid var(--line-subtle);
      border-radius: var(--radius-lg);
      padding: 32px;
      box-shadow: var(--shadow-lg);
      display: flex;
      flex-direction: column;
      gap: 24px;
      flex: 1;
    }

    .bd-reveal-hero {
      display: flex;
      align-items: center;
      gap: 28px;
      background: var(--bg-elevated);
      border: 1px solid var(--line-strong);
      border-radius: 20px;
      padding: 24px 28px;
      flex-wrap: wrap;
    }

    .bd-cover-art {
      width: 156px;
      height: 156px;
      border-radius: 16px;
      object-fit: cover;
      background: var(--bg-deep);
      box-shadow: 0 14px 30px rgba(0, 0, 0, 0.5);
      flex-shrink: 0;
    }

    .bd-cover-fallback {
      width: 156px;
      height: 156px;
      border-radius: 16px;
      background: radial-gradient(circle, #14161c 0 22%, var(--accent-amber) 23% 44%, #1e222b 45% 100%);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: 'JetBrains Mono', monospace;
      font-weight: 800;
      font-size: 1.4rem;
      color: #0e1015;
      flex-shrink: 0;
    }

    .bd-first-solver-banner {
      padding: 14px 20px;
      border-radius: 14px;
      background: rgba(16, 185, 129, 0.14);
      border: 1.5px solid rgba(16, 185, 129, 0.45);
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 1.05rem;
      font-weight: 700;
    }

    /* Podium */
    .bd-podium-stage {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 20px;
      min-height: 270px;
      padding-top: 20px;
    }

    .bd-podium-col {
      width: 220px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 10px;
    }

    .bd-podium-box {
      width: 100%;
      border-radius: 18px 18px 8px 8px;
      background: var(--bg-elevated);
      border: 2px solid var(--line-strong);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 18px 12px;
      text-align: center;
    }

    .bd-place-1 .bd-podium-box {
      height: 185px;
      border-color: var(--accent-amber);
      background: rgba(245, 158, 11, 0.16);
    }

    .bd-place-2 .bd-podium-box {
      height: 142px;
      border-color: #cbd5e1;
      background: rgba(203, 213, 225, 0.1);
    }

    .bd-place-3 .bd-podium-box {
      height: 116px;
      border-color: #d97706;
      background: rgba(217, 119, 6, 0.12);
    }

    @media (max-width: 1220px) {
      .bd-channels-grid {
        grid-template-columns: repeat(3, 1fr);
      }
    }

    @media (max-width: 760px) {
      .bd-channels-grid {
        grid-template-columns: repeat(2, 1fr);
      }
      .bd-podium-stage {
        flex-direction: column;
        align-items: center;
      }
      .bd-podium-col {
        width: 100%;
        max-width: 340px;
      }
      .bd-place-1 .bd-podium-box,
      .bd-place-2 .bd-podium-box,
      .bd-place-3 .bd-podium-box {
        height: auto;
      }
    }
  `;

  let containerEl = null;
  let sendActionFn = null;
  let timerHandle = null;
  let vuHandle = null;
  let clockOffset = 0;
  let activeDeadline = null;
  let activeDurationMs = 10000;
  let lastStageKey = '';
  let lastTrackToken = '';
  let readySentToken = '';
  let loadingProgress = { loaded: 0, total: 0 };
  let audioStatusMsg = 'Sincronizando pistas...';
  let needsAudioUnlock = false;

  function ensureStyles() {
    if (document.getElementById(STYLES_ID)) return;
    const style = document.createElement('style');
    style.id = STYLES_ID;
    style.textContent = STYLES_CSS;
    document.head.appendChild(style);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stopLoops() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
    if (vuHandle) {
      clearInterval(vuHandle);
      vuHandle = null;
    }
  }

  function startCountdown(deadline, durationSec) {
    if (timerHandle) clearInterval(timerHandle);
    activeDeadline = deadline || null;
    activeDurationMs = Math.max(1000, (durationSec || 10) * 1000);
    if (!activeDeadline) return;

    const tick = () => {
      if (!containerEl || !activeDeadline) return;
      const clockEl = containerEl.querySelector('#bd-clock');
      const fillEl = containerEl.querySelector('#bd-timer-fill');
      if (!clockEl) return;

      const remMs = Math.max(0, activeDeadline - (Date.now() + clockOffset));
      const secs = Math.ceil(remMs / 1000);
      clockEl.textContent = `${secs}s`;
      const urgent = secs <= 3 && secs > 0;
      clockEl.classList.toggle('urgent', urgent);
      if (fillEl) {
        fillEl.style.width = `${Math.max(0, Math.min(100, (remMs / activeDurationMs) * 100))}%`;
        fillEl.classList.toggle('urgent', urgent);
      }
      if (remMs <= 0 && timerHandle) {
        clearInterval(timerHandle);
        timerHandle = null;
      }
    };

    tick();
    timerHandle = setInterval(tick, 180);
  }

  function startVuAnimation() {
    if (vuHandle) clearInterval(vuHandle);
    vuHandle = setInterval(() => {
      if (!containerEl || !root.BandleAudio) return;
      const lvl = root.BandleAudio.getLevel();
      const bars = containerEl.querySelectorAll('.bd-channel.is-unlocked .bd-vu-bar, .bd-channel.is-current .bd-vu-bar');
      bars.forEach((bar, idx) => {
        const jitter = 0.55 + 0.45 * Math.sin(Date.now() / 110 + idx * 1.4);
        const px = Math.max(4, Math.min(22, Math.round(4 + lvl * 20 * jitter)));
        bar.style.height = `${px}px`;
      });
    }, 70);
  }

  function syncAudio(state, bd) {
    if (!root.BandleAudio) return;
    if (state.phase === 'BD_PODIUM' || !bd.audio) {
      lastTrackToken = '';
      readySentToken = '';
      loadingProgress = { loaded: 0, total: 0 };
      root.BandleAudio.stop();
      return;
    }

    const totalStages = (bd.stagesMeta && bd.stagesMeta.length) || bd.totalStages || 6;
    const stage = state.phase === 'BD_REVEAL' ? totalStages : bd.stage || 1;
    root.BandleAudio.loadAndPlay(bd.audio, stage, {
      onLoading: () => {
        audioStatusMsg =
          bd.audio.mode === 'stems'
            ? 'Descargando pistas multipista sincronizadas...'
            : 'Descargando pista con filtro inteligente en vivo...';
        const el = containerEl && containerEl.querySelector('#bd-audio-status');
        if (el) el.textContent = audioStatusMsg;
        const subEl = containerEl && containerEl.querySelector('#bd-loading-sub');
        if (subEl) subEl.textContent = audioStatusMsg;
      },
      onProgress: (loaded, total) => {
        loadingProgress = { loaded, total };
        if (total > 0 && loaded < total) {
          audioStatusMsg =
            bd.audio.mode === 'stems'
              ? `Cargando pistas (${loaded}/${total})...`
              : `Decodificando pista (${loaded}/${total})...`;
        } else if (total > 0 && loaded >= total) {
          audioStatusMsg = 'Decodificando y sincronizando multitrack...';
        }
        const el = containerEl && containerEl.querySelector('#bd-audio-status');
        if (el) el.textContent = audioStatusMsg;
        const subEl = containerEl && containerEl.querySelector('#bd-loading-sub');
        if (subEl) subEl.textContent = audioStatusMsg;
      },
      onNeedUnlock: () => {
        needsAudioUnlock = true;
        const btn = containerEl && containerEl.querySelector('#bd-btn-unlock');
        if (btn) btn.classList.remove('hidden');
      },
      onReady: (mode, readyToken) => {
        needsAudioUnlock = false;
        audioStatusMsg =
          mode === 'stems'
            ? '🎚️ Reproduciendo stems reales sincronizados'
            : '🎛️ Filtro inteligente en vivo activo';
        const btn = containerEl && containerEl.querySelector('#bd-btn-unlock');
        if (btn) btn.classList.add('hidden');
        const el = containerEl && containerEl.querySelector('#bd-audio-status');
        if (el) el.textContent = audioStatusMsg;
        const tok = readyToken || (bd.audio && bd.audio.trackToken) || '';
        if (tok && readySentToken !== tok) {
          readySentToken = tok;
          if (sendActionFn) {
            sendActionFn({ type: 'BD_TRACKS_READY', trackToken: tok });
          }
        }
      },
      onError: (msg) => {
        audioStatusMsg = `Audio: ${msg}`;
        const el = containerEl && containerEl.querySelector('#bd-audio-status');
        if (el) el.textContent = audioStatusMsg;
        const subEl = containerEl && containerEl.querySelector('#bd-loading-sub');
        if (subEl) subEl.textContent = audioStatusMsg;
      }
    });
  }

  function renderLoading(state, bd) {
    if (vuHandle) {
      clearInterval(vuHandle);
      vuHandle = null;
    }
    const isStems = bd.audio && bd.audio.mode === 'stems';
    const muted = root.BandleAudio ? root.BandleAudio.isMuted() : false;
    const stages = bd.stagesMeta || [];
    const graceSec = bd.loadingDurationSec || 10;
    const skipVotes = bd.skipSongVotesCount || 0;
    const skipRequired = bd.skipSongVotesRequired || 1;

    const channelsHtml = stages
      .map((st) => {
        const isFirst = st.stage === 1;
        const cls = isFirst ? 'is-standby' : '';
        const statusLabel = isFirst ? 'SIGUIENTE' : 'MUTE';
        return `
          <div class="bd-channel ${cls}">
            <div class="bd-led-row">
              <span>CH ${st.stage}</span>
              <span style="display:inline-flex;align-items:center;gap:5px">
                <span>${statusLabel}</span>
                <span class="bd-led"></span>
              </span>
            </div>
            <div class="bd-ch-icon" aria-hidden="true">${escapeHtml(st.icon)}</div>
            <div class="bd-ch-title">${escapeHtml(st.label)}</div>
            <div class="bd-ch-pts">${st.points} pts</div>
            <div class="bd-vu-meter" aria-hidden="true">
              <span class="bd-vu-bar"></span>
              <span class="bd-vu-bar"></span>
              <span class="bd-vu-bar"></span>
              <span class="bd-vu-bar"></span>
              <span class="bd-vu-bar"></span>
            </div>
          </div>
        `;
      })
      .join('');

    const playersHtml = (bd.playerProgress || [])
      .map((p) => {
        const initial = escapeHtml((p.name || '?').charAt(0).toUpperCase());
        const skipTag = p.votedSkipSong ? ' · ⏩ Votó saltar' : '';
        return `
          <div class="bd-player-card">
            <div class="bd-avatar" style="background:${escapeHtml(p.color)}">${initial}</div>
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(p.name)}</div>
              <div style="font-size:0.78rem;color:var(--text-muted);font-weight:600">
                ⏳ Esperando pistas${skipTag}
              </div>
            </div>
            <span class="bd-padlock">${p.votedSkipSong ? '⏩' : '⌛'}</span>
          </div>
        `;
      })
      .join('');

    const progressLine =
      loadingProgress.total > 0 && loadingProgress.loaded < loadingProgress.total
        ? `Cargando pistas (${loadingProgress.loaded}/${loadingProgress.total})...`
        : audioStatusMsg;

    containerEl.innerHTML = `
      <div class="bd-tv-root">
        <div class="bd-top-bar">
          <div>
            <div class="bd-badges">
              <span class="bd-pill bd-pill-amber">Ronda ${bd.round} de ${bd.totalRounds}</span>
              <span class="bd-pill ${isStems ? 'bd-pill-emerald' : 'bd-pill-cyan'}">
                ${isStems ? '🎚️ Stems Reales' : '🎛️ Filtro Inteligente'}
              </span>
              <span class="bd-pill bd-pill-amber">⏳ Cargando pistas</span>
              ${
                skipVotes > 0
                  ? `<span class="bd-pill bd-pill-amber">⏩ Votos saltar: ${skipVotes}/${skipRequired}</span>`
                  : ''
              }
            </div>
            <h2 class="bd-headline">Preparando multitrack...</h2>
          </div>

          <div class="bd-bounty-cluster">
            <button type="button" class="btn ${needsAudioUnlock ? '' : 'hidden'}" id="bd-btn-unlock">
              🔊 Activar Sonido
            </button>
            <button type="button" class="btn" id="bd-btn-mute">
              ${muted ? '🔇 Silencio' : '🔊 Sonido'}
            </button>
            <button type="button" class="btn" id="bd-btn-skip-song" title="Saltar a la siguiente canción">
              ⏩ Saltar canción
            </button>

            <div class="bd-clock" id="bd-clock">${graceSec}s</div>
          </div>

          <div class="bd-timer-track">
            <div class="bd-timer-fill" id="bd-timer-fill" style="width:100%"></div>
          </div>
        </div>

        <div class="bd-console-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <span style="font-weight:700;color:var(--text-secondary)">
              Empieza automáticamente al cargar (máx. ${graceSec}s) · Arranca con Bombo y Pulso
            </span>
            <span id="bd-audio-status" style="font-size:0.86rem;color:var(--accent-amber);font-weight:700">${escapeHtml(progressLine)}</span>
          </div>
          <div id="bd-loading-sub" style="font-size:0.88rem;color:var(--text-secondary)">
            ${escapeHtml(progressLine)}
          </div>
          <div class="bd-channels-grid">${channelsHtml}</div>
        </div>

        <div class="bd-players-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
            <span style="font-weight:700;color:var(--text-secondary)">Jugadores (${(bd.playerProgress || []).length})</span>
            ${
              skipVotes > 0
                ? `<span style="font-size:0.86rem;color:var(--accent-amber);font-weight:700">⏩ Votos para saltar canción: ${skipVotes}/${skipRequired}</span>`
                : `<span style="font-size:0.86rem;color:var(--text-muted)">Sincronizando canales...</span>`
            }
          </div>
          <div class="bd-players-grid">${playersHtml}</div>
        </div>
      </div>
    `;

    startCountdown(bd.loadingDeadline || bd.stageDeadline, graceSec);
  }

  function renderPlaying(state, bd) {
    const isStems = bd.audio && bd.audio.mode === 'stems';
    const muted = root.BandleAudio ? root.BandleAudio.isMuted() : false;
    const stages = bd.stagesMeta || [];
    const currentStage = bd.stage || 1;
    const totalStages = stages.length || bd.totalStages || 6;
    const skipVotes = bd.skipSongVotesCount || 0;
    const skipRequired = bd.skipSongVotesRequired || 1;

    const channelsHtml = stages
      .map((st) => {
        const isCurrent = st.stage === currentStage;
        const isUnlocked = st.stage < currentStage;
        const cls = isCurrent ? 'is-current' : isUnlocked ? 'is-unlocked' : '';
        const statusLabel = isCurrent || isUnlocked ? 'ON' : 'MUTE';
        return `
          <div class="bd-channel ${cls}">
            <div class="bd-led-row">
              <span>CH ${st.stage}</span>
              <span style="display:inline-flex;align-items:center;gap:5px">
                <span>${statusLabel}</span>
                <span class="bd-led"></span>
              </span>
            </div>
            <div class="bd-ch-icon" aria-hidden="true">${escapeHtml(st.icon)}</div>
            <div class="bd-ch-title">${escapeHtml(st.label)}</div>
            <div class="bd-ch-pts">${st.points} pts</div>
            <div class="bd-vu-meter" aria-hidden="true">
              <span class="bd-vu-bar"></span>
              <span class="bd-vu-bar"></span>
              <span class="bd-vu-bar"></span>
              <span class="bd-vu-bar"></span>
              <span class="bd-vu-bar"></span>
            </div>
          </div>
        `;
      })
      .join('');

    const playersHtml = (bd.playerProgress || [])
      .map((p) => {
        const initial = escapeHtml((p.name || '?').charAt(0).toUpperCase());
        const cardCls = p.solved ? 'is-solved' : p.lockedThisStage ? 'is-locked' : '';
        const skipTag = p.votedSkipSong ? ' · ⏩ Votó saltar' : '';
        const statusText = p.solved
          ? `Acertó en Etapa ${p.solvedStage} (+${p.pointsEarned})${skipTag}`
          : p.lockedThisStage
            ? `Fallo en Etapa ${currentStage} (espera siguiente capa)${skipTag}`
            : p.passedThisStage
              ? `Pasó a la siguiente capa${skipTag}`
              : `Escuchando y buscando...${skipTag}`;
        const badgeIcon = p.solved ? '🔒' : p.lockedThisStage ? '⏳' : p.passedThisStage ? '⏭️' : '🎧';

        return `
          <div class="bd-player-card ${cardCls}">
            <div class="bd-avatar" style="background:${escapeHtml(p.color)}">${initial}</div>
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(p.name)}</div>
              <div style="font-size:0.78rem;color:${p.solved ? '#34d399' : p.lockedThisStage ? '#f87171' : 'var(--text-muted)'};font-weight:600">
                ${statusText}
              </div>
            </div>
            <span class="bd-padlock" title="${p.solved ? 'Desbloqueado' : ''}">${badgeIcon}</span>
          </div>
        `;
      })
      .join('');

    containerEl.innerHTML = `
      <div class="bd-tv-root">
        <div class="bd-top-bar">
          <div>
            <div class="bd-badges">
              <span class="bd-pill bd-pill-amber">Ronda ${bd.round} de ${bd.totalRounds}</span>
              <span class="bd-pill ${isStems ? 'bd-pill-emerald' : 'bd-pill-cyan'}">
                ${isStems ? '🎚️ Stems Reales' : '🎛️ Filtro Inteligente'}
              </span>
              <span class="bd-pill">Etapa ${currentStage}/${totalStages}</span>
              ${
                skipVotes > 0
                  ? `<span class="bd-pill bd-pill-amber">⏩ Votos saltar: ${skipVotes}/${skipRequired}</span>`
                  : ''
              }
            </div>
            <h2 class="bd-headline">¿Qué canción está sonando?</h2>
          </div>

          <div class="bd-bounty-cluster">
            <div class="bd-bounty-box">
              <div class="bd-bounty-label">Premio Actual</div>
              <div class="bd-bounty-pts">${bd.stagePoints} PTS</div>
            </div>

            <button type="button" class="btn ${needsAudioUnlock ? '' : 'hidden'}" id="bd-btn-unlock">
              🔊 Activar Sonido
            </button>
            <button type="button" class="btn" id="bd-btn-mute">
              ${muted ? '🔇 Silencio' : '🔊 Sonido'}
            </button>
            <button type="button" class="btn" id="bd-btn-next">
              ${currentStage < totalStages ? '⏭ Siguiente capa' : 'Revelar ya →'}
            </button>
            <button type="button" class="btn" id="bd-btn-skip-song" title="Saltar a la siguiente canción">
              ⏩ Saltar canción
            </button>

            <div class="bd-clock" id="bd-clock">--s</div>
          </div>

          <div class="bd-timer-track">
            <div class="bd-timer-fill" id="bd-timer-fill" style="width:100%"></div>
          </div>
        </div>

        <div class="bd-console-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <span style="font-weight:700;color:var(--text-secondary)">Consola de Estudio Progresiva</span>
            <span id="bd-audio-status" style="font-size:0.86rem;color:var(--text-secondary)">${escapeHtml(audioStatusMsg)}</span>
          </div>
          <div class="bd-channels-grid">${channelsHtml}</div>
        </div>

        <div class="bd-players-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
            <span style="font-weight:700;color:var(--text-secondary)">Jugadores (${(bd.playerProgress || []).length})</span>
            <span style="font-size:0.86rem;color:var(--text-muted)">
              Pasaron etapa: ${bd.passedCount || 0}/${bd.eligibleCount || 0}
              ${skipVotes > 0 ? ` · ⏩ Saltar canción: ${skipVotes}/${skipRequired}` : ''}
            </span>
          </div>
          <div class="bd-players-grid">${playersHtml}</div>
        </div>
      </div>
    `;

    startCountdown(bd.stageDeadline, bd.stageDurationSec);
    startVuAnimation();
  }

  function renderReveal(bd) {
    if (vuHandle) {
      clearInterval(vuHandle);
      vuHandle = null;
    }
    const track = bd.track || {};
    const first = bd.firstSolver;

    const artHtml = track.coverUrl
      ? `<img class="bd-cover-art" src="${escapeHtml(track.coverUrl)}" alt="Portada" />`
      : `<div class="bd-cover-fallback">${track.year || '🎵'}</div>`;

    const firstBanner = first
      ? `
        <div class="bd-first-solver-banner">
          <span class="player-dot" style="background:${escapeHtml(first.playerColor)};width:14px;height:14px"></span>
          <span>⚡ ¡Primero en acertar: <strong>${escapeHtml(first.playerName)}</strong> en la Etapa ${first.stage} (+${first.points} pts)!</span>
        </div>
      `
      : `
        <div class="bd-first-solver-banner" style="background:rgba(239,68,68,0.12);border-color:rgba(239,68,68,0.4)">
          <span>😅 ¡Nadie logró adivinar la pista en esta ronda!</span>
        </div>
      `;

    const scoresHtml = (bd.playerProgress || [])
      .slice()
      .sort((a, b) => b.pointsEarned - a.pointsEarned)
      .map(
        (p) => `
        <div class="bd-player-card ${p.solved ? 'is-solved' : ''}">
          <div class="bd-avatar" style="background:${escapeHtml(p.color)}">${escapeHtml((p.name || '?').charAt(0).toUpperCase())}</div>
          <div style="min-width:0;flex:1">
            <div style="font-weight:700">${escapeHtml(p.name)}</div>
            <div style="font-size:0.82rem;color:${p.solved ? '#34d399' : 'var(--text-muted)'};font-weight:700">
              ${p.solved ? `🔒 Etapa ${p.solvedStage} · +${p.pointsEarned} pts` : 'Sin puntos esta ronda'}
            </div>
          </div>
          <span style="font-family:'JetBrains Mono',monospace;font-weight:800;color:var(--accent-amber)">${p.score}</span>
        </div>
      `
      )
      .join('');

    containerEl.innerHTML = `
      <div class="bd-tv-root">
        <div class="bd-top-bar">
          <div>
            <div class="bd-badges">
              <span class="bd-pill bd-pill-emerald">🔥 Master 100% Revelado</span>
              <span class="bd-pill">Ronda ${bd.round} de ${bd.totalRounds}</span>
            </div>
            <h2 class="bd-headline">¡Esta era la pista!</h2>
          </div>

          <div class="bd-bounty-cluster">
            <button type="button" class="btn btn-primary btn-lg" id="bd-btn-next">
              ${bd.round < bd.totalRounds ? 'Siguiente Ronda →' : 'Ver Podio Final →'}
            </button>
            <div class="bd-clock" id="bd-clock">--s</div>
          </div>
        </div>

        <div class="bd-reveal-stage">
          <div class="bd-reveal-hero">
            ${artHtml}
            <div style="flex:1;min-width:240px">
              <div style="font-family:'JetBrains Mono',monospace;font-size:1.35rem;font-weight:800;color:var(--accent-amber)">
                ${track.year || '----'} ${track.genre ? `· ${escapeHtml(track.genre)}` : ''}
              </div>
              <h3 style="font-family:'Syne',sans-serif;font-size:2.35rem;font-weight:800;margin:6px 0">
                ${escapeHtml(track.title || '')}
              </h3>
              <p style="font-size:1.35rem;color:var(--text-secondary);font-weight:600">
                ${escapeHtml(track.artist || '')}
              </p>
            </div>
          </div>

          ${firstBanner}

          <div class="bd-players-grid">${scoresHtml}</div>
        </div>
      </div>
    `;

    startCountdown(bd.stageDeadline, 8);
  }

  function renderPodium(bd) {
    stopLoops();
    if (root.PartySFX) {
      root.PartySFX.unlock();
      root.PartySFX.victoryFanfare();
    }

    const leaderboard = bd.leaderboard || [];
    const p1 = leaderboard[0];
    const p2 = leaderboard[1];
    const p3 = leaderboard[2];
    const rest = leaderboard.slice(3);

    const podiumCols = [
      p2 ? { place: 2, medal: '🥈', p: p2 } : null,
      p1 ? { place: 1, medal: '🥇', p: p1 } : null,
      p3 ? { place: 3, medal: '🥉', p: p3 } : null
    ]
      .filter(Boolean)
      .map(
        (slot) => `
        <div class="bd-podium-col bd-place-${slot.place}">
          <div style="text-align:center">
            <div style="font-size:${slot.place === 1 ? '2.4rem' : '1.85rem'}">${slot.place === 1 ? '👑 ' : ''}${slot.medal}</div>
            <div style="font-family:'Syne',sans-serif;font-size:${slot.place === 1 ? '1.4rem' : '1.12rem'};font-weight:800;margin-top:4px">
              ${escapeHtml(slot.p.name)}
            </div>
          </div>
          <div class="bd-podium-box">
            <div style="width:16px;height:16px;border-radius:50%;background:${escapeHtml(slot.p.color)};margin-bottom:8px"></div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:1.35rem;font-weight:800;color:var(--accent-amber)">
              ${slot.p.score} pts
            </div>
            <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:4px">
              ${slot.p.solved} pista${slot.p.solved === 1 ? '' : 's'} · #${slot.place}
            </div>
          </div>
        </div>
      `
      )
      .join('');

    const awardsHtml = (bd.awards || [])
      .map(
        (a) => `
        <div style="padding:12px 16px;border-radius:14px;background:var(--bg-elevated);border:1px solid var(--line-strong);display:flex;align-items:center;gap:12px;text-align:left">
          <span style="font-size:1.5rem">${escapeHtml(a.icon)}</span>
          <div>
            <div style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--accent-amber);font-weight:800">
              ${escapeHtml(a.title)}
            </div>
            <div style="font-weight:700">${escapeHtml(a.playerName)} <span style="color:var(--text-secondary);font-weight:500">· ${escapeHtml(a.detail)}</span></div>
          </div>
        </div>
      `
      )
      .join('');

    const restHtml =
      rest.length > 0
        ? `
        <div style="display:flex;flex-direction:column;gap:8px;max-width:740px;width:100%">
          ${rest
            .map(
              (p) => `
            <div style="display:flex;align-items:center;gap:14px;padding:10px 16px;background:var(--bg-elevated);border-radius:12px">
              <strong style="font-family:'JetBrains Mono',monospace;color:var(--text-muted)">#${p.rank}</strong>
              <span class="player-dot" style="background:${escapeHtml(p.color)}"></span>
              <strong style="flex:1;text-align:left">${escapeHtml(p.name)}</strong>
              <span style="font-family:'JetBrains Mono',monospace;color:var(--accent-amber);font-weight:800">${p.score} pts</span>
            </div>
          `
            )
            .join('')}
        </div>
      `
        : '';

    containerEl.innerHTML = `
      <div class="bd-tv-root">
        <div class="bd-reveal-stage" style="align-items:center;text-align:center;justify-content:space-between">
          <div>
            <div style="font-size:0.9rem;text-transform:uppercase;letter-spacing:0.12em;color:var(--accent-amber);font-weight:800">
              Podio Final · Desbloquea la Pista
            </div>
            <h2 style="font-family:'Syne',sans-serif;font-size:2.3rem;font-weight:800;margin-top:6px">
              ${p1 ? `¡${escapeHtml(p1.name)} domina la consola!` : '¡Partida finalizada!'}
            </h2>
          </div>

          <div class="bd-podium-stage">${podiumCols}</div>
          ${awardsHtml ? `<div style="display:flex;flex-wrap:wrap;gap:12px;justify-content:center">${awardsHtml}</div>` : ''}
          ${restHtml}

          <button type="button" class="btn btn-primary btn-lg" id="bd-btn-back-lobby">
            Volver al Lobby (Elegir juego)
          </button>
        </div>
      </div>
    `;
  }

  function bindButtons() {
    if (!containerEl) return;

    const unlockBtn = containerEl.querySelector('#bd-btn-unlock');
    if (unlockBtn && root.BandleAudio) {
      unlockBtn.addEventListener('click', () => {
        root.BandleAudio.unlock().then((ok) => {
          if (ok) {
            needsAudioUnlock = false;
            unlockBtn.classList.add('hidden');
          }
        });
      });
    }

    const muteBtn = containerEl.querySelector('#bd-btn-mute');
    if (muteBtn && root.BandleAudio) {
      muteBtn.addEventListener('click', () => {
        root.BandleAudio.setMuted(!root.BandleAudio.isMuted());
        muteBtn.textContent = root.BandleAudio.isMuted() ? '🔇 Silencio' : '🔊 Sonido';
      });
    }

    const nextBtn = containerEl.querySelector('#bd-btn-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (root.BandleAudio) root.BandleAudio.unlock();
        if (sendActionFn) sendActionFn({ type: 'BD_NEXT' });
      });
    }

    const skipSongBtn = containerEl.querySelector('#bd-btn-skip-song');
    if (skipSongBtn) {
      skipSongBtn.addEventListener('click', () => {
        if (root.BandleAudio) {
          root.BandleAudio.unlock();
          root.BandleAudio.stop();
        }
        if (sendActionFn) sendActionFn({ type: 'BD_SKIP_SONG' });
      });
    }

    const lobbyBtn = containerEl.querySelector('#bd-btn-back-lobby');
    if (lobbyBtn) {
      lobbyBtn.addEventListener('click', () => {
        if (sendActionFn) sendActionFn({ type: 'RESET_LOBBY' });
      });
    }
  }

  function init(opts) {
    ensureStyles();
    containerEl = opts.container;
    sendActionFn = opts.sendAction;
  }

  function render(state) {
    ensureStyles();
    if (!containerEl || !state || !state.bandle) return;
    const bd = state.bandle;
    if (bd.serverNow) {
      clockOffset = bd.serverNow - Date.now();
    }

    if (state.phase === 'BD_PODIUM' || !bd.audio) {
      lastStageKey = '';
      lastTrackToken = '';
      readySentToken = '';
      loadingProgress = { loaded: 0, total: 0 };
      if (root.BandleAudio) {
        root.BandleAudio.stop();
      }
    } else {
      const trackToken = (bd.audio && bd.audio.trackToken) || '';
      if (trackToken !== lastTrackToken) {
        if (root.BandleAudio) {
          root.BandleAudio.stop();
        }
        lastTrackToken = trackToken;
        readySentToken = '';
        loadingProgress = { loaded: 0, total: 0 };
        audioStatusMsg =
          bd.audio.mode === 'stems'
            ? 'Descargando pistas multipista sincronizadas...'
            : 'Descargando pista de audio...';
      }

      const key = `${state.phase}:${bd.round}:${bd.stage}:${trackToken}`;
      if (key !== lastStageKey) {
        lastStageKey = key;
        syncAudio(state, bd);
      }
    }

    if (state.phase === 'BD_LOADING') {
      renderLoading(state, bd);
    } else if (state.phase === 'BD_PLAYING') {
      renderPlaying(state, bd);
    } else if (state.phase === 'BD_REVEAL') {
      renderReveal(bd);
    } else if (state.phase === 'BD_PODIUM') {
      renderPodium(bd);
    }

    bindButtons();
  }

  function teardown() {
    stopLoops();
    lastStageKey = '';
    lastTrackToken = '';
    readySentToken = '';
    loadingProgress = { loaded: 0, total: 0 };
    needsAudioUnlock = false;
    if (root.BandleAudio) {
      root.BandleAudio.stop();
    }
    if (containerEl) {
      containerEl.innerHTML = '';
    }
  }

  root.BandleTV = {
    init,
    render,
    teardown
  };
})(typeof window !== 'undefined' ? window : globalThis);
