'use strict';

const crypto = require('crypto');
const promptsData = require('./quiplash-prompts.json');

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 12;
const MAX_ANSWER_LENGTH = 100;

const WRITING_SECONDS = 60;
const DUEL_VOTE_SECONDS = 20;
const DUEL_REVEAL_SECONDS = 8;
const ROUND_SCORES_SECONDS = 6;

const FINAL_WRITING_SECONDS = 60;
const FINAL_VOTE_SECONDS = 30;
const FINAL_REVEAL_SECONDS = 10;

const QUIPLASH_BONUS = 250;
const MEDAL_ORDER = ['gold', 'silver', 'bronze'];
const FINAL_MEDAL_POINTS = {
  gold: 500,
  silver: 300,
  bronze: 150
};

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function pairKey(idA, idB) {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

function clearTimer(room) {
  if (room.quiplashTimer) {
    clearTimeout(room.quiplashTimer);
    room.quiplashTimer = null;
  }
}

function drawUniquePrompt(usedSet, bank) {
  let available = bank.filter((p) => !usedSet.has(p));
  if (available.length === 0) {
    usedSet.clear();
    available = bank.slice();
  }
  const picked = available[Math.floor(Math.random() * available.length)];
  usedSet.add(picked);
  return picked;
}

function drawHelperAnswer(usedHelpers, bank) {
  let available = bank.filter((a) => !usedHelpers.has(a));
  if (available.length === 0) {
    usedHelpers.clear();
    available = bank.slice();
  }
  const picked = available[Math.floor(Math.random() * available.length)];
  usedHelpers.add(picked);
  return picked.slice(0, MAX_ANSWER_LENGTH);
}

/**
 * Circular 1v1 pairing:
 * Every player gets exactly 2 distinct prompts, never faces themselves,
 * and never repeats an opponent in the same round.
 * In Round 2, retries up to 30 shuffles to minimize repeated Round 1 pairs.
 */
function buildRoundDuels(players, usedNormalSet, prevPairKeys) {
  const n = players.length;
  let bestOrder = shuffle(players);

  if (prevPairKeys && prevPairKeys.size > 0 && n >= 4) {
    let bestOverlap = Infinity;
    for (let attempt = 0; attempt < 30; attempt++) {
      const candidate = shuffle(players);
      let overlap = 0;
      for (let i = 0; i < n; i++) {
        const a = candidate[i].id;
        const b = candidate[(i + 1) % n].id;
        if (prevPairKeys.has(pairKey(a, b))) overlap++;
      }
      if (overlap < bestOverlap) {
        bestOverlap = overlap;
        bestOrder = candidate;
        if (overlap === 0) break;
      }
    }
  }

  const duels = [];
  for (let i = 0; i < n; i++) {
    const p1 = bestOrder[i];
    const p2 = bestOrder[(i + 1) % n];
    if (prevPairKeys) {
      prevPairKeys.add(pairKey(p1.id, p2.id));
    }
    const flip = Math.random() < 0.5;
    const authorA = flip ? p1 : p2;
    const authorB = flip ? p2 : p1;

    duels.push({
      id: 'd_' + crypto.randomBytes(4).toString('hex'),
      prompt: drawUniquePrompt(usedNormalSet, promptsData.normalPrompts),
      authorAId: authorA.id,
      authorBId: authorB.id,
      answerA: null,
      answerB: null,
      autoA: false,
      autoB: false,
      votes: {},
      result: null
    });
  }

  return shuffle(duels);
}

function getEligibleDuelVoters(room, duel) {
  const nonAuthors = room.players.filter(
    (p) => p.id !== duel.authorAId && p.id !== duel.authorBId
  );
  const connected = nonAuthors.filter((p) => p.connected !== false);
  return connected.length > 0 ? connected : nonAuthors;
}

function getEligibleFinalVoters(room) {
  const connected = room.players.filter((p) => p.connected !== false);
  return connected.length > 0 ? connected : room.players;
}

function buildLeaderboard(room) {
  return room.players
    .slice()
    .sort((a, b) => {
      if ((b.quiplashScore || 0) !== (a.quiplashScore || 0)) {
        return (b.quiplashScore || 0) - (a.quiplashScore || 0);
      }
      const qa = (a.quiplashStats && a.quiplashStats.quiplashes) || 0;
      const qb = (b.quiplashStats && b.quiplashStats.quiplashes) || 0;
      return qb - qa;
    })
    .map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      name: p.name,
      color: p.color,
      score: p.quiplashScore || 0,
      quiplashes: (p.quiplashStats && p.quiplashStats.quiplashes) || 0,
      duelWins: (p.quiplashStats && p.quiplashStats.duelWins) || 0,
      finalPoints: (p.quiplashStats && p.quiplashStats.finalPoints) || 0
    }));
}

