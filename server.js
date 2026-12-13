'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QR = require('./qr');
const { SONGS, EXPANSIONS, filterByExpansions } = require('./songs');

const PORT = Number(process.env.PORT) || 3000;
const CHALLENGE_SECONDS = 10;
const MAX_TOKENS = 5;
const VALID_EXPANSION_IDS = new Set(EXPANSIONS.map((e) => e.id));

const AVATAR_COLORS = [
  '#f59e0b', // Amber
  '#10b981', // Emerald
  '#ef4444', // Coral Red
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#84cc16', // Lime
  '#ec4899', // Rose
  '#3b82f6'  // Blue
];

// In-memory rooms & dual-track media cache (songId -> Promise / resolved media object)
const rooms = new Map();
const mediaCache = new Map();
const mediaInFlight = new Map();

function getLanIPv4() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        candidates.push(net.address);
      }
    }
  }
  const preferred = candidates.find(
    (ip) => ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)
  );
  return preferred || candidates[0] || 'localhost';
}

function resolveBaseOrigin(req) {
  if (process.env.PUBLIC_URL) {
    return process.env.PUBLIC_URL.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`)
    .split(',')[0]
    .trim();

  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader)) {
    const lanIp = getLanIPv4();
    const portPart = hostHeader.includes(':') ? hostHeader.slice(hostHeader.indexOf(':')) : `:${PORT}`;
    return `${proto}://${lanIp}${portPart}`;
  }
  return `${proto}://${hostHeader}`;
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return 'HITS';
}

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

function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanSongTitle(title) {
  // Strip parenthetical remarks like "(A Deal with God)" or "(I Can't Get No)" only when needed
  const stripped = String(title || '').replace(/\([^)]*\)/g, ' ').trim();
  return normalizeText(stripped || title);
}

function expansionsMetadataWithCounts() {
  return EXPANSIONS.map((exp) => ({
    ...exp,
    count: SONGS.filter((s) => s.expansions.includes(exp.id)).length
  }));
}

function createRoom(requestedCode) {
  const code =
    requestedCode && /^[A-Z0-9]{3,6}$/.test(requestedCode)
      ? requestedCode
      : generateRoomCode();

  if (rooms.has(code)) return rooms.get(code);

  const room = {
    code,
    createdAt: Date.now(),
    phase: 'LOBBY', // LOBBY | TURN | CHALLENGE | REVEAL | FINISHED
    settings: {
      targetCards: 7,
      expansions: EXPANSIONS.map((e) => e.id) // All 9 combinable expansions active by default
    },
    players: [],
    hostPlayerId: null,
    deck: [],
    usedSongIds: new Set(),
    turnIndex: 0,
    roundNumber: 0,
    currentTurn: null,
    challengeTimer: null,
    winner: null,
    clients: new Set()
  };

  rooms.set(code, room);
  return room;
}

function getOrCreateDefaultRoom(codeParam) {
  if (codeParam) {
    const clean = String(codeParam).trim().toUpperCase();
    if (rooms.has(clean)) return rooms.get(clean);
    if (/^[A-Z0-9]{3,6}$/.test(clean)) return createRoom(clean);
  }
  if (rooms.size > 0) {
    let latest = null;
    for (const r of rooms.values()) {
      if (!latest || r.createdAt > latest.createdAt) latest = r;
    }
    return latest;
  }
  return createRoom();
}

function prewarmDeckMedia(room, count) {
  const n = Math.min(count || 2, room.deck.length);
  for (let i = 0; i < n; i++) {
    const upcoming = room.deck[room.deck.length - 1 - i];
    if (upcoming) {
      resolveSongMedia(upcoming).catch(() => {});
    }
  }
}

function drawSong(room) {
  const activePool = filterByExpansions(room.settings.expansions);
  if (room.deck.length === 0) {
    const unused = activePool.filter((s) => !room.usedSongIds.has(s.id));
    if (unused.length === 0) {
      room.usedSongIds.clear();
      room.deck = shuffle(activePool);
    } else {
      room.deck = shuffle(unused);
    }
  }
  const song = room.deck.pop();
  if (song) room.usedSongIds.add(song.id);
  prewarmDeckMedia(room, 2);
  return song;
}

