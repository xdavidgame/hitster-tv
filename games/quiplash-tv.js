/**
 * Completa la Frase (estilo Quiplash) — TV Stage Renderer
 */
(function (root) {
  'use strict';

  const STYLES_ID = 'quiplash-tv-styles';
  const STYLES_CSS = `
    .qp-tv-root {
      display: flex;
      flex-direction: column;
      gap: 22px;
      flex: 1;
    }

    .qp-top-bar {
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

    .qp-round-badges {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .qp-badge {
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 0.82rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      background: var(--bg-elevated);
      border: 1px solid var(--line-strong);
      color: var(--text-secondary);
    }

    .qp-badge-amber {
      background: rgba(245, 158, 11, 0.16);
      border-color: rgba(245, 158, 11, 0.45);
      color: var(--accent-amber);
    }

    .qp-badge-coral {
      background: rgba(239, 68, 68, 0.16);
      border-color: rgba(239, 68, 68, 0.45);
      color: #f87171;
    }

    .qp-badge-cyan {
      background: rgba(6, 182, 212, 0.16);
      border-color: rgba(6, 182, 212, 0.45);
      color: #22d3ee;
    }

    .qp-phase-headline {
      font-family: 'Syne', sans-serif;
      font-size: 1.75rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      margin-top: 4px;
    }

    .qp-timer-cluster {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-left: auto;
    }

    .qp-clock {
      font-family: 'JetBrains Mono', monospace;
      font-size: 2.3rem;
      font-weight: 800;
      color: var(--accent-amber);
      min-width: 78px;
      text-align: right;
      line-height: 1;
    }

    .qp-clock.urgent {
      color: var(--accent-coral);
      animation: qpPulse 0.7s ease-in-out infinite alternate;
    }

    @keyframes qpPulse {
      from { transform: scale(1); }
      to { transform: scale(1.08); }
    }

    .qp-timer-track {
      width: 100%;
      height: 7px;
      background: var(--bg-elevated);
      border-radius: 999px;
      overflow: hidden;
    }

    .qp-timer-fill {
      height: 100%;
      background: var(--accent-amber);
      transition: width 0.25s linear, background 0.25s ease;
    }

    .qp-timer-fill.urgent {
      background: var(--accent-coral);
    }

    .qp-stage-card {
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

    /* Writing Phase Avatars Grid */
    .qp-writing-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
      gap: 14px;
    }

    .qp-writer-card {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 16px 18px;
      background: var(--bg-elevated);
      border: 1.5px solid var(--line-subtle);
      border-radius: 16px;
      transition: transform 0.2s ease, background 0.2s ease, border-color 0.2s ease;
    }

    .qp-writer-card.is-done {
      background: rgba(16, 185, 129, 0.14);
      border-color: rgba(16, 185, 129, 0.55);
      transform: translateY(-2px);
    }

    .qp-writer-avatar {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 1.15rem;
      color: #0e1015;
      flex-shrink: 0;
    }

    .qp-writer-name {
      font-weight: 700;
      font-size: 1.02rem;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .qp-writer-state {
      font-size: 0.82rem;
      color: var(--text-muted);
      font-weight: 600;
      margin-top: 2px;
    }

    .qp-writer-card.is-done .qp-writer-state {
      color: #34d399;
    }

    /* Prompt Hero */
    .qp-prompt-hero {
      background: var(--bg-elevated);
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-lg);
      padding: 28px 32px;
      text-align: center;
    }

    .qp-prompt-eyebrow {
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: var(--accent-amber);
      font-weight: 800;
      margin-bottom: 10px;
    }

    .qp-prompt-text {
      font-family: 'Syne', sans-serif;
      font-size: 2.15rem;
      font-weight: 800;
      line-height: 1.2;
      letter-spacing: -0.02em;
      color: var(--text-primary);
    }

    /* Duels 1v1 */
    .qp-duel-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      flex: 1;
      align-items: stretch;
    }

    .qp-answer-card {
      background: var(--bg-elevated);
      border: 2px solid var(--line-strong);
      border-radius: 20px;
      padding: 28px 26px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 18px;
      position: relative;
      overflow: hidden;
      transition: transform 0.25s ease, border-color 0.25s ease, background 0.25s ease;
    }

    .qp-answer-card.is-winner {
      border-color: var(--accent-emerald);
      background: rgba(16, 185, 129, 0.11);
      transform: translateY(-3px);
    }

    .qp-answer-card.is-quiplash {
      border-color: var(--accent-amber);
      background: rgba(245, 158, 11, 0.13);
    }

    .qp-option-tag {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 6px 14px;
      border-radius: 10px;
      background: var(--bg-card);
      font-family: 'JetBrains Mono', monospace;
      font-weight: 800;
      font-size: 0.92rem;
      color: var(--accent-amber);
      align-self: flex-start;
    }

    .qp-answer-quote {
      font-size: 1.75rem;
      font-weight: 800;
      line-height: 1.3;
      color: var(--text-primary);
      word-break: break-word;
    }

    .qp-reveal-bar-wrap {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding-top: 14px;
      border-top: 1px solid var(--line-subtle);
    }

    .qp-pct-bar {
      width: 100%;
      height: 12px;
      background: var(--bg-deep);
      border-radius: 999px;
      overflow: hidden;
    }

    .qp-pct-fill {
      height: 100%;
      background: var(--accent-amber);
      border-radius: 999px;
      transition: width 0.55s cubic-bezier(0.2, 0.9, 0.2, 1);
    }

    .qp-answer-card.is-winner .qp-pct-fill {
      background: var(--accent-emerald);
    }

    .qp-author-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .qp-author-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 800;
      font-size: 1.02rem;
    }

    .qp-points-pop {
      font-family: 'JetBrains Mono', monospace;
      font-weight: 800;
      font-size: 1.15rem;
      color: var(--accent-amber);
    }

    .qp-quiplash-banner {
      padding: 14px 22px;
      border-radius: 14px;
      background: rgba(245, 158, 11, 0.18);
      border: 2px solid var(--accent-amber);
      color: var(--accent-amber);
      font-family: 'Syne', sans-serif;
      font-size: 1.4rem;
      font-weight: 800;
      text-align: center;
      animation: qpPop 0.35s cubic-bezier(0.2, 0.9, 0.2, 1);
    }

    @keyframes qpPop {
      from { transform: scale(0.92); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }

    .qp-voters-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .qp-voter-tag {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: 999px;
      background: var(--bg-deep);
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--text-secondary);
    }

    /* Final Round Grid */
    .qp-final-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
      gap: 16px;
    }

    .qp-final-card {
      background: var(--bg-elevated);
      border: 1.5px solid var(--line-strong);
      border-radius: 16px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 14px;
    }

    .qp-final-card.top-entry {
      border-color: var(--accent-amber);
      background: rgba(245, 158, 11, 0.11);
    }

    .qp-final-quote {
      font-size: 1.22rem;
      font-weight: 700;
      line-height: 1.35;
      word-break: break-word;
    }

    /* Leaderboard & Podium */
    .qp-score-list {
      display: flex;
      flex-direction: column;
      gap: 10px;
      max-width: 820px;
      width: 100%;
      margin: 0 auto;
    }

    .qp-score-row {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 14px 20px;
      background: var(--bg-elevated);
      border: 1px solid var(--line-subtle);
      border-radius: 14px;
    }

    .qp-rank-num {
      font-family: 'JetBrains Mono', monospace;
      font-size: 1.25rem;
      font-weight: 800;
      color: var(--text-muted);
      min-width: 34px;
    }

    .qp-podium-stage {
      display: flex;
      align-items: flex-end;
      justify-content: center;
      gap: 20px;
      min-height: 290px;
      padding: 24px 12px 0;
    }

    .qp-podium-col {
      width: 220px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      animation: qpRise 0.55s cubic-bezier(0.2, 0.9, 0.2, 1) both;
    }

    .qp-podium-col.place-1 { animation-delay: 0.28s; }
    .qp-podium-col.place-2 { animation-delay: 0.14s; }
    .qp-podium-col.place-3 { animation-delay: 0.04s; }

    @keyframes qpRise {
      from { transform: translateY(28px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }

    .qp-podium-box {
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

    .place-1 .qp-podium-box {
      height: 190px;
      border-color: var(--accent-amber);
      background: rgba(245, 158, 11, 0.16);
    }

    .place-2 .qp-podium-box {
      height: 145px;
      border-color: #cbd5e1;
      background: rgba(203, 213, 225, 0.1);
    }

    .place-3 .qp-podium-box {
      height: 118px;
      border-color: #d97706;
      background: rgba(217, 119, 6, 0.12);
    }

    .qp-awards-row {
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      justify-content: center;
    }

    .qp-award-pill {
      padding: 12px 18px;
      border-radius: 14px;
      background: var(--bg-elevated);
      border: 1px solid var(--line-strong);
      display: flex;
      align-items: center;
      gap: 12px;
      text-align: left;
    }

    @media (max-width: 900px) {
      .qp-duel-grid {
        grid-template-columns: 1fr;
      }
      .qp-podium-stage {
        flex-direction: column;
        align-items: center;
      }
      .qp-podium-col {
        width: 100%;
        max-width: 340px;
      }
      .place-1 .qp-podium-box,
      .place-2 .qp-podium-box,
      .place-3 .qp-podium-box {
        height: auto;
      }
    }
  `;

  let containerEl = null;
  let sendActionFn = null;
  let timerHandle = null;
  let clockOffset = 0;
  let activeDeadline = null;
  let activeDurationMs = 1;
  let lastTickSecond = -1;
  let lastTransitionKey = '';
  let lastDoneCount = -1;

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

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function startSyncedCountdown(deadline, totalSeconds, enableTickSfx) {
    stopTimer();
    activeDeadline = deadline || null;
    activeDurationMs = Math.max(1000, (totalSeconds || 20) * 1000);
    lastTickSecond = -1;

    if (!activeDeadline) return;

    const update = () => {
      if (!containerEl || !activeDeadline) return;
      const clockEl = containerEl.querySelector('#qp-clock');
      const fillEl = containerEl.querySelector('#qp-timer-fill');
      if (!clockEl) return;

      const serverNowEst = Date.now() + clockOffset;
      const remMs = Math.max(0, activeDeadline - serverNowEst);
      const secs = Math.ceil(remMs / 1000);

      clockEl.textContent = `${secs}s`;
      const urgent = secs <= 10 && secs > 0;
      clockEl.classList.toggle('urgent', urgent);

      if (fillEl) {
        const pct = Math.max(0, Math.min(100, (remMs / activeDurationMs) * 100));
        fillEl.style.width = `${pct}%`;
        fillEl.classList.toggle('urgent', urgent);
      }

      if (enableTickSfx && secs !== lastTickSecond) {
        lastTickSecond = secs;
        if (secs > 0 && secs <= 10 && root.PartySFX) {
          root.PartySFX.tick(secs <= 5);
        }
      }

      if (remMs <= 0) {
        stopTimer();
      }
    };

    update();
    timerHandle = setInterval(update, 200);
  }

  function handleTransitionSfx(state, qp) {
    const sfx = root.PartySFX;
    if (!sfx) return;

    const duelId = qp.currentDuel ? qp.currentDuel.id : '';
    const key = `${state.phase}:${qp.round}:${qp.duelIndex || 0}:${duelId}`;

    if (state.phase === 'QP_WRITING' || state.phase === 'QP_FINAL_WRITING') {
      const doneCount = (qp.writingStatus || []).filter((w) => w.done).length;
      if (key === lastTransitionKey && doneCount > lastDoneCount) {
        sfx.playerDone();
      }
      lastDoneCount = doneCount;
    } else {
      lastDoneCount = -1;
    }

    if (key !== lastTransitionKey) {
      lastTransitionKey = key;
      if (state.phase === 'QP_DUEL_VOTE') {
        sfx.duelStart();
      } else if (state.phase === 'QP_DUEL_REVEAL') {
        if (qp.currentDuel && qp.currentDuel.result && qp.currentDuel.result.quiplashWinner) {
          sfx.quiplashBonus();
        } else {
          sfx.voteReveal();
        }
      } else if (state.phase === 'QP_FINAL_REVEAL') {
        sfx.voteReveal();
      } else if (state.phase === 'QP_PODIUM') {
        sfx.victoryFanfare();
      }
    }
  }

  function renderTopBar(title, badgesHtml, showClock, allowSkip, skipLabel) {
    const sfxMuted = root.PartySFX ? root.PartySFX.isMuted() : false;
    return `
      <div class="qp-top-bar">
        <div>
          <div class="qp-round-badges">${badgesHtml}</div>
          <h2 class="qp-phase-headline">${title}</h2>
        </div>

        <div class="qp-timer-cluster">
          <button type="button" class="btn" id="qp-btn-mute-sfx" title="Activar o silenciar efectos">
            ${sfxMuted ? '🔇 SFX Off' : '🔊 SFX On'}
          </button>
          ${
            allowSkip
              ? `<button type="button" class="btn" id="qp-btn-advance">${escapeHtml(skipLabel || 'Saltar tiempo')}</button>`
              : ''
          }
          ${showClock ? `<div class="qp-clock" id="qp-clock">--s</div>` : ''}
        </div>
        ${
          showClock
            ? `<div class="qp-timer-track"><div class="qp-timer-fill" id="qp-timer-fill" style="width:100%"></div></div>`
            : ''
        }
      </div>
    `;
  }

  function renderWriting(state, qp) {
    const isFinal = state.phase === 'QP_FINAL_WRITING';
    const multBadge =
      qp.multiplier === 2
        ? '<span class="qp-badge qp-badge-coral">Puntos Dobles ×2</span>'
        : isFinal
          ? '<span class="qp-badge qp-badge-cyan">Ronda Final · Todos contra todos</span>'
          : '<span class="qp-badge qp-badge-amber">Ronda 1</span>';

    const statusList = qp.writingStatus || [];
    const doneCount = statusList.filter((w) => w.done).length;

    const top = renderTopBar(
      isFinal ? '¡Todos escriben la última respuesta!' : '¡Completa tus 2 frases en el móvil!',
      `${multBadge}<span class="qp-badge">${doneCount}/${statusList.length} listos</span>`,
      true,
      true,
      'Cerrar tiempo →'
    );

    const promptBanner = isFinal
      ? `
        <div class="qp-prompt-hero">
          <div class="qp-prompt-eyebrow">Frase Final Única</div>
          <div class="qp-prompt-text">${escapeHtml(qp.finalPrompt || '')}</div>
        </div>
      `
      : '';

    const cardsHtml = statusList
      .map((w) => {
        const initial = escapeHtml((w.name || '?').charAt(0).toUpperCase());
        const statusTxt = w.done
          ? '✓ ¡Listo!'
          : `Escribiendo... (${w.submittedCount}/${w.totalCount})`;
        return `
          <div class="qp-writer-card ${w.done ? 'is-done' : ''}">
            <div class="qp-writer-avatar" style="background:${escapeHtml(w.color)}">${initial}</div>
            <div style="min-width:0;flex:1">
              <div class="qp-writer-name">${escapeHtml(w.name)}</div>
              <div class="qp-writer-state">${statusTxt}</div>
            </div>
          </div>
        `;
      })
      .join('');

    containerEl.innerHTML = `
      <div class="qp-tv-root">
        ${top}
        <div class="qp-stage-card">
          ${promptBanner}
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-weight:700;color:var(--text-secondary)">Estado de los jugadores</span>
            <span style="font-size:0.86rem;color:var(--text-muted)">Avanza automáticamente al terminar todos</span>
          </div>
          <div class="qp-writing-grid">${cardsHtml}</div>
        </div>
      </div>
    `;

    startSyncedCountdown(qp.deadline, 60, true);
  }

  function renderDuel(state, qp) {
    const isReveal = state.phase === 'QP_DUEL_REVEAL';
    const duel = qp.currentDuel || {};
    const options = duel.options || [];
    const res = duel.result || {};
    const multBadge =
      qp.multiplier === 2
        ? '<span class="qp-badge qp-badge-coral">Ronda 2 · Puntos ×2</span>'
        : '<span class="qp-badge qp-badge-amber">Ronda 1</span>';
    const duelBadge = `<span class="qp-badge">Duelo ${(qp.duelIndex || 0) + 1} de ${qp.totalDuels || 1}</span>`;
    const votesCount = (duel.votedPlayerIds || []).length;

    const top = renderTopBar(
      isReveal ? 'Resultado del Duelo' : '¡Vota por la respuesta más graciosa!',
      `${multBadge}${duelBadge}<span class="qp-badge qp-badge-cyan">Votos: ${votesCount}/${duel.totalVoters || 0}</span>`,
      true,
      true,
      isReveal ? 'Siguiente Duelo →' : 'Cerrar votación →'
    );

    const quiplashBanner =
      isReveal && res.quiplashWinner
        ? `<div class="qp-quiplash-banner">⚡ ¡QUIPLASH UNÁNIME! +${res.quiplashBonusAwarded} PTS EXTRA ⚡</div>`
        : '';

    const cardsHtml = options
      .map((opt) => {
        const cls = isReveal
          ? opt.isQuiplash
            ? 'qp-answer-card is-quiplash'
            : opt.isWinner
              ? 'qp-answer-card is-winner'
              : 'qp-answer-card'
          : 'qp-answer-card';

        const revealFooter = isReveal
          ? `
            <div class="qp-reveal-bar-wrap">
              <div class="qp-pct-bar">
                <div class="qp-pct-fill" style="width:${opt.pct || 0}%"></div>
              </div>
              <div class="qp-author-row">
                <div class="qp-author-pill">
                  <span class="player-dot" style="background:${escapeHtml(opt.authorColor)}"></span>
                  <span>${escapeHtml(opt.authorName)}</span>
                </div>
                <div class="qp-points-pop">
                  ${opt.pct || 0}% (${opt.votes || 0}) · +${opt.points || 0} pts
                </div>
              </div>
              <div class="qp-voters-row">
                ${(opt.voters || [])
                  .map(
                    (v) => `
                  <span class="qp-voter-tag">
                    <span style="width:8px;height:8px;border-radius:50%;background:${escapeHtml(v.color)}"></span>
                    ${escapeHtml(v.name)}
                  </span>
                `
                  )
                  .join('')}
              </div>
            </div>
          `
          : `
            <div style="font-size:0.86rem;color:var(--text-muted);font-weight:600">
              Vota "${opt.key}" desde tu teléfono
            </div>
          `;

        return `
          <div class="${cls}">
            <span class="qp-option-tag">OPCIÓN ${escapeHtml(opt.key)}</span>
            <div class="qp-answer-quote">“${escapeHtml(opt.text)}”</div>
            ${revealFooter}
          </div>
        `;
      })
      .join('');

    containerEl.innerHTML = `
      <div class="qp-tv-root">
        ${top}
        <div class="qp-stage-card">
          <div class="qp-prompt-hero">
            <div class="qp-prompt-eyebrow">Completa la frase</div>
            <div class="qp-prompt-text">${escapeHtml(duel.prompt || '')}</div>
          </div>
          ${quiplashBanner}
          <div class="qp-duel-grid">${cardsHtml}</div>
        </div>
      </div>
    `;

    startSyncedCountdown(qp.deadline, isReveal ? 8 : 20, !isReveal);
  }

  function renderRoundScores(qp) {
    const nextRoundText =
      qp.round === 1
        ? 'Siguiente: Ronda 2 — ¡Todos los puntos valen el DOBLE (×2)!'
        : 'Siguiente: Ronda 3 Final — ¡Todos contra todos por Medallas!';

    const top = renderTopBar(
      `Marcador tras la Ronda ${qp.round}`,
      `<span class="qp-badge qp-badge-amber">${escapeHtml(nextRoundText)}</span>`,
      true,
      true,
      'Continuar ahora →'
    );

    const rowsHtml = (qp.leaderboard || [])
      .map(
        (p) => `
        <div class="qp-score-row">
          <span class="qp-rank-num">#${p.rank}</span>
          <span class="player-dot" style="background:${escapeHtml(p.color)};width:14px;height:14px"></span>
          <strong style="flex:1;font-size:1.12rem">${escapeHtml(p.name)}</strong>
          ${
            p.quiplashes > 0
              ? `<span class="qp-badge qp-badge-amber">⚡ ${p.quiplashes} Quiplash</span>`
              : ''
          }
          <span style="font-family:'JetBrains Mono',monospace;font-size:1.25rem;font-weight:800;color:var(--accent-amber)">
            ${p.score} pts
          </span>
        </div>
      `
      )
      .join('');

    containerEl.innerHTML = `
      <div class="qp-tv-root">
        ${top}
        <div class="qp-stage-card" style="justify-content:center">
          <div class="qp-score-list">${rowsHtml}</div>
        </div>
      </div>
    `;

    startSyncedCountdown(qp.deadline, 6, false);
  }

  function renderFinalVoteOrReveal(state, qp) {
    const isReveal = state.phase === 'QP_FINAL_REVEAL';
    const entries = isReveal ? qp.revealedEntries || [] : qp.entries || [];
    const votedCount = (qp.votedPlayerIds || []).length;

    const badges = isReveal
      ? '<span class="qp-badge qp-badge-amber">Resultados de la Gran Final</span>'
      : `<span class="qp-badge qp-badge-cyan">Ronda Final · Reparte tus ${qp.maxVotes || 3} medallas</span><span class="qp-badge">Votos: ${votedCount}/${qp.totalVoters || 0}</span>`;

    const top = renderTopBar(
      isReveal ? '¡Resultados de la Ronda Final!' : '¡Vota en tu móvil por tus favoritas!',
      badges,
      true,
      true,
      isReveal ? 'Ver Podio Final →' : 'Cerrar votación →'
    );

    const cardsHtml = entries
      .map((entry, idx) => {
        const isTop = isReveal && idx === 0 && entry.points > 0;
        const footer = isReveal
          ? `
            <div style="border-top:1px solid var(--line-subtle);padding-top:12px;display:flex;flex-direction:column;gap:8px">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <span class="qp-author-pill" style="font-size:0.95rem">
                  <span class="player-dot" style="background:${escapeHtml(entry.authorColor)}"></span>
                  <span>${escapeHtml(entry.authorName)}</span>
                </span>
                <span class="qp-points-pop">+${entry.points || 0} pts</span>
              </div>
              <div style="display:flex;gap:8px;font-size:0.86rem;color:var(--text-secondary)">
                ${entry.gold ? `<span>🥇 ${entry.gold}</span>` : ''}
                ${entry.silver ? `<span>🥈 ${entry.silver}</span>` : ''}
                ${entry.bronze ? `<span>🥉 ${entry.bronze}</span>` : ''}
                ${!entry.gold && !entry.silver && !entry.bronze ? '<span>Sin medallas</span>' : ''}
              </div>
            </div>
          `
          : `<span style="font-size:0.78rem;color:var(--text-muted);font-weight:700">Respuesta anónima #${idx + 1}</span>`;

        return `
          <div class="qp-final-card ${isTop ? 'top-entry' : ''}">
            <div class="qp-final-quote">“${escapeHtml(entry.text)}”</div>
            ${footer}
          </div>
        `;
      })
      .join('');

    containerEl.innerHTML = `
      <div class="qp-tv-root">
        ${top}
        <div class="qp-stage-card">
          <div class="qp-prompt-hero">
            <div class="qp-prompt-eyebrow">Gran Final · Todos contra todos</div>
            <div class="qp-prompt-text">${escapeHtml(qp.finalPrompt || '')}</div>
          </div>
          <div class="qp-final-grid">${cardsHtml}</div>
        </div>
      </div>
    `;

    startSyncedCountdown(qp.deadline, isReveal ? 10 : 30, !isReveal);
  }

  function renderPodium(qp) {
    stopTimer();
    const leaderboard = qp.leaderboard || [];
    const p1 = leaderboard[0];
    const p2 = leaderboard[1];
    const p3 = leaderboard[2];
    const rest = leaderboard.slice(3);

    const podiumOrder = [
      p2 ? { place: 2, medal: '🥈', p: p2 } : null,
      p1 ? { place: 1, medal: '🥇', p: p1 } : null,
      p3 ? { place: 3, medal: '🥉', p: p3 } : null
    ].filter(Boolean);

    const podiumHtml = podiumOrder
      .map(
        (slot) => `
        <div class="qp-podium-col place-${slot.place}">
          <div style="text-align:center">
            <div style="font-size:${slot.place === 1 ? '2.5rem' : '1.9rem'}">${slot.place === 1 ? '👑 ' : ''}${slot.medal}</div>
            <div style="font-family:'Syne',sans-serif;font-size:${slot.place === 1 ? '1.45rem' : '1.15rem'};font-weight:800;margin-top:4px">
              ${escapeHtml(slot.p.name)}
            </div>
          </div>
          <div class="qp-podium-box">
            <div style="width:16px;height:16px;border-radius:50%;background:${escapeHtml(slot.p.color)};margin-bottom:8px"></div>
            <div style="font-family:'JetBrains Mono',monospace;font-size:1.35rem;font-weight:800;color:var(--accent-amber)">
              ${slot.p.score} pts
            </div>
            <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:4px">
              Puesto #${slot.place}
            </div>
          </div>
        </div>
      `
      )
      .join('');

    const awardsHtml = (qp.awards || [])
      .map(
        (a) => `
        <div class="qp-award-pill">
          <span style="font-size:1.55rem">${escapeHtml(a.icon)}</span>
          <div>
            <div style="font-size:0.78rem;text-transform:uppercase;letter-spacing:0.06em;color:var(--accent-amber);font-weight:800">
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
        <div class="qp-score-list" style="margin-top:8px">
          ${rest
            .map(
              (p) => `
            <div class="qp-score-row" style="padding:10px 16px">
              <span class="qp-rank-num">#${p.rank}</span>
              <span class="player-dot" style="background:${escapeHtml(p.color)}"></span>
              <strong style="flex:1">${escapeHtml(p.name)}</strong>
              <span style="font-family:'JetBrains Mono',monospace;color:var(--accent-amber);font-weight:700">${p.score} pts</span>
            </div>
          `
            )
            .join('')}
        </div>
      `
        : '';

    containerEl.innerHTML = `
      <div class="qp-tv-root">
        <div class="qp-stage-card" style="text-align:center;align-items:center;justify-content:space-between;padding:36px">
          <div>
            <div style="font-size:0.92rem;text-transform:uppercase;letter-spacing:0.12em;color:var(--accent-amber);font-weight:800">
              Podio Final · Completa la Frase
            </div>
            <h2 style="font-family:'Syne',sans-serif;font-size:2.4rem;font-weight:800;margin-top:6px">
              ${p1 ? `¡${escapeHtml(p1.name)} es el campeón!` : '¡Partida finalizada!'}
            </h2>
          </div>

          <div class="qp-podium-stage">${podiumHtml}</div>
          ${awardsHtml ? `<div class="qp-awards-row">${awardsHtml}</div>` : ''}
          ${restHtml}

          <div style="padding-top:12px">
            <button type="button" class="btn btn-primary btn-lg" id="qp-btn-back-lobby">
              Volver al Lobby (Elegir juego)
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function bindDynamicButtons() {
    if (!containerEl) return;
    const muteBtn = containerEl.querySelector('#qp-btn-mute-sfx');
    if (muteBtn && root.PartySFX) {
      muteBtn.addEventListener('click', () => {
        root.PartySFX.setMuted(!root.PartySFX.isMuted());
        muteBtn.textContent = root.PartySFX.isMuted() ? '🔇 SFX Off' : '🔊 SFX On';
      });
    }
    const advBtn = containerEl.querySelector('#qp-btn-advance');
    if (advBtn) {
      advBtn.addEventListener('click', () => {
        if (root.PartySFX) root.PartySFX.unlock();
        if (sendActionFn) sendActionFn({ type: 'QP_NEXT' });
      });
    }
    const lobbyBtn = containerEl.querySelector('#qp-btn-back-lobby');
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
    if (!containerEl || !state || !state.quiplash) return;
    const qp = state.quiplash;
    if (qp.serverNow) {
      clockOffset = qp.serverNow - Date.now();
    }

    handleTransitionSfx(state, qp);

    if (state.phase === 'QP_WRITING' || state.phase === 'QP_FINAL_WRITING') {
      renderWriting(state, qp);
    } else if (state.phase === 'QP_DUEL_VOTE' || state.phase === 'QP_DUEL_REVEAL') {
      renderDuel(state, qp);
    } else if (state.phase === 'QP_ROUND_SCORES') {
      renderRoundScores(qp);
    } else if (state.phase === 'QP_FINAL_VOTE' || state.phase === 'QP_FINAL_REVEAL') {
      renderFinalVoteOrReveal(state, qp);
    } else if (state.phase === 'QP_PODIUM') {
      renderPodium(qp);
    }

    bindDynamicButtons();
  }

  function teardown() {
    stopTimer();
    lastTransitionKey = '';
    lastDoneCount = -1;
    if (containerEl) {
      containerEl.innerHTML = '';
    }
  }

  root.QuiplashTV = {
    init,
    render,
    teardown
  };
})(typeof window !== 'undefined' ? window : globalThis);
