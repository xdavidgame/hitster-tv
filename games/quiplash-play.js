/**
 * Completa la Frase (estilo Quiplash) — Mobile Touch Controller
 */
(function (root) {
  'use strict';

  const STYLES_ID = 'quiplash-play-styles';
  const STYLES_CSS = `
    .qpm-root {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .qpm-prompt-box {
      background: var(--bg-elevated);
      border: 1px solid var(--line-strong);
      border-radius: 14px;
      padding: 16px;
    }

    .qpm-prompt-label {
      font-size: 0.76rem;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--accent-amber);
      margin-bottom: 6px;
    }

    .qpm-prompt-text {
      font-family: 'Syne', sans-serif;
      font-size: 1.24rem;
      font-weight: 800;
      line-height: 1.25;
      color: var(--text-primary);
    }

    .qpm-textarea {
      width: 100%;
      min-height: 108px;
      padding: 14px;
      background: var(--bg-elevated);
      border: 1.5px solid var(--line-strong);
      border-radius: 14px;
      color: var(--text-primary);
      font-family: inherit;
      font-size: 1.02rem;
      font-weight: 600;
      resize: none;
      outline: none;
    }

    .qpm-textarea:focus {
      border-color: var(--accent-amber);
    }

    .qpm-counter-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.78rem;
      color: var(--text-muted);
    }

    .qpm-actions-2col {
      display: grid;
      grid-template-columns: 1fr 1.35fr;
      gap: 10px;
    }

    .qpm-vote-btn {
      appearance: none;
      width: 100%;
      text-align: left;
      padding: 18px 16px;
      border-radius: 16px;
      background: var(--bg-elevated);
      border: 2px solid var(--line-strong);
      color: var(--text-primary);
      font-family: inherit;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: transform 0.12s ease, border-color 0.15s ease, background 0.15s ease;
    }

    .qpm-vote-btn:active:not(:disabled) {
      transform: scale(0.98);
    }

    .qpm-vote-btn.selected {
      background: rgba(245, 158, 11, 0.18);
      border-color: var(--accent-amber);
    }

    .qpm-vote-btn.is-mine {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .qpm-vote-key {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.78rem;
      font-weight: 800;
      color: var(--accent-amber);
    }

    .qpm-vote-text {
      font-size: 1.06rem;
      font-weight: 700;
      line-height: 1.3;
      word-break: break-word;
    }

    .qpm-medal-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(245, 158, 11, 0.2);
      color: var(--accent-amber);
      font-size: 0.78rem;
      font-weight: 800;
      align-self: flex-start;
    }
  `;

  const MEDAL_LABELS = [
    '🥇 1º Oro (+500)',
    '🥈 2º Plata (+300)',
    '🥉 3º Bronce (+150)'
  ];

  let containerEl = null;
  let sendActionFn = null;
  let showErrorFn = null;

  // Input preservation state across WebSocket updates
  let activeInputKey = null;
  let activeFinalVoteKey = null;
  let draftFinalPicks = [];
  let helperCursor = 0;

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

  function renderWriting(state, qp, me) {
    const isFinal = state.phase === 'QP_FINAL_WRITING';
    const doneCount = (qp.writingStatus || []).filter((w) => w.done).length;
    const totalPlayers = (qp.writingStatus || []).length;

    if (isFinal) {
      if (qp.myFinalSubmitted) {
        activeInputKey = null;
        containerEl.innerHTML = `
          <div class="qpm-root">
            <div class="card-panel" style="text-align:center">
              <div style="font-size:2.4rem">✅</div>
              <h2 style="font-family:'Syne',sans-serif;font-size:1.35rem">¡Respuesta Final enviada!</h2>
              <p style="color:var(--text-secondary);font-size:0.9rem">
                Mira la TV mientras terminan los demás (${doneCount}/${totalPlayers} listos).
              </p>
            </div>
          </div>
        `;
        return;
      }

      const key = `final:${qp.round}`;
      if (activeInputKey === key && containerEl.querySelector('#qpm-answer-input')) {
        const statusEl = containerEl.querySelector('#qpm-status-live');
        if (statusEl) statusEl.textContent = `${doneCount}/${totalPlayers} listos`;
        return;
      }

      activeInputKey = key;
      renderAnswerForm({
        badge: 'Ronda Final · Todos contra todos',
        prompt: qp.finalPrompt || '',
        duelId: null,
        helperPool: qp.helperPool || [],
        statusText: `${doneCount}/${totalPlayers} listos`
      });
      return;
    }

    // Normal Rounds 1 & 2 (2 prompts per player)
    const myPrompts = qp.myPrompts || [];
    const totalMine = myPrompts.length;
    const pendingIdx = myPrompts.findIndex((p) => !p.submitted);

    if (pendingIdx === -1) {
      activeInputKey = null;
      containerEl.innerHTML = `
        <div class="qpm-root">
          <div class="card-panel" style="text-align:center">
            <div style="font-size:2.4rem">🎉</div>
            <h2 style="font-family:'Syne',sans-serif;font-size:1.35rem">¡Tus frases están listas!</h2>
            <p style="color:var(--text-secondary);font-size:0.9rem">
              Preparando duelos en la TV... (${doneCount}/${totalPlayers} jugadores listos)
            </p>
          </div>
        </div>
      `;
      return;
    }

    const currentItem = myPrompts[pendingIdx];
    const key = `writing:${qp.round}:${currentItem.duelId}`;

    // Anti-wipe guard: do not destroy textarea while typing!
    if (activeInputKey === key && containerEl.querySelector('#qpm-answer-input')) {
      const statusEl = containerEl.querySelector('#qpm-status-live');
      if (statusEl) statusEl.textContent = `${doneCount}/${totalPlayers} listos`;
      return;
    }

    activeInputKey = key;
    renderAnswerForm({
      badge: `Ronda ${qp.round}${qp.multiplier === 2 ? ' (×2 Pts)' : ''} · Frase ${pendingIdx + 1} de ${totalMine}`,
      prompt: currentItem.prompt,
      duelId: currentItem.duelId,
      helperPool: qp.helperPool || [],
      statusText: `${doneCount}/${totalPlayers} listos`
    });
  }

  function renderAnswerForm(cfg) {
    containerEl.innerHTML = `
      <div class="qpm-root">
        <div class="card-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <span class="field-label" style="color:var(--accent-amber)">${escapeHtml(cfg.badge)}</span>
            <span id="qpm-status-live" style="font-size:0.78rem;color:var(--text-muted)">${escapeHtml(cfg.statusText)}</span>
          </div>

          <div class="qpm-prompt-box">
            <div class="qpm-prompt-label">Completa la frase</div>
            <div class="qpm-prompt-text">${escapeHtml(cfg.prompt)}</div>
          </div>

          <textarea
            id="qpm-answer-input"
            class="qpm-textarea"
            maxlength="100"
            placeholder="Escribe aquí tu respuesta más ingeniosa..."
          ></textarea>

          <div class="qpm-counter-row">
            <span>Máx. 100 caracteres</span>
            <span id="qpm-char-count">0/100</span>
          </div>

          <div class="qpm-actions-2col">
            <button type="button" class="btn" id="qpm-btn-help">🎲 Ayúdame</button>
            <button type="button" class="btn btn-primary" id="qpm-btn-submit">Enviar →</button>
          </div>
        </div>
      </div>
    `;

    const textarea = containerEl.querySelector('#qpm-answer-input');
    const countEl = containerEl.querySelector('#qpm-char-count');
    const helpBtn = containerEl.querySelector('#qpm-btn-help');
    const submitBtn = containerEl.querySelector('#qpm-btn-submit');

    const updateCount = () => {
      countEl.textContent = `${textarea.value.length}/100`;
    };

    textarea.addEventListener('input', updateCount);

    helpBtn.addEventListener('click', () => {
      const pool = cfg.helperPool && cfg.helperPool.length > 0
        ? cfg.helperPool
        : ['Una respuesta sospechosamente específica'];
      const suggestion = pool[helperCursor % pool.length];
      helperCursor += 1;
      textarea.value = suggestion.slice(0, 100);
      updateCount();
      textarea.focus();
    });

    submitBtn.addEventListener('click', async () => {
      const txt = textarea.value.trim();
      if (!txt) {
        if (showErrorFn) showErrorFn('Escribe una respuesta o pulsa "Ayúdame"');
        return;
      }
      submitBtn.disabled = true;
      await sendActionFn({
        type: 'QP_SUBMIT_ANSWER',
        duelId: cfg.duelId,
        text: txt
      });
    });
  }

  function renderDuelVote(qp, me) {
    activeInputKey = null;
    const duel = qp.currentDuel || {};
    const isParticipant = (duel.participantIds || []).includes(me.id);

    if (isParticipant) {
      containerEl.innerHTML = `
        <div class="qpm-root">
          <div class="card-panel" style="text-align:center;padding:28px 18px">
            <div style="font-size:2.6rem">🤞</div>
            <h2 style="font-family:'Syne',sans-serif;font-size:1.4rem">¡Es tu duelo! Cruza los dedos</h2>
            <p style="color:var(--text-secondary);font-size:0.92rem">
              Tu respuesta está compitiendo ahora mismo en la TV. Los demás están votando.
            </p>
          </div>
        </div>
      `;
      return;
    }

    if (duel.myVote) {
      containerEl.innerHTML = `
        <div class="qpm-root">
          <div class="card-panel" style="text-align:center;padding:28px 18px">
            <div style="font-size:2.4rem">🗳️</div>
            <h2 style="font-family:'Syne',sans-serif;font-size:1.35rem">¡Voto registrado (Opción ${escapeHtml(duel.myVote)})!</h2>
            <p style="color:var(--text-secondary);font-size:0.9rem">
              Mira la TV para descubrir quién escribió cada respuesta.
            </p>
          </div>
        </div>
      `;
      return;
    }

    const optsHtml = (duel.options || [])
      .map(
        (opt) => `
        <button type="button" class="qpm-vote-btn" data-choice="${escapeHtml(opt.key)}">
          <span class="qpm-vote-key">OPCIÓN ${escapeHtml(opt.key)}</span>
          <span class="qpm-vote-text">“${escapeHtml(opt.text)}”</span>
        </button>
      `
      )
      .join('');

    containerEl.innerHTML = `
      <div class="qpm-root">
        <div class="qpm-prompt-box">
          <div class="qpm-prompt-label">Duelo ${(qp.duelIndex || 0) + 1}/${qp.totalDuels || 1} · Elige la más graciosa</div>
          <div class="qpm-prompt-text">${escapeHtml(duel.prompt || '')}</div>
        </div>
        ${optsHtml}
      </div>
    `;

    containerEl.querySelectorAll('.qpm-vote-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        sendActionFn({
          type: 'QP_VOTE_DUEL',
          choice: btn.dataset.choice
        });
      });
    });
  }

  function renderDuelRevealOrScores(state, qp, me) {
    activeInputKey = null;
    const myRank = (qp.leaderboard || []).find((r) => r.id === me.id);
    const isDuelReveal = state.phase === 'QP_DUEL_REVEAL';
    const duel = qp.currentDuel || {};
    const myOption = isDuelReveal
      ? (duel.options || []).find((o) => o.authorId === me.id)
      : null;

    containerEl.innerHTML = `
      <div class="qpm-root">
        <div class="card-panel" style="text-align:center">
          <div style="font-size:2.2rem">${isDuelReveal ? '📊' : '🏆'}</div>
          <h2 style="font-family:'Syne',sans-serif;font-size:1.38rem">
            ${
              myOption
                ? myOption.isQuiplash
                  ? '⚡ ¡Hiciste QUIPLASH!'
                  : myOption.isWinner
                    ? '¡Ganaste el duelo!'
                    : 'Duelo revelado en TV'
                : isDuelReveal
                  ? 'Resultado revelado en TV'
                  : `Fin de la Ronda ${qp.round}`
            }
          </h2>
          ${
            myOption
              ? `<p style="color:var(--accent-amber);font-family:'JetBrains Mono',monospace;font-weight:800;font-size:1.15rem">
                  +${myOption.points} pts (${myOption.pct}% de los votos)
                </p>`
              : ''
          }
          <div style="padding-top:10px;border-top:1px solid var(--line-subtle);display:flex;justify-content:space-around">
            <div>
              <div style="font-size:0.74rem;color:var(--text-muted);text-transform:uppercase">Tu Puesto</div>
              <strong style="font-family:'JetBrains Mono',monospace;font-size:1.2rem">#${myRank ? myRank.rank : '-'}</strong>
            </div>
            <div>
              <div style="font-size:0.74rem;color:var(--text-muted);text-transform:uppercase">Tus Puntos</div>
              <strong style="font-family:'JetBrains Mono',monospace;font-size:1.2rem;color:var(--accent-amber)">${me.quiplashScore || 0}</strong>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderFinalVote(qp) {
    activeInputKey = null;
    if (qp.hasVoted) {
      activeFinalVoteKey = null;
      containerEl.innerHTML = `
        <div class="qpm-root">
          <div class="card-panel" style="text-align:center;padding:28px 18px">
            <div style="font-size:2.4rem">🏅</div>
            <h2 style="font-family:'Syne',sans-serif;font-size:1.35rem">¡Medallas enviadas!</h2>
            <p style="color:var(--text-secondary);font-size:0.9rem">
              Esperando al resto (${(qp.votedPlayerIds || []).length}/${qp.totalVoters || 0} votos).
            </p>
          </div>
        </div>
      `;
      return;
    }

    const voteKey = `final-vote:${qp.round}`;
    if (activeFinalVoteKey !== voteKey) {
      activeFinalVoteKey = voteKey;
      draftFinalPicks = [];
    }

    const maxVotes = qp.maxVotes || 3;
    const entries = qp.entries || [];

    const paintFinalVote = () => {
      const entriesHtml = entries
        .map((e) => {
          const pickIdx = draftFinalPicks.indexOf(e.entryId);
          const isSelected = pickIdx !== -1;
          const badge = e.isMine
            ? `<span class="qpm-medal-pill" style="background:rgba(255,255,255,0.08);color:var(--text-muted)">Tu respuesta (no votable)</span>`
            : isSelected
              ? `<span class="qpm-medal-pill">${MEDAL_LABELS[pickIdx]}</span>`
              : `<span class="qpm-vote-key" style="color:var(--text-muted)">Tocar para asignar medalla</span>`;

          return `
            <button
              type="button"
              class="qpm-vote-btn ${isSelected ? 'selected' : ''} ${e.isMine ? 'is-mine' : ''}"
              data-entry-id="${escapeHtml(e.entryId)}"
              ${e.isMine ? 'disabled' : ''}
            >
              ${badge}
              <span class="qpm-vote-text">“${escapeHtml(e.text)}”</span>
            </button>
          `;
        })
        .join('');

      containerEl.innerHTML = `
        <div class="qpm-root">
          <div class="qpm-prompt-box">
            <div class="qpm-prompt-label">Gran Final · Elige hasta ${maxVotes} favoritas en orden</div>
            <div class="qpm-prompt-text">${escapeHtml(qp.finalPrompt || '')}</div>
          </div>

          ${entriesHtml}

          <button
            type="button"
            class="btn btn-primary"
            id="qpm-btn-confirm-final"
            ${draftFinalPicks.length < 1 ? 'disabled' : ''}
          >
            Confirmar ${draftFinalPicks.length}/${maxVotes} Medalla${draftFinalPicks.length === 1 ? '' : 's'}
          </button>
        </div>
      `;

      containerEl.querySelectorAll('.qpm-vote-btn:not(.is-mine)').forEach((btn) => {
        btn.addEventListener('click', () => {
          const eid = btn.dataset.entryId;
          const idx = draftFinalPicks.indexOf(eid);
          if (idx !== -1) {
            draftFinalPicks.splice(idx, 1);
          } else if (draftFinalPicks.length < maxVotes) {
            draftFinalPicks.push(eid);
          } else if (showErrorFn) {
            showErrorFn(`Máximo ${maxVotes} votos; toca una elegida para cambiarla`);
            return;
          }
          paintFinalVote();
        });
      });

      const confirmBtn = containerEl.querySelector('#qpm-btn-confirm-final');
      if (confirmBtn) {
        confirmBtn.addEventListener('click', async () => {
          if (draftFinalPicks.length < 1) return;
          confirmBtn.disabled = true;
          await sendActionFn({
            type: 'QP_VOTE_FINAL',
            picks: draftFinalPicks
          });
        });
      }
    };

    paintFinalVote();
  }

  function renderPodiumOrFinalReveal(state, qp, me) {
    activeInputKey = null;
    activeFinalVoteKey = null;
    const isPodium = state.phase === 'QP_PODIUM';
    const leaderboard = qp.leaderboard || [];
    const winner = leaderboard[0];
    const myRank = leaderboard.find((r) => r.id === me.id);
    const medal =
      myRank && myRank.rank === 1
        ? '🥇'
        : myRank && myRank.rank === 2
          ? '🥈'
          : myRank && myRank.rank === 3
            ? '🥉'
            : '🎉';

    containerEl.innerHTML = `
      <div class="qpm-root">
        <div class="card-panel" style="text-align:center;padding:26px 18px">
          <div style="font-size:2.8rem">${medal}</div>
          <h2 style="font-family:'Syne',sans-serif;font-size:1.55rem;color:var(--accent-amber)">
            ${
              isPodium
                ? winner && winner.id === me.id
                  ? '¡Eres el campeón!'
                  : `¡Ganó ${escapeHtml(winner ? winner.name : 'el campeón')}!`
                : 'Resultados de la Gran Final'
            }
          </h2>
          <p style="color:var(--text-secondary)">
            Quedaste en el puesto <strong>#${myRank ? myRank.rank : '-'}</strong> con <strong>${me.quiplashScore || 0} puntos</strong>.
          </p>
          ${
            isPodium
              ? `<button type="button" class="btn btn-primary" id="qpm-btn-back-lobby" style="margin-top:8px">
                  Volver al Lobby
                </button>`
              : ''
          }
        </div>
      </div>
    `;

    const backBtn = containerEl.querySelector('#qpm-btn-back-lobby');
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
    if (!containerEl || !state || !state.quiplash || !me) return;
    const qp = state.quiplash;

    if (state.phase === 'QP_WRITING' || state.phase === 'QP_FINAL_WRITING') {
      renderWriting(state, qp, me);
    } else if (state.phase === 'QP_DUEL_VOTE') {
      renderDuelVote(qp, me);
    } else if (state.phase === 'QP_DUEL_REVEAL' || state.phase === 'QP_ROUND_SCORES') {
      renderDuelRevealOrScores(state, qp, me);
    } else if (state.phase === 'QP_FINAL_VOTE') {
      renderFinalVote(qp);
    } else if (state.phase === 'QP_FINAL_REVEAL' || state.phase === 'QP_PODIUM') {
      renderPodiumOrFinalReveal(state, qp, me);
    }
  }

  function teardown() {
    activeInputKey = null;
    activeFinalVoteKey = null;
    draftFinalPicks = [];
    if (containerEl) {
      containerEl.innerHTML = '';
    }
  }

  root.QuiplashPlay = {
    init,
    render,
    teardown
  };
})(typeof window !== 'undefined' ? window : globalThis);
