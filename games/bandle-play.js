/**
 * Desbloquea la Pista (estilo Bandle / Multitrack Progresivo) — Mobile Touch Controller
 */
(function (root) {
  'use strict';

  const STYLES_ID = 'bandle-play-styles';
  const STYLES_CSS = `
    .bdm-root {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .bdm-stage-banner {
      background: var(--bg-surface);
      border: 1px solid var(--line-strong);
      border-radius: 16px;
      padding: 15px 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .bdm-stage-pill {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.78rem;
      font-weight: 800;
      color: var(--accent-amber);
      text-transform: uppercase;
    }

    .bdm-points-pill {
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(245, 158, 11, 0.16);
      color: var(--accent-amber);
      font-family: 'JetBrains Mono', monospace;
      font-weight: 800;
      font-size: 0.92rem;
      flex-shrink: 0;
    }

    .bdm-lock-banner {
      padding: 12px 14px;
      border-radius: 12px;
      background: rgba(239, 68, 68, 0.16);
      border: 1px solid rgba(239, 68, 68, 0.45);
      color: #fca5a5;
      font-size: 0.86rem;
      font-weight: 700;
      text-align: center;
    }

    .bdm-search-wrap {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .bdm-search-row {
      display: flex;
      gap: 8px;
    }

    .bdm-suggestions {
      display: flex;
      flex-direction: column;
      gap: 7px;
      max-height: 300px;
      overflow-y: auto;
    }

    .bdm-suggestion-btn {
      appearance: none;
      text-align: left;
      width: 100%;
      padding: 12px 14px;
      background: var(--bg-elevated);
      border: 1px solid var(--line-strong);
      border-radius: 12px;
      color: var(--text-primary);
      font-family: inherit;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .bdm-suggestion-btn:active:not(:disabled) {
      transform: scale(0.985);
      background: var(--bg-card);
    }

    .bdm-suggestion-btn:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }
  `;

  let containerEl = null;
  let sendActionFn = null;
  let showErrorFn = null;

  const catalogCache = {};
  let activeRoundKey = null;
  let activeTotalStages = 7;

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

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function ensureCatalog(mode) {
    if (catalogCache[mode]) return catalogCache[mode];
    try {
      const res = await fetch(`/api/bandle/catalog?mode=${encodeURIComponent(mode)}`);
      const data = await res.json();
      if (data && Array.isArray(data.tracks)) {
        catalogCache[mode] = data.tracks;
        return data.tracks;
      }
    } catch (_err) {}
    return [];
  }

  function filterSuggestions(tracks, queryText) {
    const q = normalizeText(queryText);
    if (!q) return tracks.slice(0, 8);
    const tokens = q.split(' ').filter(Boolean);
    const scored = [];
    for (const t of tracks) {
      const titleN = normalizeText(t.title);
      const artistN = normalizeText(t.artist);
      const full = `${titleN} ${artistN}`;
      if (!tokens.every((tok) => full.includes(tok))) continue;
      let score = 0;
      if (titleN.startsWith(q)) score += 10;
      if (titleN.includes(q)) score += 6;
      if (artistN.startsWith(q)) score += 4;
      scored.push({ t, score });
    }
    scored.sort((a, b) => b.score - a.score || a.t.title.localeCompare(b.t.title));
    return scored.slice(0, 8).map((x) => x.t);
  }

  function renderSuggestionsList(tracks, queryText, locked) {
    const listEl = containerEl && containerEl.querySelector('#bdm-suggestions');
    if (!listEl) return;

    const matches = filterSuggestions(tracks, queryText);
    if (matches.length === 0) {
      listEl.innerHTML = `<div style="font-size:0.86rem;color:var(--text-muted);text-align:center;padding:12px">No hay coincidencias. Sigue escribiendo o prueba con el artista.</div>`;
      return;
    }

    listEl.innerHTML = matches
      .map(
        (m) => `
        <button
          type="button"
          class="bdm-suggestion-btn"
          data-track-id="${escapeHtml(m.id)}"
          data-track-title="${escapeHtml(m.title)}"
          ${locked ? 'disabled' : ''}
        >
          <div style="min-width:0;flex:1">
            <div style="font-weight:700;font-size:0.94rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(m.title)}</div>
            <div style="font-size:0.78rem;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(m.artist)}</div>
          </div>
          <span style="font-family:'JetBrains Mono',monospace;font-size:0.76rem;color:var(--accent-amber)">Elegir →</span>
        </button>
      `
      )
      .join('');

    listEl.querySelectorAll('.bdm-suggestion-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        submitGuess(btn.dataset.trackId, btn.dataset.trackTitle);
      });
    });
  }

  async function submitGuess(trackId, text) {
    const res = await sendActionFn({
      type: 'BD_GUESS',
      trackId: trackId || null,
      text: text || ''
    });
    if (res && res.ok && res.correct === false && showErrorFn) {
      const stageNum = res.lockedStage || 1;
      showErrorFn(
        stageNum < activeTotalStages
          ? `❌ No es esa. Desbloqueado en Etapa ${stageNum + 1}.`
          : '❌ No es esa. Espera la revelación.'
      );
    }
  }

  function getStageMeta(bd) {
    const list = bd.stagesMeta || [];
    return list.find((s) => s.stage === bd.stage) || { icon: '🎵', label: 'Capa', points: bd.stagePoints || 100 };
  }

  function renderPlaying(state, bd, me) {
    const myProg = bd.myProgress || {};
    const stMeta = getStageMeta(bd);
    activeTotalStages = (bd.stagesMeta && bd.stagesMeta.length) || bd.totalStages || 7;

    if (myProg.solved) {
      activeRoundKey = null;
      containerEl.innerHTML = `
        <div class="bdm-root">
          <div class="card-panel" style="text-align:center;border-color:rgba(16,185,129,0.6);background:rgba(16,185,129,0.12)">
            <div style="font-size:2.8rem">🔒</div>
            <h2 style="font-family:'Syne',sans-serif;font-size:1.45rem;color:#34d399">
              ¡Desbloqueado en Etapa ${myProg.solvedStage}!
            </h2>
            <p style="font-family:'JetBrains Mono',monospace;font-size:1.25rem;font-weight:800;color:var(--accent-amber)">
              +${myProg.pointsEarned} PTS
            </p>
            <p style="color:var(--text-secondary);font-size:0.88rem">
              Esperando a que los demás completen o avance el reloj en la TV.
            </p>
          </div>
        </div>
      `;
      return;
    }

    const roundKey = `${bd.round}:${bd.catalogMode}`;
    const locked = Boolean(myProg.lockedThisStage);
    const passed = Boolean(myProg.passedThisStage);

    // Anti-wipe preservation: update headers, lock banner, and pass state IN PLACE!
    if (activeRoundKey === roundKey && containerEl.querySelector('#bdm-search-input')) {
      const badgeEl = containerEl.querySelector('#bdm-stage-badge');
      const titleEl = containerEl.querySelector('#bdm-stage-title');
      const ptsEl = containerEl.querySelector('#bdm-stage-points');
      const lockEl = containerEl.querySelector('#bdm-lock-banner');
      const inputEl = containerEl.querySelector('#bdm-search-input');
      const sendBtn = containerEl.querySelector('#bdm-btn-send-text');
      const passBtn = containerEl.querySelector('#bdm-btn-pass');

      if (badgeEl) badgeEl.textContent = `Ronda ${bd.round}/${bd.totalRounds} · Etapa ${bd.stage}/${activeTotalStages}`;
      if (titleEl) titleEl.textContent = `${stMeta.icon} ${stMeta.label}`;
      if (ptsEl) ptsEl.textContent = `${bd.stagePoints} PTS`;
      if (lockEl) {
        lockEl.classList.toggle('hidden', !locked);
        if (locked) {
          lockEl.textContent =
            bd.stage < activeTotalStages
              ? `❌ Fallaste en Etapa ${bd.stage}. Podrás intentar de nuevo en la Etapa ${bd.stage + 1}.`
              : `❌ Fallaste en la última etapa. Espera la revelación.`;
        }
      }
      if (inputEl) inputEl.disabled = locked;
      if (sendBtn) sendBtn.disabled = locked;
      if (passBtn) {
        passBtn.disabled = passed;
        passBtn.textContent = passed
          ? `✓ Pasaste (${bd.passedCount || 0}/${bd.eligibleCount || 0})`
          : `⏭ Pasar / Siguiente capa (${bd.passedCount || 0}/${bd.eligibleCount || 0})`;
      }

      const tracks = catalogCache[bd.catalogMode] || [];
      renderSuggestionsList(tracks, inputEl ? inputEl.value : '', locked);
      return;
    }

    activeRoundKey = roundKey;
    containerEl.innerHTML = `
      <div class="bdm-root">
        <div class="bdm-stage-banner">
          <div>
            <div class="bdm-stage-pill" id="bdm-stage-badge">Ronda ${bd.round}/${bd.totalRounds} · Etapa ${bd.stage}/${activeTotalStages}</div>
            <div id="bdm-stage-title" style="font-family:'Syne',sans-serif;font-size:1.22rem;font-weight:800;margin-top:2px">
              ${escapeHtml(stMeta.icon)} ${escapeHtml(stMeta.label)}
            </div>
          </div>
          <div class="bdm-points-pill" id="bdm-stage-points">${bd.stagePoints} PTS</div>
        </div>

        <div class="bdm-lock-banner ${locked ? '' : 'hidden'}" id="bdm-lock-banner">
          ${
            bd.stage < activeTotalStages
              ? `❌ Fallaste en Etapa ${bd.stage}. Podrás intentar de nuevo en la Etapa ${bd.stage + 1}.`
              : `❌ Fallaste en la última etapa. Espera la revelación.`
          }
        </div>

        <div class="card-panel">
          <div class="field-label">Busca la canción o artista</div>
          <div class="bdm-search-wrap">
            <div class="bdm-search-row">
              <input
                type="search"
                id="bdm-search-input"
                class="text-input"
                placeholder="Ej. Bohemian Rhapsody..."
                autocomplete="off"
                ${locked ? 'disabled' : ''}
              />
              <button type="button" class="btn btn-primary" id="bdm-btn-send-text" style="width:auto;padding:0 16px" ${locked ? 'disabled' : ''}>
                Enviar
              </button>
            </div>
            <div class="bdm-suggestions" id="bdm-suggestions">
              <div style="font-size:0.84rem;color:var(--text-muted);text-align:center;padding:8px">Cargando catálogo...</div>
            </div>
          </div>
        </div>

        <button type="button" class="btn" id="bdm-btn-pass" ${passed ? 'disabled' : ''}>
          ${
            passed
              ? `✓ Pasaste (${bd.passedCount || 0}/${bd.eligibleCount || 0})`
              : `⏭ Pasar / Siguiente capa (${bd.passedCount || 0}/${bd.eligibleCount || 0})`
          }
        </button>
      </div>
    `;

    const inputEl = containerEl.querySelector('#bdm-search-input');
    const sendBtn = containerEl.querySelector('#bdm-btn-send-text');
    const passBtn = containerEl.querySelector('#bdm-btn-pass');

    ensureCatalog(bd.catalogMode).then((tracks) => {
      if (activeRoundKey === roundKey) {
        renderSuggestionsList(tracks, inputEl.value, locked);
      }
    });

    inputEl.addEventListener('input', () => {
      const tracks = catalogCache[bd.catalogMode] || [];
      renderSuggestionsList(tracks, inputEl.value, inputEl.disabled);
    });

    inputEl.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        const tracks = catalogCache[bd.catalogMode] || [];
        const matches = filterSuggestions(tracks, inputEl.value);
        if (matches.length === 1) {
          submitGuess(matches[0].id, matches[0].title);
        } else if (inputEl.value.trim()) {
          submitGuess(null, inputEl.value.trim());
        }
      }
    });

    sendBtn.addEventListener('click', () => {
      const val = inputEl.value.trim();
      if (!val) {
        if (showErrorFn) showErrorFn('Escribe o selecciona una canción');
        return;
      }
      const tracks = catalogCache[bd.catalogMode] || [];
      const exact = tracks.find((t) => normalizeText(t.title) === normalizeText(val));
      submitGuess(exact ? exact.id : null, val);
    });

    passBtn.addEventListener('click', () => {
      sendActionFn({ type: 'BD_PASS' });
    });
  }

  function renderReveal(bd, me) {
    activeRoundKey = null;
    const track = bd.track || {};
    const myProg = bd.myProgress || {};
    const first = bd.firstSolver;

    containerEl.innerHTML = `
      <div class="bdm-root">
        <div class="card-panel" style="text-align:center">
          <div style="font-size:0.78rem;font-weight:800;color:#34d399;text-transform:uppercase;letter-spacing:0.08em">
            🔥 Canción revelada · Ronda ${bd.round}/${bd.totalRounds}
          </div>
          <h2 style="font-family:'Syne',sans-serif;font-size:1.5rem">${escapeHtml(track.title || '')}</h2>
          <p style="color:var(--text-secondary);font-weight:600">${escapeHtml(track.artist || '')} · ${track.year || ''}</p>
          <div style="padding:12px;border-radius:12px;background:var(--bg-elevated);margin-top:4px">
            ${
              myProg.solved
                ? `<strong style="color:#34d399">🔒 Adivinaste en Etapa ${myProg.solvedStage}: +${myProg.pointsEarned} pts</strong>`
                : `<strong style="color:#f87171">No sumaste puntos en esta ronda</strong>`
            }
          </div>
          ${
            first
              ? `<div style="font-size:0.86rem;color:var(--accent-amber);font-weight:700">⚡ Primero en acertar: ${escapeHtml(first.playerName)}</div>`
              : ''
          }
          <div style="font-family:'JetBrains Mono',monospace;font-size:1.05rem;font-weight:800;padding-top:8px;border-top:1px solid var(--line-subtle)">
            Total acumulado: ${me.bandleScore || 0} pts
          </div>
        </div>
      </div>
    `;
  }

  function renderPodium(bd, me) {
    activeRoundKey = null;
    const leaderboard = bd.leaderboard || [];
    const winner = leaderboard[0];
    const myRank = leaderboard.find((r) => r.id === me.id);
    const medal =
      myRank && myRank.rank === 1
        ? '🥇'
        : myRank && myRank.rank === 2
          ? '🥈'
          : myRank && myRank.rank === 3
            ? '🥉'
            : '🎧';

    containerEl.innerHTML = `
      <div class="bdm-root">
        <div class="card-panel" style="text-align:center;padding:26px 18px">
          <div style="font-size:2.8rem">${medal}</div>
          <h2 style="font-family:'Syne',sans-serif;font-size:1.55rem;color:var(--accent-amber)">
            ${winner && winner.id === me.id ? '¡Eres el campeón!' : `¡Ganó ${escapeHtml(winner ? winner.name : 'el campeón')}!`}
          </h2>
          <p style="color:var(--text-secondary)">
            Quedaste <strong>#${myRank ? myRank.rank : '-'}</strong> con <strong>${me.bandleScore || 0} puntos</strong>.
          </p>
          <button type="button" class="btn btn-primary" id="bdm-btn-back-lobby" style="margin-top:8px">
            Volver al Lobby
          </button>
        </div>
      </div>
    `;

    const backBtn = containerEl.querySelector('#bdm-btn-back-lobby');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        sendActionFn({ type: 'RESET_LOBBY' });
      });
    }
  }

  function init(opts) {
    ensureStyles();
    containerEl = opts.container;
    sendActionFn = opts.sendAction;
    showErrorFn = opts.showError;
  }

  function render(state, me) {
    ensureStyles();
    if (!containerEl || !state || !state.bandle || !me) return;
    const bd = state.bandle;

    if (state.phase === 'BD_PLAYING') {
      renderPlaying(state, bd, me);
    } else if (state.phase === 'BD_REVEAL') {
      renderReveal(bd, me);
    } else if (state.phase === 'BD_PODIUM') {
      renderPodium(bd, me);
    }
  }

  function teardown() {
    activeRoundKey = null;
    if (containerEl) {
      containerEl.innerHTML = '';
    }
  }

  root.BandlePlay = {
    init,
    render,
    teardown
  };
})(typeof window !== 'undefined' ? window : globalThis);