function buildBonusOptions(room, targetSong) {
  const activePool = filterByExpansions(room.settings.expansions).filter(
    (s) => s.id !== targetSong.id
  );
  const fallbackPool = SONGS.filter((s) => s.id !== targetSong.id);
  const source = activePool.length >= 3 ? activePool : fallbackPool;

  const sameLangNearby = shuffle(
    source.filter((s) => s.lang === targetSong.lang && Math.abs(s.year - targetSong.year) <= 15)
  );
  const nearby = shuffle(
    source.filter((s) => !sameLangNearby.includes(s) && Math.abs(s.year - targetSong.year) <= 18)
  );
  const rest = shuffle(
    source.filter((s) => !sameLangNearby.includes(s) && !nearby.includes(s))
  );

  const picks = sameLangNearby.concat(nearby, rest).slice(0, 3);
  return shuffle([targetSong, ...picks]).map((s) => ({
    id: s.id,
    title: s.title,
    artist: s.artist,
    label: `${s.title} — ${s.artist}`
  }));
}

function isValidPlacement(timeline, slotIndex, year) {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > timeline.length) {
    return false;
  }
  const prevOk = slotIndex === 0 || timeline[slotIndex - 1].year <= year;
  const nextOk = slotIndex === timeline.length || year <= timeline[slotIndex].year;
  return prevOk && nextOk;
}

function insertCardSorted(timeline, card, preferredSlot) {
  if (
    typeof preferredSlot === 'number' &&
    isValidPlacement(timeline, preferredSlot, card.year)
  ) {
    timeline.splice(preferredSlot, 0, card);
    return preferredSlot;
  }
  let idx = 0;
  while (idx < timeline.length && timeline[idx].year <= card.year) {
    idx++;
  }
  timeline.splice(idx, 0, card);
  return idx;
}

function clearChallengeTimer(room) {
  if (room.challengeTimer) {
    clearTimeout(room.challengeTimer);
    room.challengeTimer = null;
  }
}

function startTurn(room) {
  clearChallengeTimer(room);
  if (room.players.length === 0) return;

  room.turnIndex = room.turnIndex % room.players.length;
  const activePlayer = room.players[room.turnIndex];
  const song = drawSong(room);

  if (song) {
    resolveSongMedia(song).catch(() => {});
  }

  room.phase = 'TURN';
  room.roundNumber += 1;
  room.currentTurn = {
    playerId: activePlayer.id,
    song,
    bonusOptions: song ? buildBonusOptions(room, song) : [],
    previewSlot: Math.floor(activePlayer.timeline.length / 2),
    lockedSlot: null,
    bonusChoiceId: null,
    challenges: [],
    passedPlayerIds: [],
    challengeDeadline: null,
    result: null
  };
}

function eligibleChallengers(room) {
  if (!room.currentTurn) return [];
  const activeId = room.currentTurn.playerId;
  return room.players.filter((p) => p.id !== activeId && p.tokens > 0 && p.connected !== false);
}

function checkAllChallengersResponded(room) {
  if (room.phase !== 'CHALLENGE' || !room.currentTurn) return;
  const eligible = eligibleChallengers(room);
  const respondedIds = new Set([
    ...room.currentTurn.passedPlayerIds,
    ...room.currentTurn.challenges.map((c) => c.playerId)
  ]);
  const allDone = eligible.every((p) => respondedIds.has(p.id));
  if (allDone) {
    resolveTurn(room);
  }
}

function resolveTurn(room) {
  clearChallengeTimer(room);
  if (!room.currentTurn) return;

  const turn = room.currentTurn;
  const activePlayer = room.players.find((p) => p.id === turn.playerId);
  if (!activePlayer || !turn.song) return;

  const song = turn.song;
  const snapshotTimeline = activePlayer.timeline.slice();
  const activeCorrect = isValidPlacement(snapshotTimeline, turn.lockedSlot, song.year);
  const bonusCorrect = Boolean(turn.bonusChoiceId && turn.bonusChoiceId === song.id);

  let cardWinnerId = null;
  let cardWinnerName = null;
  let stolenBy = null;

  if (activeCorrect) {
    insertCardSorted(activePlayer.timeline, song, turn.lockedSlot);
    cardWinnerId = activePlayer.id;
    cardWinnerName = activePlayer.name;
  } else {
    for (const ch of turn.challenges) {
      if (isValidPlacement(snapshotTimeline, ch.slot, song.year)) {
        const challenger = room.players.find((p) => p.id === ch.playerId);
        if (challenger) {
          insertCardSorted(challenger.timeline, song);
          cardWinnerId = challenger.id;
          cardWinnerName = challenger.name;
          stolenBy = {
            playerId: challenger.id,
            playerName: challenger.name,
            slot: ch.slot
          };
          break;
        }
      }
    }
  }

  let tokenEarned = false;
  if (bonusCorrect && activePlayer.tokens < MAX_TOKENS) {
    activePlayer.tokens += 1;
    tokenEarned = true;
  }

  turn.result = {
    activeCorrect,
    bonusCorrect,
    tokenEarned,
    cardWinnerId,
    cardWinnerName,
    stolenBy,
    correctYear: song.year
  };

  const winningPlayer = room.players.find(
    (p) => p.timeline.length >= room.settings.targetCards
  );

  if (winningPlayer) {
    room.phase = 'FINISHED';
    room.winner = {
      id: winningPlayer.id,
      name: winningPlayer.name,
      color: winningPlayer.color,
      cards: winningPlayer.timeline.length
    };
  } else {
    room.phase = 'REVEAL';
  }

  broadcastRoom(room);
}

