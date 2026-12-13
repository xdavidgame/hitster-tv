'use strict';

const https = require('https');
const { SONGS, EXPANSIONS, filterByExpansions } = require('../songs');

const CHALLENGE_SECONDS = 10;
const MAX_TOKENS = 5;
const VALID_EXPANSION_IDS = new Set(EXPANSIONS.map((e) => e.id));

// Dual-track media cache (songId -> resolved media object)
const mediaCache = new Map();
const mediaInFlight = new Map();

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
  const stripped = String(title || '').replace(/\([^)]*\)/g, ' ').trim();
  return normalizeText(stripped || title);
}

function expansionsMetadataWithCounts() {
  return EXPANSIONS.map((exp) => ({
    ...exp,
    count: SONGS.filter((s) => s.expansions.includes(exp.id)).length
  }));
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

function checkAllChallengersResponded(room, broadcast) {
  if (room.phase !== 'CHALLENGE' || !room.currentTurn) return;
  const eligible = eligibleChallengers(room);
  const respondedIds = new Set([
    ...room.currentTurn.passedPlayerIds,
    ...room.currentTurn.challenges.map((c) => c.playerId)
  ]);
  const allDone = eligible.every((p) => respondedIds.has(p.id));
  if (allDone) {
    resolveTurn(room, broadcast);
  }
}

function resolveTurn(room, broadcast) {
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

  if (typeof broadcast === 'function') broadcast(room);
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
// Controller Interface
// ============================================================================

function initRoom(room) {
  room.settings = {
    ...(room.settings || {}),
    targetCards: 7,
    expansions: EXPANSIONS.map((e) => e.id)
  };
  room.deck = [];
  room.usedSongIds = new Set();
  room.turnIndex = 0;
  room.roundNumber = 0;
  room.currentTurn = null;
  room.challengeTimer = null;
  room.winner = null;
}

function initPlayer(room, player) {
  player.tokens = 2;
  player.timeline = [];
  if (room.gameMode === 'hitster' && room.phase !== 'LOBBY') {
    const starter = drawSong(room);
    if (starter) player.timeline.push(starter);
  }
}

function updateSettings(room, action) {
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
  return { ok: true };
}

function startGame(room, broadcast) {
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
  if (typeof broadcast === 'function') broadcast(room);
  return { ok: true };
}

function handleAction(room, action, broadcast) {
  const type = action && action.type;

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
      if (typeof broadcast === 'function') broadcast(room);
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
    if (typeof broadcast === 'function') broadcast(room);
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
    if (typeof broadcast === 'function') broadcast(room);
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
        resolveTurn(room, broadcast);
      }, CHALLENGE_SECONDS * 1000);
      if (typeof broadcast === 'function') broadcast(room);
    } else {
      resolveTurn(room, broadcast);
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
    if (typeof broadcast === 'function') broadcast(room);
    checkAllChallengersResponded(room, broadcast);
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
    if (typeof broadcast === 'function') broadcast(room);
    checkAllChallengersResponded(room, broadcast);
    return { ok: true };
  }

  if (type === 'REVEAL_NOW') {
    if (room.phase === 'CHALLENGE') {
      resolveTurn(room, broadcast);
      return { ok: true };
    }
    return { ok: false };
  }

  if (type === 'NEXT_TURN') {
    if (room.phase !== 'REVEAL') return { ok: false };
    room.turnIndex = (room.turnIndex + 1) % Math.max(1, room.players.length);
    startTurn(room);
    if (typeof broadcast === 'function') broadcast(room);
    return { ok: true };
  }

  return { ok: false, error: 'Acción desconocida' };
}

function resetToLobby(room) {
  clearChallengeTimer(room);
  room.currentTurn = null;
  room.winner = null;
  room.roundNumber = 0;
  for (const p of room.players) {
    p.timeline = [];
    p.tokens = 2;
  }
}

function serialize(room) {
  const reveal = room.phase === 'REVEAL' || room.phase === 'FINISHED';
  const activePoolCount = filterByExpansions(room.settings.expansions).length;

  return {
    activePoolCount,
    expansionsCatalog: expansionsMetadataWithCounts(),
    turnIndex: room.turnIndex,
    roundNumber: room.roundNumber,
    deckRemaining: room.deck.length,
    winner: room.winner,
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

async function handlePreviewRequest(req, res, parsedUrl, rooms) {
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
}

function getInfoMetadata() {
  return {
    totalSongs: SONGS.length,
    expansions: expansionsMetadataWithCounts(),
    expansionCount: EXPANSIONS.length
  };
}

module.exports = {
  id: 'hitster',
  initRoom,
  initPlayer,
  updateSettings,
  startGame,
  handleAction,
  resetToLobby,
  serialize,
  handlePreviewRequest,
  resolveSongMedia,
  getInfoMetadata
};