function buildAwards(leaderboard) {
  const awards = [];
  if (leaderboard.length === 0) return awards;

  const topQuiplash = leaderboard
    .slice()
    .sort((a, b) => b.quiplashes - a.quiplashes)[0];
  if (topQuiplash && topQuiplash.quiplashes > 0) {
    awards.push({
      icon: '⚡',
      title: 'Rey del Quiplash',
      playerName: topQuiplash.name,
      detail: `${topQuiplash.quiplashes} unanimidad${topQuiplash.quiplashes > 1 ? 'es' : ''}`
    });
  }

  const topFinal = leaderboard
    .slice()
    .sort((a, b) => b.finalPoints - a.finalPoints)[0];
  if (topFinal && topFinal.finalPoints > 0) {
    awards.push({
      icon: '🥇',
      title: 'Estrella de la Final',
      playerName: topFinal.name,
      detail: `+${topFinal.finalPoints} pts en Ronda 3`
    });
  }

  const topDuels = leaderboard
    .slice()
    .sort((a, b) => b.duelWins - a.duelWins)[0];
  if (topDuels && topDuels.duelWins > 0) {
    awards.push({
      icon: '🥊',
      title: 'Invicto en Duelos',
      playerName: topDuels.name,
      detail: `${topDuels.duelWins} duelo${topDuels.duelWins > 1 ? 's' : ''} ganado${topDuels.duelWins > 1 ? 's' : ''}`
    });
  }

  return awards;
}

// ============================================================================
// State Machine Transitions
// ============================================================================