function serializeSongForPhase(song, reveal) {
  if (!song) return null;
  const cached = mediaCache.get(song.id) || {};
  if (reveal) {
    return {
      id: song.id,
      year: song.year,
      title: song.title,
      artist: song.artist,
      lang: song.lang,
      movie: song.movie || null,
      expansions: song.expansions,
      originalUrl: cached.originalUrl || null,
      youtubeOriginalId: cached.youtubeOriginalId || null,
      artworkUrl: cached.artworkUrl || null
    };
  }
  return {
    id: song.id,
    lang: song.lang,
    instrumentalUrl: cached.instrumentalUrl || null,
    youtubeKaraokeId: cached.youtubeKaraokeId || null
  };
}

function serializeRoom(room) {
  const reveal = room.phase === 'REVEAL' || room.phase === 'FINISHED';
  const activePoolCount = filterByExpansions(room.settings.expansions).length;

  return {
    code: room.code,
    phase: room.phase,
    settings: room.settings,
    activePoolCount,
    expansionsCatalog: expansionsMetadataWithCounts(),
    hostPlayerId: room.hostPlayerId,
    turnIndex: room.turnIndex,
    roundNumber: room.roundNumber,
    deckRemaining: room.deck.length,
    winner: room.winner,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      tokens: p.tokens,
      connected: p.connected,
      cardCount: p.timeline.length,
      timeline: p.timeline.map((c) => ({
        id: c.id,
        year: c.year,
        title: c.title,
        artist: c.artist,
        movie: c.movie || null
      }))
    })),
    currentTurn: room.currentTurn
      ? {
          playerId: room.currentTurn.playerId,
          song: serializeSongForPhase(room.currentTurn.song, reveal),
          bonusOptions: room.currentTurn.bonusOptions,
          previewSlot: room.currentTurn.previewSlot,
          lockedSlot: room.currentTurn.lockedSlot,
          bonusChoiceId: room.currentTurn.bonusChoiceId,
          challenges: room.currentTurn.challenges,
          passedPlayerIds: room.currentTurn.passedPlayerIds,
          challengeDeadline: room.currentTurn.challengeDeadline,
          result: room.currentTurn.result
        }
      : null
  };
}

function handleAction(room, action) {
  const type = action && action.type;
  if (!type) return { ok: false, error: 'Acción inválida' };

  if (type === 'JOIN_PLAYER') {
    const rawName = String(action.name || '').trim().slice(0, 18);
    if (!rawName) return { ok: false, error: 'Escribe tu nombre' };

    let player = action.playerId
      ? room.players.find((p) => p.id === action.playerId)
      : null;

    if (player) {
      player.name = rawName;
      player.connected = true;
      if (action.color) player.color = action.color;
    } else {
      const id = action.playerId || 'p_' + crypto.randomBytes(6).toString('hex');
      const color =
        action.color || AVATAR_COLORS[room.players.length % AVATAR_COLORS.length];
      const initialTimeline = [];
      if (room.phase !== 'LOBBY') {
        const starter = drawSong(room);
        if (starter) initialTimeline.push(starter);
      }
      player = {
        id,
        name: rawName,
        color,
        tokens: 2,
        timeline: initialTimeline,
        connected: true
      };
      room.players.push(player);
    }

    if (!room.hostPlayerId || !room.players.some((p) => p.id === room.hostPlayerId)) {
      room.hostPlayerId = player.id;
    }

    broadcastRoom(room);
    return { ok: true, playerId: player.id, state: serializeRoom(room) };
  }

  if (type === 'REMOVE_PLAYER') {
    if (room.phase !== 'LOBBY') return { ok: false, error: 'La partida ya comenzó' };
    room.players = room.players.filter((p) => p.id !== action.targetPlayerId);
    if (room.hostPlayerId === action.targetPlayerId) {
      room.hostPlayerId = room.players[0] ? room.players[0].id : null;
    }
    broadcastRoom(room);
    return { ok: true };
  }

  if (type === 'UPDATE_SETTINGS') {
    if (room.phase !== 'LOBBY') return { ok: false, error: 'Solo configurable en sala' };
    if ([5, 7, 10].includes(Number(action.targetCards))) {
      room.settings.targetCards = Number(action.targetCards);
    }
    if (Array.isArray(action.expansions)) {
      const cleaned = Array.from(
        new Set(action.expansions.filter((id) => VALID_EXPANSION_IDS.has(id)))
      );
      if (cleaned.length === 0) {
        return { ok: false, error: 'Activa al menos 1 expansión musical' };
      }
      room.settings.expansions = cleaned;
    }
    if (action.toggleExpansion && VALID_EXPANSION_IDS.has(action.toggleExpansion)) {
      const id = action.toggleExpansion;
      const set = new Set(room.settings.expansions);
      if (set.has(id)) {
        if (set.size <= 1) {
          return { ok: false, error: 'Debe quedar al menos 1 expansión activa' };
        }
        set.delete(id);
      } else {
        set.add(id);
      }
      room.settings.expansions = Array.from(set);
    }
    broadcastRoom(room);
    return { ok: true };
  }

  if (type === 'START_GAME') {
    if (room.players.length < 1) {
      return { ok: false, error: 'Se necesita al menos 1 jugador para empezar' };
    }
    const pool = filterByExpansions(room.settings.expansions);
    if (pool.length < room.players.length + 2) {
      return { ok: false, error: 'Selecciona más expansiones para jugar' };
    }

    clearChallengeTimer(room);
    room.usedSongIds = new Set();
    room.deck = shuffle(pool);
    room.winner = null;
    room.roundNumber = 0;
    room.turnIndex = 0;

    for (const p of room.players) {
      p.tokens = 2;
      const starter = drawSong(room);
      p.timeline = starter ? [starter] : [];
    }

    startTurn(room);
    broadcastRoom(room);
    return { ok: true };
  }

  if (type === 'PREVIEW_SLOT') {
    if (room.phase !== 'TURN' || !room.currentTurn) return { ok: false };
    if (action.playerId !== room.currentTurn.playerId) return { ok: false };
    const player = room.players.find((p) => p.id === action.playerId);
    const slot = Number(action.slot);
    if (player && Number.isInteger(slot) && slot >= 0 && slot <= player.timeline.length) {
      room.currentTurn.previewSlot = slot;
      if (action.bonusChoiceId !== undefined) {
        room.currentTurn.bonusChoiceId = action.bonusChoiceId;
      }
      broadcastRoom(room);
    }
    return { ok: true };
  }

  if (type === 'SKIP_SONG') {
    if (room.phase !== 'TURN' || !room.currentTurn) return { ok: false };
    const isTvOverride = Boolean(action.fromTv);
    if (!isTvOverride && action.playerId !== room.currentTurn.playerId) {
      return { ok: false, error: 'No es tu turno' };
    }
    const player = room.players.find((p) => p.id === room.currentTurn.playerId);
    if (!player) return { ok: false };

    if (!isTvOverride) {
      if (player.tokens < 1) {
        return { ok: false, error: 'Necesitas 1 ficha Hitster para cambiar canción' };
      }
      player.tokens -= 1;
    }

    const nextSong = drawSong(room);
    if (nextSong) resolveSongMedia(nextSong).catch(() => {});
    room.currentTurn.song = nextSong;
    room.currentTurn.bonusOptions = nextSong ? buildBonusOptions(room, nextSong) : [];
    room.currentTurn.bonusChoiceId = null;
    broadcastRoom(room);
    return { ok: true };
  }

  if (type === 'BUY_FREE_CARD') {
    if (room.phase !== 'TURN' || !room.currentTurn) return { ok: false };
    if (action.playerId !== room.currentTurn.playerId) {
      return { ok: false, error: 'Solo puedes canjear fichas en tu turno' };
    }
    const player = room.players.find((p) => p.id === action.playerId);
    if (!player || player.tokens < 3) {
      return { ok: false, error: 'Necesitas 3 fichas para comprar una carta' };
    }
    player.tokens -= 3;
    const freeCard = drawSong(room);
    if (freeCard) {
      insertCardSorted(player.timeline, freeCard);
    }
    if (player.timeline.length >= room.settings.targetCards) {
      room.phase = 'FINISHED';
      room.winner = {
        id: player.id,
        name: player.name,
        color: player.color,
        cards: player.timeline.length
      };
    }
    broadcastRoom(room);
    return { ok: true };
  }

  if (type === 'LOCK_PLACEMENT') {
    if (room.phase !== 'TURN' || !room.currentTurn) return { ok: false };
    if (action.playerId !== room.currentTurn.playerId) {
      return { ok: false, error: 'No es tu turno' };
    }
    const player = room.players.find((p) => p.id === action.playerId);
    const slot = Number(action.slot);
    if (!player || !Number.isInteger(slot) || slot < 0 || slot > player.timeline.length) {
      return { ok: false, error: 'Elige una posición válida' };
    }

    room.currentTurn.previewSlot = slot;
    room.currentTurn.lockedSlot = slot;
    if (action.bonusChoiceId) {
      room.currentTurn.bonusChoiceId = action.bonusChoiceId;
    }

    const challengers = eligibleChallengers(room);
    if (challengers.length > 0) {
      room.phase = 'CHALLENGE';
      room.currentTurn.challengeDeadline = Date.now() + CHALLENGE_SECONDS * 1000;
      clearChallengeTimer(room);
      room.challengeTimer = setTimeout(() => {
        resolveTurn(room);
      }, CHALLENGE_SECONDS * 1000);
      broadcastRoom(room);
    } else {
      resolveTurn(room);
    }
    return { ok: true };
  }

  if (type === 'SUBMIT_CHALLENGE') {
    if (room.phase !== 'CHALLENGE' || !room.currentTurn) return { ok: false };
    const turn = room.currentTurn;
    if (action.playerId === turn.playerId) return { ok: false };

    const challenger = room.players.find((p) => p.id === action.playerId);
    const activePlayer = room.players.find((p) => p.id === turn.playerId);
    if (!challenger || !activePlayer) return { ok: false };
    if (challenger.tokens < 1) {
      return { ok: false, error: 'No tienes fichas para robar' };
    }
    if (turn.challenges.some((c) => c.playerId === challenger.id)) {
      return { ok: false, error: 'Ya enviaste tu robo' };
    }

    const slot = Number(action.slot);
    if (
      !Number.isInteger(slot) ||
      slot < 0 ||
      slot > activePlayer.timeline.length ||
      slot === turn.lockedSlot
    ) {
      return { ok: false, error: 'Elige una posición distinta a la del jugador activo' };
    }
    if (turn.challenges.some((c) => c.slot === slot)) {
      return { ok: false, error: 'Otro jugador ya reclamó esa posición' };
    }

    challenger.tokens -= 1;
    turn.challenges.push({
      playerId: challenger.id,
      playerName: challenger.name,
      playerColor: challenger.color,
      slot
    });
    broadcastRoom(room);
    checkAllChallengersResponded(room);
    return { ok: true };
  }

  if (type === 'PASS_CHALLENGE') {
    if (room.phase !== 'CHALLENGE' || !room.currentTurn) return { ok: false };
    if (
      action.playerId &&
      !room.currentTurn.passedPlayerIds.includes(action.playerId)
    ) {
      room.currentTurn.passedPlayerIds.push(action.playerId);
    }
    broadcastRoom(room);
    checkAllChallengersResponded(room);
    return { ok: true };
  }

  if (type === 'REVEAL_NOW') {
    if (room.phase === 'CHALLENGE') {
      resolveTurn(room);
      return { ok: true };
    }
    return { ok: false };
  }

  if (type === 'NEXT_TURN') {
    if (room.phase !== 'REVEAL') return { ok: false };
    room.turnIndex = (room.turnIndex + 1) % Math.max(1, room.players.length);
    startTurn(room);
    broadcastRoom(room);
    return { ok: true };
  }

  if (type === 'RESET_LOBBY') {
    clearChallengeTimer(room);
    room.phase = 'LOBBY';
    room.currentTurn = null;
    room.winner = null;
    room.roundNumber = 0;
    for (const p of room.players) {
      p.timeline = [];
      p.tokens = 2;
    }
    broadcastRoom(room);
    return { ok: true };
  }

  return { ok: false, error: 'Acción desconocida' };
}