function startWritingPhase(room, roundNum, broadcast) {
  clearTimer(room);
  const qp = room.quiplash;
  if (!qp) return;

  qp.round = roundNum;
  qp.multiplier = roundNum === 2 ? 2 : 1;
  qp.duels = buildRoundDuels(room.players, room.quiplashUsedNormal, qp.prevPairKeys);
  qp.duelIndex = 0;
  qp.finalRound = null;
  qp.helperPool = shuffle(promptsData.helperAnswers).slice(0, 16);
  qp.deadline = Date.now() + WRITING_SECONDS * 1000;

  room.phase = 'QP_WRITING';
  room.quiplashTimer = setTimeout(() => {
    finishWritingPhase(room, roundNum, broadcast);
  }, WRITING_SECONDS * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

function finishWritingPhase(room, expectedRound, broadcast) {
  if (room.phase !== 'QP_WRITING' || !room.quiplash || room.quiplash.round !== expectedRound) {
    return;
  }
  clearTimer(room);

  const usedHelpers = new Set();
  for (const duel of room.quiplash.duels) {
    if (!duel.answerA) {
      duel.answerA = drawHelperAnswer(usedHelpers, promptsData.helperAnswers);
      duel.autoA = true;
    }
    if (!duel.answerB) {
      duel.answerB = drawHelperAnswer(usedHelpers, promptsData.helperAnswers);
      duel.autoB = true;
    }
  }

  room.quiplash.duelIndex = 0;
  startDuelVote(room, broadcast);
}

function startDuelVote(room, broadcast) {
  clearTimer(room);
  const qp = room.quiplash;
  if (!qp) return;

  if (qp.duelIndex >= qp.duels.length) {
    startRoundScores(room, qp.round, broadcast);
    return;
  }

  const expectedRound = qp.round;
  const expectedDuelIdx = qp.duelIndex;

  room.phase = 'QP_DUEL_VOTE';
  qp.deadline = Date.now() + DUEL_VOTE_SECONDS * 1000;
  room.quiplashTimer = setTimeout(() => {
    resolveCurrentDuel(room, expectedRound, expectedDuelIdx, broadcast);
  }, DUEL_VOTE_SECONDS * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

function resolveCurrentDuel(room, expectedRound, expectedDuelIdx, broadcast) {
  if (
    room.phase !== 'QP_DUEL_VOTE' ||
    !room.quiplash ||
    room.quiplash.round !== expectedRound ||
    room.quiplash.duelIndex !== expectedDuelIdx
  ) {
    return;
  }
  clearTimer(room);

  const qp = room.quiplash;
  const duel = qp.duels[qp.duelIndex];
  if (!duel) return;

  const mult = qp.multiplier || 1;
  const votersA = [];
  const votersB = [];

  for (const [voterId, choice] of Object.entries(duel.votes)) {
    const voter = room.players.find((p) => p.id === voterId);
    const voterMeta = voter
      ? { id: voter.id, name: voter.name, color: voter.color }
      : { id: voterId, name: 'Jugador', color: '#a7adb9' };
    if (choice === 'A') votersA.push(voterMeta);
    else if (choice === 'B') votersB.push(voterMeta);
  }

  const votesA = votersA.length;
  const votesB = votersB.length;
  const totalVotes = votesA + votesB;

  const pctA = totalVotes > 0 ? Math.round((votesA / totalVotes) * 100) : 0;
  const pctB = totalVotes > 0 ? 100 - pctA : 0;

  let pointsA = Math.round(pctA * 10) * mult;
  let pointsB = Math.round(pctB * 10) * mult;
  let quiplashWinner = null;

  const authorA = room.players.find((p) => p.id === duel.authorAId);
  const authorB = room.players.find((p) => p.id === duel.authorBId);

  if (totalVotes >= 1 && votesA === totalVotes) {
    quiplashWinner = 'A';
    pointsA += QUIPLASH_BONUS * mult;
    if (authorA && authorA.quiplashStats) authorA.quiplashStats.quiplashes += 1;
  } else if (totalVotes >= 1 && votesB === totalVotes) {
    quiplashWinner = 'B';
    pointsB += QUIPLASH_BONUS * mult;
    if (authorB && authorB.quiplashStats) authorB.quiplashStats.quiplashes += 1;
  }

  let winnerSide = 'TIE';
  if (votesA > votesB) {
    winnerSide = 'A';
    if (authorA && authorA.quiplashStats) authorA.quiplashStats.duelWins += 1;
  } else if (votesB > votesA) {
    winnerSide = 'B';
    if (authorB && authorB.quiplashStats) authorB.quiplashStats.duelWins += 1;
  }

  if (authorA) authorA.quiplashScore = (authorA.quiplashScore || 0) + pointsA;
  if (authorB) authorB.quiplashScore = (authorB.quiplashScore || 0) + pointsB;

  duel.result = {
    votesA,
    votesB,
    totalVotes,
    pctA,
    pctB,
    pointsA,
    pointsB,
    quiplashWinner,
    quiplashBonusAwarded: quiplashWinner ? QUIPLASH_BONUS * mult : 0,
    winnerSide,
    votersA,
    votersB
  };

  room.phase = 'QP_DUEL_REVEAL';
  qp.deadline = Date.now() + DUEL_REVEAL_SECONDS * 1000;
  room.quiplashTimer = setTimeout(() => {
    advanceAfterDuelReveal(room, expectedRound, expectedDuelIdx, broadcast);
  }, DUEL_REVEAL_SECONDS * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

function advanceAfterDuelReveal(room, expectedRound, expectedDuelIdx, broadcast) {
  if (
    room.phase !== 'QP_DUEL_REVEAL' ||
    !room.quiplash ||
    room.quiplash.round !== expectedRound ||
    room.quiplash.duelIndex !== expectedDuelIdx
  ) {
    return;
  }
  clearTimer(room);

  const qp = room.quiplash;
  if (qp.duelIndex + 1 < qp.duels.length) {
    qp.duelIndex += 1;
    startDuelVote(room, broadcast);
  } else {
    startRoundScores(room, expectedRound, broadcast);
  }
}

function startRoundScores(room, completedRound, broadcast) {
  clearTimer(room);
  const qp = room.quiplash;
  if (!qp) return;

  room.phase = 'QP_ROUND_SCORES';
  qp.deadline = Date.now() + ROUND_SCORES_SECONDS * 1000;
  room.quiplashTimer = setTimeout(() => {
    advanceAfterRoundScores(room, completedRound, broadcast);
  }, ROUND_SCORES_SECONDS * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

function advanceAfterRoundScores(room, completedRound, broadcast) {
  if (
    room.phase !== 'QP_ROUND_SCORES' ||
    !room.quiplash ||
    room.quiplash.round !== completedRound
  ) {
    return;
  }
  clearTimer(room);

  if (completedRound === 1) {
    startWritingPhase(room, 2, broadcast);
  } else {
    startFinalWritingPhase(room, broadcast);
  }
}

function startFinalWritingPhase(room, broadcast) {
  clearTimer(room);
  const qp = room.quiplash;
  if (!qp) return;

  qp.round = 3;
  qp.multiplier = 1;
  qp.duels = [];
  qp.duelIndex = 0;
  qp.helperPool = shuffle(promptsData.finalHelperAnswers).slice(0, 14);
  qp.finalRound = {
    prompt: drawUniquePrompt(room.quiplashUsedFinal, promptsData.finalPrompts),
    entries: shuffle(room.players).map((p, idx) => ({
      entryId: `fe_${idx + 1}_${crypto.randomBytes(3).toString('hex')}`,
      authorId: p.id,
      text: null,
      auto: false
    })),
    votesByPlayer: {},
    result: null
  };

  room.phase = 'QP_FINAL_WRITING';
  qp.deadline = Date.now() + FINAL_WRITING_SECONDS * 1000;
  room.quiplashTimer = setTimeout(() => {
    finishFinalWritingPhase(room, broadcast);
  }, FINAL_WRITING_SECONDS * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

function finishFinalWritingPhase(room, broadcast) {
  if (room.phase !== 'QP_FINAL_WRITING' || !room.quiplash || !room.quiplash.finalRound) {
    return;
  }
  clearTimer(room);

  const fr = room.quiplash.finalRound;
  const usedHelpers = new Set();
  for (const entry of fr.entries) {
    if (!entry.text) {
      entry.text = drawHelperAnswer(usedHelpers, promptsData.finalHelperAnswers);
      entry.auto = true;
    }
  }
  fr.entries = shuffle(fr.entries);

  room.phase = 'QP_FINAL_VOTE';
  room.quiplash.deadline = Date.now() + FINAL_VOTE_SECONDS * 1000;
  room.quiplashTimer = setTimeout(() => {
    resolveFinalRound(room, broadcast);
  }, FINAL_VOTE_SECONDS * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

function resolveFinalRound(room, broadcast) {
  if (room.phase !== 'QP_FINAL_VOTE' || !room.quiplash || !room.quiplash.finalRound) {
    return;
  }
  clearTimer(room);

  const fr = room.quiplash.finalRound;
  const tallyMap = new Map();
  for (const entry of fr.entries) {
    const author = room.players.find((p) => p.id === entry.authorId);
    tallyMap.set(entry.entryId, {
      entryId: entry.entryId,
      authorId: entry.authorId,
      authorName: author ? author.name : 'Jugador',
      authorColor: author ? author.color : '#a7adb9',
      text: entry.text,
      auto: entry.auto,
      gold: 0,
      silver: 0,
      bronze: 0,
      points: 0,
      voters: []
    });
  }

  for (const [voterId, picks] of Object.entries(fr.votesByPlayer)) {
    const voter = room.players.find((p) => p.id === voterId);
    for (let i = 0; i < picks.length; i++) {
      const medal = MEDAL_ORDER[i];
      if (!medal) continue;
      const item = tallyMap.get(picks[i]);
      if (!item) continue;
      const pts = FINAL_MEDAL_POINTS[medal];
      item[medal] += 1;
      item.points += pts;
      item.voters.push({
        id: voterId,
        name: voter ? voter.name : 'Jugador',
        color: voter ? voter.color : '#a7adb9',
        medal
      });
    }
  }

  for (const item of tallyMap.values()) {
    const author = room.players.find((p) => p.id === item.authorId);
    if (author) {
      author.quiplashScore = (author.quiplashScore || 0) + item.points;
      if (author.quiplashStats) {
        author.quiplashStats.finalPoints =
          (author.quiplashStats.finalPoints || 0) + item.points;
      }
    }
  }

  fr.result = {
    entries: Array.from(tallyMap.values()).sort((a, b) => b.points - a.points)
  };

  room.phase = 'QP_FINAL_REVEAL';
  room.quiplash.deadline = Date.now() + FINAL_REVEAL_SECONDS * 1000;
  room.quiplashTimer = setTimeout(() => {
    enterPodiumPhase(room, broadcast);
  }, FINAL_REVEAL_SECONDS * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

function enterPodiumPhase(room, broadcast) {
  if (room.phase !== 'QP_FINAL_REVEAL' || !room.quiplash) {
    return;
  }
  clearTimer(room);
  room.phase = 'QP_PODIUM';
  room.quiplash.deadline = null;
  if (typeof broadcast === 'function') broadcast(room);
}

// ============================================================================
// Controller Interface
// ============================================================================

function initRoom(room) {
  room.quiplash = null;
  room.quiplashTimer = null;
  room.quiplashUsedNormal = new Set();
  room.quiplashUsedFinal = new Set();
}

function initPlayer(room, player) {
  player.quiplashScore = 0;
  player.quiplashStats = {
    quiplashes: 0,
    duelWins: 0,
    finalPoints: 0
  };
}

function startGame(room, broadcast) {
  if (room.players.length < MIN_PLAYERS) {
    return {
      ok: false,
      error: `Completa la Frase necesita al menos ${MIN_PLAYERS} jugadores (hay ${room.players.length})`
    };
  }
  if (room.players.length > MAX_PLAYERS) {
    return {
      ok: false,
      error: `Máximo ${MAX_PLAYERS} jugadores en Completa la Frase`
    };
  }

  clearTimer(room);
  for (const p of room.players) {
    initPlayer(room, p);
  }

  room.quiplash = {
    round: 1,
    multiplier: 1,
    prevPairKeys: new Set(),
    duels: [],
    duelIndex: 0,
    finalRound: null,
    helperPool: [],
    deadline: null
  };

  startWritingPhase(room, 1, broadcast);
  return { ok: true };
}

function handleAction(room, action, broadcast) {
  const type = action && action.type;
  const qp = room.quiplash;
  if (!qp) return { ok: false, error: 'Partida de Completa la Frase no iniciada' };

  if (type === 'QP_SUBMIT_ANSWER') {
    const playerId = action.playerId;
    const rawText = String(action.text || '').trim().slice(0, MAX_ANSWER_LENGTH);
    if (!rawText) {
      return { ok: false, error: 'Escribe una respuesta antes de enviar' };
    }

    if (room.phase === 'QP_WRITING') {
      const duel = qp.duels.find((d) => d.id === action.duelId);
      if (!duel) return { ok: false, error: 'Frase no encontrada' };

      if (duel.authorAId === playerId) {
        if (duel.answerA !== null) return { ok: true };
        duel.answerA = rawText;
        duel.autoA = false;
      } else if (duel.authorBId === playerId) {
        if (duel.answerB !== null) return { ok: true };
        duel.answerB = rawText;
        duel.autoB = false;
      } else {
        return { ok: false, error: 'Esta frase no te corresponde' };
      }

      const allDone = qp.duels.every((d) => d.answerA !== null && d.answerB !== null);
      if (allDone) {
        finishWritingPhase(room, qp.round, broadcast);
      } else if (typeof broadcast === 'function') {
        broadcast(room);
      }
      return { ok: true };
    }

    if (room.phase === 'QP_FINAL_WRITING' && qp.finalRound) {
      const entry = qp.finalRound.entries.find((e) => e.authorId === playerId);
      if (!entry) return { ok: false, error: 'Jugador no participante en la ronda final' };
      if (entry.text !== null) return { ok: true };
      entry.text = rawText;
      entry.auto = false;

      const allDone = qp.finalRound.entries.every((e) => e.text !== null);
      if (allDone) {
        finishFinalWritingPhase(room, broadcast);
      } else if (typeof broadcast === 'function') {
        broadcast(room);
      }
      return { ok: true };
    }

    return { ok: false, error: 'El tiempo de escritura ya terminó' };
  }

  if (type === 'QP_VOTE_DUEL') {
    if (room.phase !== 'QP_DUEL_VOTE') {
      return { ok: false, error: 'La votación de este duelo ya cerró' };
    }
    const duel = qp.duels[qp.duelIndex];
    if (!duel) return { ok: false, error: 'Duelo no encontrado' };

    const playerId = action.playerId;
    const voter = room.players.find((p) => p.id === playerId);
    if (!voter) return { ok: false, error: 'Jugador no encontrado' };

    if (playerId === duel.authorAId || playerId === duel.authorBId) {
      return { ok: false, error: 'No puedes votar en tu propio duelo' };
    }
    if (action.choice !== 'A' && action.choice !== 'B') {
      return { ok: false, error: 'Opción de voto inválida' };
    }

    duel.votes[playerId] = action.choice;

    const eligible = getEligibleDuelVoters(room, duel);
    const allVoted = eligible.every((p) => Boolean(duel.votes[p.id]));
    if (allVoted) {
      resolveCurrentDuel(room, qp.round, qp.duelIndex, broadcast);
    } else if (typeof broadcast === 'function') {
      broadcast(room);
    }
    return { ok: true };
  }

  if (type === 'QP_VOTE_FINAL') {
    if (room.phase !== 'QP_FINAL_VOTE' || !qp.finalRound) {
      return { ok: false, error: 'La votación final ya cerró' };
    }
    const fr = qp.finalRound;
    const playerId = action.playerId;
    const voter = room.players.find((p) => p.id === playerId);
    if (!voter) return { ok: false, error: 'Jugador no encontrado' };

    const maxVotes = Math.min(3, Math.max(1, fr.entries.length - 1));
    const picks = Array.isArray(action.picks) ? action.picks : [];

    if (picks.length < 1 || picks.length > maxVotes) {
      return { ok: false, error: `Elige entre 1 y ${maxVotes} respuestas favoritas` };
    }
    if (new Set(picks).size !== picks.length) {
      return { ok: false, error: 'No puedes elegir la misma respuesta dos veces' };
    }

    for (const eid of picks) {
      const entry = fr.entries.find((e) => e.entryId === eid);
      if (!entry) return { ok: false, error: 'Respuesta inválida' };
      if (entry.authorId === playerId) {
        return { ok: false, error: 'No puedes votar por tu propia respuesta' };
      }
    }

    fr.votesByPlayer[playerId] = picks.slice();

    const eligible = getEligibleFinalVoters(room);
    const allVoted = eligible.every((p) => Array.isArray(fr.votesByPlayer[p.id]));
    if (allVoted) {
      resolveFinalRound(room, broadcast);
    } else if (typeof broadcast === 'function') {
      broadcast(room);
    }
    return { ok: true };
  }

  if (type === 'QP_NEXT' || type === 'QP_FORCE_ADVANCE') {
    if (room.phase === 'QP_WRITING') {
      finishWritingPhase(room, qp.round, broadcast);
      return { ok: true };
    }
    if (room.phase === 'QP_DUEL_VOTE') {
      resolveCurrentDuel(room, qp.round, qp.duelIndex, broadcast);
      return { ok: true };
    }
    if (room.phase === 'QP_DUEL_REVEAL') {
      advanceAfterDuelReveal(room, qp.round, qp.duelIndex, broadcast);
      return { ok: true };
    }
    if (room.phase === 'QP_ROUND_SCORES') {
      advanceAfterRoundScores(room, qp.round, broadcast);
      return { ok: true };
    }
    if (room.phase === 'QP_FINAL_WRITING') {
      finishFinalWritingPhase(room, broadcast);
      return { ok: true };
    }
    if (room.phase === 'QP_FINAL_VOTE') {
      resolveFinalRound(room, broadcast);
      return { ok: true };
    }
    if (room.phase === 'QP_FINAL_REVEAL') {
      enterPodiumPhase(room, broadcast);
      return { ok: true };
    }
    return { ok: false };
  }

  return { ok: false, error: 'Acción desconocida de Completa la Frase' };
}

function resetToLobby(room) {
  clearTimer(room);
  room.quiplash = null;
  for (const p of room.players) {
    initPlayer(room, p);
  }
}

function serialize(room, viewerPlayerId) {
  const qp = room.quiplash;
  if (!qp || room.gameMode !== 'quiplash' || room.phase === 'LOBBY') {
    return null;
  }

  const leaderboard = buildLeaderboard(room);
  const out = {
    round: qp.round,
    multiplier: qp.multiplier,
    deadline: qp.deadline,
    serverNow: Date.now(),
    maxAnswerLength: MAX_ANSWER_LENGTH,
    leaderboard
  };

  if (room.phase === 'QP_WRITING') {
    out.writingStatus = room.players.map((p) => {
      const assigned = qp.duels.filter(
        (d) => d.authorAId === p.id || d.authorBId === p.id
      );
      const submittedCount = assigned.filter((d) =>
        d.authorAId === p.id ? d.answerA !== null : d.answerB !== null
      ).length;
      return {
        playerId: p.id,
        name: p.name,
        color: p.color,
        submittedCount,
        totalCount: assigned.length,
        done: assigned.length > 0 && submittedCount === assigned.length
      };
    });

    if (viewerPlayerId) {
      out.myPrompts = qp.duels
        .filter((d) => d.authorAId === viewerPlayerId || d.authorBId === viewerPlayerId)
        .map((d) => ({
          duelId: d.id,
          prompt: d.prompt,
          submitted:
            d.authorAId === viewerPlayerId ? d.answerA !== null : d.answerB !== null
        }));
      out.helperPool = qp.helperPool;
    }
  }

  if (room.phase === 'QP_DUEL_VOTE' || room.phase === 'QP_DUEL_REVEAL') {
    const duel = qp.duels[qp.duelIndex];
    out.duelIndex = qp.duelIndex;
    out.totalDuels = qp.duels.length;

    if (duel) {
      const eligible = getEligibleDuelVoters(room, duel);
      const votedPlayerIds = Object.keys(duel.votes);

      if (room.phase === 'QP_DUEL_VOTE') {
        // Anonymity preserved: zero authorId-to-option mapping exposed!
        out.currentDuel = {
          id: duel.id,
          prompt: duel.prompt,
          options: [
            { key: 'A', text: duel.answerA },
            { key: 'B', text: duel.answerB }
          ],
          participantIds: [duel.authorAId, duel.authorBId].sort(),
          votedPlayerIds,
          totalVoters: eligible.length,
          myVote: viewerPlayerId ? duel.votes[viewerPlayerId] || null : null
        };
      } else {
        const authorA = room.players.find((p) => p.id === duel.authorAId);
        const authorB = room.players.find((p) => p.id === duel.authorBId);
        const res = duel.result || {};
        out.currentDuel = {
          id: duel.id,
          prompt: duel.prompt,
          participantIds: [duel.authorAId, duel.authorBId].sort(),
          votedPlayerIds,
          totalVoters: eligible.length,
          options: [
            {
              key: 'A',
              text: duel.answerA,
              authorId: duel.authorAId,
              authorName: authorA ? authorA.name : 'Jugador',
              authorColor: authorA ? authorA.color : '#f59e0b',
              votes: res.votesA || 0,
              pct: res.pctA || 0,
              points: res.pointsA || 0,
              voters: res.votersA || [],
              isQuiplash: res.quiplashWinner === 'A',
              isWinner: res.winnerSide === 'A'
            },
            {
              key: 'B',
              text: duel.answerB,
              authorId: duel.authorBId,
              authorName: authorB ? authorB.name : 'Jugador',
              authorColor: authorB ? authorB.color : '#10b981',
              votes: res.votesB || 0,
              pct: res.pctB || 0,
              points: res.pointsB || 0,
              voters: res.votersB || [],
              isQuiplash: res.quiplashWinner === 'B',
              isWinner: res.winnerSide === 'B'
            }
          ],
          result: res
        };
      }
    }
  }

  if (room.phase === 'QP_FINAL_WRITING' && qp.finalRound) {
    const fr = qp.finalRound;
    out.finalPrompt = fr.prompt;
    out.writingStatus = room.players.map((p) => {
      const entry = fr.entries.find((e) => e.authorId === p.id);
      const done = Boolean(entry && entry.text !== null);
      return {
        playerId: p.id,
        name: p.name,
        color: p.color,
        submittedCount: done ? 1 : 0,
        totalCount: 1,
        done
      };
    });
    if (viewerPlayerId) {
      const myEntry = fr.entries.find((e) => e.authorId === viewerPlayerId);
      out.myFinalSubmitted = Boolean(myEntry && myEntry.text !== null);
      out.helperPool = qp.helperPool;
    }
  }

  if (room.phase === 'QP_FINAL_VOTE' && qp.finalRound) {
    const fr = qp.finalRound;
    const eligible = getEligibleFinalVoters(room);
    const maxVotes = Math.min(3, Math.max(1, fr.entries.length - 1));
    out.finalPrompt = fr.prompt;
    out.maxVotes = maxVotes;
    out.medalPoints = FINAL_MEDAL_POINTS;
    out.votedPlayerIds = Object.keys(fr.votesByPlayer);
    out.totalVoters = eligible.length;
    out.hasVoted = viewerPlayerId ? Array.isArray(fr.votesByPlayer[viewerPlayerId]) : false;
    out.myPicks = viewerPlayerId ? fr.votesByPlayer[viewerPlayerId] || [] : [];
    // Anonymity preserved: authorId NEVER sent during QP_FINAL_VOTE
    out.entries = fr.entries.map((e) => ({
      entryId: e.entryId,
      text: e.text,
      isMine: Boolean(viewerPlayerId && e.authorId === viewerPlayerId)
    }));
  }

  if (room.phase === 'QP_FINAL_REVEAL' && qp.finalRound) {
    const fr = qp.finalRound;
    out.finalPrompt = fr.prompt;
    out.medalPoints = FINAL_MEDAL_POINTS;
    out.revealedEntries = fr.result ? fr.result.entries : [];
  }

  if (room.phase === 'QP_PODIUM') {
    out.podium = leaderboard.slice(0, 3);
    out.awards = buildAwards(leaderboard);
  }

  return out;
}

module.exports = {
  id: 'quiplash',
  MIN_PLAYERS,
  MAX_PLAYERS,
  MAX_ANSWER_LENGTH,
  initRoom,
  initPlayer,
  startGame,
  handleAction,
  resetToLobby,
  serialize,
  // Exported for deterministic unit tests
  buildRoundDuels,
  promptsData
};