// ============================================================================
// Dual-Track Real Audio Engine (iTunes + YouTube Karaoke/Instrumental & Original)
// NO synthesizer, NO vocal filter DSP.
// ============================================================================

function searchItunesApi(term, extraParams) {
  const url =
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}` +
    `&media=music&entity=song&country=MX&limit=25${extraParams || ''}`;

  return new Promise((resolve) => {
    const req = https.get(url, { timeout: 4000 }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        resolve([]);
        return;
      }
      let raw = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        raw += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(raw);
          resolve(Array.isArray(parsed.results) ? parsed.results : []);
        } catch (_err) {
          resolve([]);
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      resolve([]);
    });
    req.on('error', () => resolve([]));
  });
}

function searchYouTubeVideoId(query) {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  return new Promise((resolve) => {
    const req = https.get(
      url,
      {
        timeout: 4000,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
          'Accept-Language': 'es-MX,es;q=0.9,en;q=0.8'
        }
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          resolve(null);
          return;
        }
        let html = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          html += chunk;
          // Early exit once first videoId appears to minimize bandwidth & latency
          const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
          if (match) {
            req.destroy();
            resolve(match[1]);
          }
        });
        res.on('end', () => {
          const match = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
          resolve(match ? match[1] : null);
        });
      }
    );

    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

const KARAOKE_KEYWORDS =
  /\b(karaoke|instrumental|pista|pistas|sin voz|backing|play ?backs?|tribute|originally performed|in the style of|made famous by|piano|orchestra|string quartet|acoustic instrumental|8 ?bit|lullaby)\b/;

const VOCAL_GUIDE_EXCLUDE =
  /\b(with vocal|with vocals|with background vocal|with lead vocal|vocal version|lead vocal|guide vocal|demo vocal|con voz)\b/;

function pickOriginalTrack(results, song) {
  const artistPrimary = normalizeText(song.artist.split(/[&/,]|ft\.|feat\./i)[0]);
  const cleanTitle = cleanSongTitle(song.title);

  const nonKaraoke = results.filter((r) => {
    if (!r.previewUrl) return false;
    const meta = normalizeText(
      [r.trackName, r.artistName, r.collectionName, r.primaryGenreName].join(' ')
    );
    return !/\b(karaoke|tribute|in the style of|originally performed|made famous by|play ?backs?)\b/.test(
      meta
    );
  });

  const exactArtistAndTitle = nonKaraoke.find((r) => {
    const t = normalizeText(r.trackName);
    const a = normalizeText(r.artistName);
    return a.includes(artistPrimary) && (t.includes(cleanTitle) || cleanTitle.includes(t));
  });
  if (exactArtistAndTitle) return exactArtistAndTitle;

  const exactArtist = nonKaraoke.find((r) =>
    normalizeText(r.artistName).includes(artistPrimary)
  );
  if (exactArtist) return exactArtist;

  return nonKaraoke[0] || results.find((r) => r.previewUrl) || null;
}

function pickInstrumentalOrKaraokeTrack(results, song, originalPreviewUrl) {
  const cleanTitle = cleanSongTitle(song.title);
  const fullNormTitle = normalizeText(song.title);
  const artistPrimary = normalizeText(song.artist.split(/[&/,]|ft\.|feat\./i)[0]);

  const seenUrls = new Set();
  const candidates = [];

  for (const r of results) {
    if (!r.previewUrl || r.previewUrl === originalPreviewUrl) continue;
    if (seenUrls.has(r.previewUrl)) continue;
    seenUrls.add(r.previewUrl);

    const trackNorm = normalizeText(r.trackName);
    const matchesTitle =
      (cleanTitle.length >= 3 && trackNorm.includes(cleanTitle)) ||
      trackNorm.includes(fullNormTitle);
    if (!matchesTitle) continue;

    const meta = normalizeText(
      [r.trackName, r.artistName, r.collectionName, r.primaryGenreName].join(' ')
    );
    if (VOCAL_GUIDE_EXCLUDE.test(meta)) continue;

    const isKaraokeOrInst = KARAOKE_KEYWORDS.test(meta);
    const artistNorm = normalizeText(r.artistName);
    const isOriginalArtist =
      artistPrimary.length > 0 &&
      (artistNorm === artistPrimary || artistNorm.startsWith(artistPrimary + ' '));

    // If credited to original artist, only allow if track title explicitly says instrumental/karaoke
    if (isOriginalArtist && !/\b(instrumental|karaoke|backing|pista|sin voz)\b/.test(trackNorm)) {
      continue;
    }

    if (!isKaraokeOrInst) continue;

    let score = 0;
    if (meta.includes(artistPrimary)) score += 12;
    if (/\b(karaoke|instrumental|pista|sin voz)\b/.test(meta)) score += 6;
    if (/\b(originally performed|in the style of|made famous by)\b/.test(meta)) score += 5;
    if (trackNorm.startsWith(cleanTitle)) score += 3;
    if (!/\b(live|en vivo)\b/.test(trackNorm)) score += 2;

    candidates.push({ r, score });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.length > 0 ? candidates[0].r : null;
}

async function resolveSongMedia(song) {
  if (mediaCache.has(song.id)) {
    return mediaCache.get(song.id);
  }
  if (mediaInFlight.has(song.id)) {
    return mediaInFlight.get(song.id);
  }

  const cleanTitle = cleanSongTitle(song.title);

  const task = (async () => {
    const [origResults, karResults, instResults, ytKaraokeId, ytOriginalId] =
      await Promise.all([
        searchItunesApi(`${song.title} ${song.artist}`),
        searchItunesApi(`${song.title} karaoke`),
        searchItunesApi(`${song.title} instrumental`),
        searchYouTubeVideoId(`${song.title} ${song.artist} karaoke instrumental sin voz`),
        searchYouTubeVideoId(`${song.title} ${song.artist} official audio`)
      ]);

    let extraKar = [];
    if (cleanTitle !== normalizeText(song.title)) {
      extraKar = await searchItunesApi(`${cleanTitle} karaoke`);
    }

    const originalTrack = pickOriginalTrack(origResults, song);
    const originalUrl = originalTrack ? originalTrack.previewUrl : null;
    const artworkUrl =
      originalTrack && originalTrack.artworkUrl100
        ? originalTrack.artworkUrl100.replace('100x100bb', '400x400bb')
        : null;

    let karaokeTrack = pickInstrumentalOrKaraokeTrack(
      [...karResults, ...instResults, ...extraKar],
      song,
      originalUrl
    );

    if (!karaokeTrack && cleanTitle) {
      const asciiKar = await searchItunesApi(`${cleanTitle} instrumental`);
      karaokeTrack = pickInstrumentalOrKaraokeTrack(asciiKar, song, originalUrl);
    }

    const entry = {
      instrumentalUrl: karaokeTrack ? karaokeTrack.previewUrl : null,
      instrumentalSource: karaokeTrack
        ? `${karaokeTrack.trackName} · ${karaokeTrack.artistName}`
        : null,
      youtubeKaraokeId: ytKaraokeId || null,
      originalUrl,
      youtubeOriginalId: ytOriginalId || null,
      artworkUrl
    };

    if (entry.instrumentalUrl || entry.youtubeKaraokeId || entry.originalUrl) {
      mediaCache.set(song.id, entry);
    }
    mediaInFlight.delete(song.id);
    return entry;
  })();

  mediaInFlight.set(song.id, task);
  return task;
}

// ============================================================================
// Minimal RFC 6455 WebSocket implementation (zero external dependencies)
// ============================================================================

function encodeWsFrame(payloadStr) {
  const payload = Buffer.from(payloadStr, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function broadcastRoom(room) {
  const frame = encodeWsFrame(
    JSON.stringify({ type: 'STATE', state: serializeRoom(room) })
  );
  for (const client of room.clients) {
    if (!client.destroyed && client.writable) {
      try {
        client.write(frame);
      } catch (_e) {
        room.clients.delete(client);
      }
    } else {
      room.clients.delete(client);
    }
  }
}

function attachWebSocket(server) {
  server.on('upgrade', (req, socket) => {
    const parsedUrl = new URL(req.url, 'http://localhost');
    if (parsedUrl.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');

    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    const room = getOrCreateDefaultRoom(parsedUrl.searchParams.get('room'));
    const playerId = parsedUrl.searchParams.get('playerId') || null;
    socket._room = room;
    socket._playerId = playerId;
    room.clients.add(socket);

    if (playerId) {
      const p = room.players.find((pl) => pl.id === playerId);
      if (p) {
        p.connected = true;
        broadcastRoom(room);
      }
    }

    socket.write(
      encodeWsFrame(
        JSON.stringify({
          type: 'STATE',
          state: serializeRoom(room)
        })
      )
    );

    let buffer = Buffer.alloc(0);

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const firstByte = buffer[0];
        const secondByte = buffer[1];
        const opcode = firstByte & 0x0f;
        const masked = (secondByte & 0x80) !== 0;
        let payloadLen = secondByte & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (buffer.length < 4) return;
          payloadLen = buffer.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (buffer.length < 10) return;
          payloadLen = Number(buffer.readBigUInt64BE(2));
          offset = 10;
        }

        const maskBytes = masked ? 4 : 0;
        if (buffer.length < offset + maskBytes + payloadLen) return;

        let payload = buffer.slice(offset + maskBytes, offset + maskBytes + payloadLen);
        if (masked) {
          const mask = buffer.slice(offset, offset + 4);
          payload = Buffer.from(payload);
          for (let i = 0; i < payload.length; i++) {
            payload[i] ^= mask[i & 3];
          }
        }
        buffer = buffer.slice(offset + maskBytes + payloadLen);

        if (opcode === 0x8) {
          socket.end();
          return;
        }
        if (opcode === 0x9) {
          const pong = Buffer.concat([Buffer.from([0x8a, payload.length]), payload]);
          socket.write(pong);
          continue;
        }
        if (opcode === 0x1) {
          try {
            const msg = JSON.parse(payload.toString('utf8'));
            if (msg.playerId && !socket._playerId) {
              socket._playerId = msg.playerId;
            }
            const res = handleAction(room, msg);
            socket.write(
              encodeWsFrame(
                JSON.stringify({
                  type: 'ACK',
                  reqId: msg.reqId || null,
                  ...res
                })
              )
            );
          } catch (_err) {}
        }
      }
    });

    const cleanup = () => {
      room.clients.delete(socket);
      if (socket._playerId) {
        const p = room.players.find((pl) => pl.id === socket._playerId);
        if (p) {
          p.connected = false;
          broadcastRoom(room);
        }
      }
    };

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  });
}

function sendFile(res, filename, contentType) {
  const filePath = path.join(__dirname, filename);
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Archivo no encontrado');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });
    res.end(content);
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 65536) {
        req.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, 'http://localhost');
  const pathname = parsedUrl.pathname;

  if (pathname === '/' || pathname === '/tv' || pathname === '/tv.html') {
    sendFile(res, 'tv.html', 'text/html; charset=utf-8');
    return;
  }

  if (pathname === '/play' || pathname === '/play.html') {
    sendFile(res, 'play.html', 'text/html; charset=utf-8');
    return;
  }

  if (pathname === '/qr.js') {
    sendFile(res, 'qr.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/songs.js') {
    sendFile(res, 'songs.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/api/info') {
    const room = getOrCreateDefaultRoom(parsedUrl.searchParams.get('room'));
    const origin = resolveBaseOrigin(req);
    const joinUrl = `${origin}/play?room=${encodeURIComponent(room.code)}`;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        roomCode: room.code,
        origin,
        joinUrl,
        lanIp: getLanIPv4(),
        port: PORT,
        totalSongs: SONGS.length,
        expansions: expansionsMetadataWithCounts()
      })
    );
    return;
  }

  if (pathname === '/api/qr.svg') {
    const room = getOrCreateDefaultRoom(parsedUrl.searchParams.get('room'));
    const origin = resolveBaseOrigin(req);
    const targetText =
      parsedUrl.searchParams.get('text') ||
      `${origin}/play?room=${encodeURIComponent(room.code)}`;
    const svg = QR.toSVG(targetText, {
      size: Number(parsedUrl.searchParams.get('size')) || 260,
      margin: 3,
      dark: '#111318',
      light: '#ffffff'
    });
    res.writeHead(200, {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'no-cache'
    });
    res.end(svg);
    return;
  }

  if (pathname === '/api/preview') {
    const songId = parsedUrl.searchParams.get('id');
    const mode = parsedUrl.searchParams.get('mode') === 'original' ? 'original' : 'guess';
    const roomParam = parsedUrl.searchParams.get('room');
    const room = roomParam ? rooms.get(String(roomParam).toUpperCase()) : null;

    const song = SONGS.find((s) => s.id === songId);
    if (!song) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Canción no encontrada' }));
      return;
    }

    // Prevent leaking original vocal track during guessing phase
    const allowOriginal =
      mode === 'original' &&
      (!room || room.phase === 'REVEAL' || room.phase === 'FINISHED');

    const media = await resolveSongMedia(song);

    if (allowOriginal) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: Boolean(media.originalUrl || media.youtubeOriginalId),
          id: song.id,
          mode: 'original',
          previewUrl: media.originalUrl,
          youtubeId: media.youtubeOriginalId,
          artworkUrl: media.artworkUrl
        })
      );
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: Boolean(media.instrumentalUrl || media.youtubeKaraokeId),
        id: song.id,
        mode: 'guess',
        previewUrl: media.instrumentalUrl,
        youtubeId: media.youtubeKaraokeId
      })
    );
    return;
  }

  if (pathname === '/api/state') {
    const room = getOrCreateDefaultRoom(parsedUrl.searchParams.get('room'));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, state: serializeRoom(room) }));
    return;
  }

  if (pathname === '/api/action' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const room = getOrCreateDefaultRoom(body.room || parsedUrl.searchParams.get('room'));
      const result = handleAction(room, body);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ...result, state: serializeRoom(room) }));
    } catch (_err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Solicitud inválida' }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('No encontrado');
});

attachWebSocket(server);

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = getLanIPv4();
  console.log(`\n🎵 Hitster TV listo! (${SONGS.length} éxitos en ${EXPANSIONS.length} expansiones)`);
  console.log(`   📺 Pantalla TV:    http://localhost:${PORT}/tv`);
  console.log(`   📱 Móviles (LAN):  http://${lanIp}:${PORT}/play\n`);
});
