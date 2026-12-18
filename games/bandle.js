'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const { SONGS } = require('../songs');
const hitster = require('./hitster');
const {
  isCdnEnabled,
  fetchAndCacheStemFile,
  prewarmTrackStems,
  countValidStemFolders,
  STEMS_CDN_BASE
} = require('../scripts/ensure_stems');

const ROOT_DIR = path.resolve(__dirname, '..');
const CATALOG_PATH = path.join(ROOT_DIR, 'data', 'multitracks_catalog.json');
const STEMS_DIR = path.join(ROOT_DIR, 'public', 'stems');

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 12;
const VALID_ROUNDS = [5, 10, 20];
const DEFAULT_ROUNDS = 10;
const TOTAL_ROUNDS = DEFAULT_ROUNDS;
const TOTAL_STAGES = 6;

const LOADING_GRACE_SEC = 10;
const STAGE_POINTS = [0, 1200, 1000, 800, 600, 400, 200];
const STAGE_SEC_FULL = 15;
const STAGE_SEC_PREVIEW = 15;
const REVEAL_SECONDS = 8;

const STAGES_META = [
  { stage: 1, key: 'kick', label: 'Bombo y Pulso', icon: '🥁', points: 1200 },
  { stage: 2, key: 'drums', label: 'Batería Completa', icon: '🪘', points: 1000 },
  { stage: 3, key: 'bass', label: '+ Línea de Bajo', icon: '🎸', points: 800 },
  { stage: 4, key: 'harmony', label: '+ Acompañamiento', icon: '🎹', points: 600 },
  { stage: 5, key: 'lead', label: '+ Riff / Sinte Líder', icon: '⚡', points: 400 },
  { stage: 6, key: 'master', label: 'Master Completo', icon: '🔥', points: 200 }
];

const VALID_STEMS = new Set(['drums', 'bass', 'other', 'vocals', 'keys', 'rhythm', 'guitar']);

const BANDLE_GENRES = [
  { id: 'rock', label: 'Rock', icon: '🎸' },
  { id: 'pop_rock', label: 'Pop / Pop-Rock', icon: '🎤' },
  { id: 'alternativo', label: 'Alternativo / Grunge', icon: '⚡' },
  { id: 'metal', label: 'Metal / Nu-Metal', icon: '🤘' },
  { id: 'punk', label: 'Punk / Emo', icon: '🔥' },
  { id: 'dance_funk', label: 'Dance / Disco / Funk', icon: '🕺' },
  { id: 'latina', label: 'Fiesta Latina', icon: '💃' },
  { id: 'baladas', label: 'Baladas / Cortavenas', icon: '💔' },
  { id: 'soundtracks', label: 'Soundtracks', icon: '🎬' }
];
const VALID_BANDLE_GENRE_IDS = new Set(BANDLE_GENRES.map((g) => g.id));

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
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

function clearTimer(room) {
  if (room.bandleTimer) {
    clearTimeout(room.bandleTimer);
    room.bandleTimer = null;
  }
}

let cachedCatalogMtimeMs = -1;
let cachedCatalogTracks = [];

function loadMultitracksCatalog() {
  try {
    if (!fs.existsSync(CATALOG_PATH)) {
      cachedCatalogMtimeMs = -1;
      cachedCatalogTracks = [];
      return [];
    }
    const stat = fs.statSync(CATALOG_PATH);
    if (stat.mtimeMs === cachedCatalogMtimeMs && cachedCatalogTracks.length > 0) {
      return cachedCatalogTracks;
    }
    const raw = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
    const tracks = Array.isArray(raw.tracks) ? raw.tracks : [];
    const cdnReady = isCdnEnabled();
    const valid = tracks.filter((t) => {
      if (!t || !t.folder) return false;
      const dir = path.join(STEMS_DIR, t.folder);
      const localReady = ['drums.mp3', 'bass.mp3', 'other.mp3', 'vocals.mp3'].every((f) => {
        const p = path.join(dir, f);
        try {
          return fs.existsSync(p) && fs.statSync(p).size > 5000;
        } catch (_e) {
          return false;
        }
      });
      if (localReady) return true;
      return Boolean(
        cdnReady &&
          t.stems &&
          t.stems.drums &&
          t.stems.bass &&
          t.stems.other &&
          t.stems.vocals
      );
    });
    cachedCatalogMtimeMs = stat.mtimeMs;
    cachedCatalogTracks = valid;
    return valid;
  } catch (_err) {
    return cachedCatalogTracks;
  }
}

function invalidateCatalogCache() {
  cachedCatalogMtimeMs = -1;
  cachedCatalogTracks = [];
}

function getTrackGenres(track) {
  if (!track) return ['pop_rock'];
  if (track.genre) {
    const g = String(track.genre).toLowerCase().trim();
    if (g.includes('nu-metal') || g.includes('nu metal') || g === 'metal') return ['metal'];
    if (g.includes('punk') || g === 'emo') return ['punk'];
    if (g.includes('alternative') || g.includes('grunge')) return ['alternativo'];
    if (
      g.includes('edm') ||
      g.includes('electronic') ||
      g.includes('dance') ||
      g.includes('disco') ||
      g.includes('funk') ||
      g.includes('soul') ||
      g.includes('rap')
    ) {
      return ['dance_funk'];
    }
    if (g.includes('pop') || g.includes('new wave')) return ['pop_rock'];
    return ['rock'];
  }
  const exps = Array.isArray(track.expansions) ? track.expansions : [];
  const out = [];
  if (exps.includes('rock')) out.push('rock');
  if (exps.includes('fiesta_latina')) out.push('latina');
  if (exps.includes('cortavenas')) out.push('baladas');
  if (exps.includes('soundtracks')) out.push('soundtracks');
  if (exps.includes('pop_moderno')) out.push('pop_rock');
  if (out.length === 0) out.push('pop_rock');
  return out;
}

function getPoolForMode(catalogMode) {
  const realStems = loadMultitracksCatalog().map((t) => ({
    ...t,
    audioMode: 'stems',
    isRealStem: true,
    bandleGenres: getTrackGenres(t)
  }));

  if (catalogMode === 'stems_only') {
    return realStems;
  }

  const seenKeys = new Set(
    realStems.map((t) => `${normalizeText(t.title)}|${normalizeText(t.artist)}`)
  );
  const seenTitles = new Set(realStems.map((t) => normalizeText(t.title)));

  const filterTracks = SONGS.filter((s) => {
    const key = `${normalizeText(s.title)}|${normalizeText(s.artist)}`;
    const tn = normalizeText(s.title);
    return !seenKeys.has(key) && !seenTitles.has(tn);
  }).map((s) => ({
    id: s.id,
    title: s.title,
    artist: s.artist,
    year: s.year,
    lang: s.lang,
    expansions: s.expansions || [],
    durationSec: 30,
    audioMode: 'filter',
    isRealStem: false,
    bandleGenres: getTrackGenres(s)
  }));

  return [...realStems, ...filterTracks];
}

function getYearBoundsForPool(pool) {
  let minYear = Infinity;
  let maxYear = -Infinity;
  for (const t of pool) {
    const y = Number(t && t.year);
    if (Number.isFinite(y) && y > 1900) {
      if (y < minYear) minYear = y;
      if (y > maxYear) maxYear = y;
    }
  }
  if (!Number.isFinite(minYear) || !Number.isFinite(maxYear)) {
    return { minYear: 1960, maxYear: 2024 };
  }
  return { minYear, maxYear };
}

function getAvailableGenreIdsForPool(pool) {
  const avail = new Set();
  for (const t of pool) {
    if (Array.isArray(t.bandleGenres)) {
      for (const g of t.bandleGenres) {
        if (VALID_BANDLE_GENRE_IDS.has(g)) avail.add(g);
      }
    }
  }
  return avail;
}

function resolveFiltersForRoom(room, catalogMode) {
  const mode = catalogMode || (room.settings && room.settings.bandleCatalogMode) || 'stems_only';
  const basePool = getPoolForMode(mode);
  const bounds = getYearBoundsForPool(basePool);
  const availSet = getAvailableGenreIdsForPool(basePool);

  const settings = (room && room.settings) || {};
  const rawMin = settings.bandleYearMin;
  const rawMax = settings.bandleYearMax;

  let yearMin = bounds.minYear;
  if (rawMin !== null && rawMin !== undefined && rawMin !== '') {
    const nMin = Number(rawMin);
    if (Number.isFinite(nMin)) {
      yearMin = Math.max(bounds.minYear, Math.min(bounds.maxYear, Math.trunc(nMin)));
    }
  }

  let yearMax = bounds.maxYear;
  if (rawMax !== null && rawMax !== undefined && rawMax !== '') {
    const nMax = Number(rawMax);
    if (Number.isFinite(nMax)) {
      yearMax = Math.max(bounds.minYear, Math.min(bounds.maxYear, Math.trunc(nMax)));
    }
  }

  if (yearMin > yearMax) {
    yearMax = yearMin;
  }

  const rawGenres = Array.isArray(settings.bandleGenres) ? settings.bandleGenres : [];
  const dedupGenres = [];
  const seen = new Set();
  for (const id of rawGenres) {
    if (VALID_BANDLE_GENRE_IDS.has(id) && availSet.has(id) && !seen.has(id)) {
      seen.add(id);
      dedupGenres.push(id);
    }
  }
  const selectedGenres =
    availSet.size > 0 && dedupGenres.length >= availSet.size ? [] : dedupGenres;

  const yearFilteredPool = basePool.filter((t) => {
    const y = Number(t && t.year);
    return !Number.isFinite(y) || y <= 1900 || (y >= yearMin && y <= yearMax);
  });

  const selectedSet = new Set(selectedGenres);
  const filteredPool =
    selectedGenres.length === 0
      ? yearFilteredPool
      : yearFilteredPool.filter(
          (t) => Array.isArray(t.bandleGenres) && t.bandleGenres.some((g) => selectedSet.has(g))
        );

  const availableGenres = BANDLE_GENRES.filter((g) => availSet.has(g.id)).map((g) => {
    const totalCount = basePool.filter(
      (t) => Array.isArray(t.bandleGenres) && t.bandleGenres.includes(g.id)
    ).length;
    const yearFilteredCount = yearFilteredPool.filter(
      (t) => Array.isArray(t.bandleGenres) && t.bandleGenres.includes(g.id)
    ).length;
    return {
      id: g.id,
      label: g.label,
      icon: g.icon,
      totalCount,
      yearFilteredCount
    };
  });

  return {
    basePool,
    yearFilteredPool,
    filteredPool,
    bounds,
    yearMin,
    yearMax,
    isYearFiltered: yearMin > bounds.minYear || yearMax < bounds.maxYear,
    selectedGenres,
    availableGenres,
    totalInMode: basePool.length,
    filteredCount: filteredPool.length
  };
}

function getCatalogCounts() {
  const stemsCount = loadMultitracksCatalog().length;
  const allCount = getPoolForMode('all_playlists').length;
  return { stemsCount, allCount };
}

function getEligiblePlayers(room) {
  const connected = room.players.filter((p) => p.connected !== false);
  return connected.length > 0 ? connected : room.players;
}

function getSkipSongVoteStats(room, bd) {
  const eligible = getEligiblePlayers(room);
  const eligibleIds = new Set(eligible.map((p) => p.id));
  const voters = Array.isArray(bd && bd.skipSongVotes)
    ? bd.skipSongVotes.filter((id) => eligibleIds.has(id))
    : [];
  const required = Math.max(1, Math.ceil(eligible.length / 2));
  return { voters, count: voters.length, required };
}

function buildLeaderboard(room) {
  return room.players
    .slice()
    .sort((a, b) => {
      if ((b.bandleScore || 0) !== (a.bandleScore || 0)) {
        return (b.bandleScore || 0) - (a.bandleScore || 0);
      }
      const sa = (a.bandleStats && a.bandleStats.firstSolves) || 0;
      const sb = (b.bandleStats && b.bandleStats.firstSolves) || 0;
      return sb - sa;
    })
    .map((p, idx) => ({
      rank: idx + 1,
      id: p.id,
      name: p.name,
      color: p.color,
      score: p.bandleScore || 0,
      solved: (p.bandleStats && p.bandleStats.solved) || 0,
      stage1Solves: (p.bandleStats && p.bandleStats.stage1Solves) || 0,
      firstSolves: (p.bandleStats && p.bandleStats.firstSolves) || 0
    }));
}

function buildAwards(leaderboard) {
  const awards = [];
  if (leaderboard.length === 0) return awards;

  const topDrummer = leaderboard
    .slice()
    .sort((a, b) => b.stage1Solves - a.stage1Solves)[0];
  if (topDrummer && topDrummer.stage1Solves > 0) {
    awards.push({
      icon: '🥁',
      title: 'Oído de Baterista',
      playerName: topDrummer.name,
      detail: `${topDrummer.stage1Solves} acierto${topDrummer.stage1Solves > 1 ? 's' : ''} en Etapa 1`
    });
  }

  const topFastest = leaderboard
    .slice()
    .sort((a, b) => b.firstSolves - a.firstSolves)[0];
  if (topFastest && topFastest.firstSolves > 0) {
    awards.push({
      icon: '⚡',
      title: 'El Más Rápido',
      playerName: topFastest.name,
      detail: `${topFastest.firstSolves} vez${topFastest.firstSolves > 1 ? 'ces' : ''} primero`
    });
  }

  const topConsistent = leaderboard
    .slice()
    .sort((a, b) => b.solved - a.solved)[0];
  if (topConsistent && topConsistent.solved > 0) {
    awards.push({
      icon: '🎧',
      title: 'Productor del Año',
      playerName: topConsistent.name,
      detail: `${topConsistent.solved} pista${topConsistent.solved > 1 ? 's' : ''} desbloqueada${topConsistent.solved > 1 ? 's' : ''}`
    });
  }

  return awards;
}

// ============================================================================
// Game Flow & Timers
// ============================================================================

async function pickPlayableTrack(bd) {
  let attempts = 0;
  while (bd.deck.length > 0 && attempts < 6) {
    const candidate = bd.deck.pop();
    if (candidate.audioMode === 'stems') {
      return candidate;
    }
    attempts++;
    try {
      const media = await hitster.resolveSongMedia(candidate);
      if (media && media.originalUrl) {
        return {
          ...candidate,
          resolvedOriginalUrl: media.originalUrl,
          resolvedArtworkUrl: media.artworkUrl || null
        };
      }
    } catch (_err) {}
  }

  // Fallback: look for any remaining stem track inside the filtered deck
  const stemIdx = bd.deck.findIndex((t) => t.audioMode === 'stems');
  if (stemIdx !== -1) {
    return bd.deck.splice(stemIdx, 1)[0];
  }
  return null;
}

function buildRandomizedDeck(room, pool) {
  if (!Array.isArray(room.bandleRecentIds)) {
    room.bandleRecentIds = [];
  }
  const recentSet = new Set(room.bandleRecentIds);
  const fresh = shuffle(pool.filter((t) => !recentSet.has(t.id)));
  const played = shuffle(pool.filter((t) => recentSet.has(t.id)));

  // pickPlayableTrack draws via pop() from the end -> fresh tracks come out first
  const deck = [...played, ...fresh];
  if (
    deck.length > 1 &&
    room.lastBandleFirstTrackId &&
    deck[deck.length - 1].id === room.lastBandleFirstTrackId
  ) {
    const swapIdx = crypto.randomInt(0, deck.length - 1);
    const tmp = deck[deck.length - 1];
    deck[deck.length - 1] = deck[swapIdx];
    deck[swapIdx] = tmp;
  }
  return deck;
}

async function startNextRound(room, broadcast) {
  clearTimer(room);
  const bd = room.bandle;
  if (!bd) return;

  if (bd.round >= bd.totalRounds || bd.deck.length === 0) {
    bd.isTransitioning = false;
    enterPodium(room, broadcast);
    return;
  }

  bd.isTransitioning = true;
  const token = (bd.token || 0) + 1;
  bd.token = token;

  const track = await pickPlayableTrack(bd);
  if (!room.bandle || room.bandle.token !== token || room.gameMode !== 'bandle') {
    if (room.bandle && room.bandle.token === token) {
      room.bandle.isTransitioning = false;
    }
    return;
  }

  if (!track) {
    bd.isTransitioning = false;
    enterPodium(room, broadcast);
    return;
  }

  if (bd.round === 0) {
    room.lastBandleFirstTrackId = track.id;
  }
  if (!Array.isArray(room.bandleRecentIds)) {
    room.bandleRecentIds = [];
  }
  room.bandleRecentIds = room.bandleRecentIds.filter((id) => id !== track.id);
  room.bandleRecentIds.push(track.id);
  const maxHistory = Math.max(10, Math.floor(getPoolForMode(bd.catalogMode).length * 0.75));
  if (room.bandleRecentIds.length > maxHistory) {
    room.bandleRecentIds = room.bandleRecentIds.slice(-maxHistory);
  }

  bd.round += 1;
  bd.trackSeq = (bd.trackSeq || 0) + 1;
  bd.currentTrack = track;
  bd.stage = 1;
  bd.stageDurationSec = track.audioMode === 'stems' ? STAGE_SEC_FULL : STAGE_SEC_PREVIEW;
  bd.loadingDurationSec = LOADING_GRACE_SEC;
  bd.tracksReady = false;
  bd.firstSolver = null;
  bd.skipSongVotes = [];
  bd.roundState = {};
  bd.isTransitioning = false;
  for (const p of room.players) {
    bd.roundState[p.id] = {
      solvedStage: null,
      solvedAt: null,
      pointsEarned: 0,
      lockedStage: null,
      passedStage: null
    };
  }

  // Prewarm current stem track (and upcoming track) in background
  const nextUp = bd.deck[bd.deck.length - 1];
  if (track.audioMode === 'stems') {
    prewarmTrackStems(track)
      .then(() => {
        if (nextUp && nextUp.audioMode === 'stems') {
          prewarmTrackStems(nextUp).catch(() => {});
        }
      })
      .catch(() => {});
  } else if (nextUp && nextUp.audioMode === 'filter') {
    hitster.resolveSongMedia(nextUp).catch(() => {});
  }
  if (nextUp && nextUp.audioMode === 'filter' && track.audioMode === 'stems') {
    hitster.resolveSongMedia(nextUp).catch(() => {});
  }

  room.phase = 'BD_LOADING';
  bd.loadingDeadline = Date.now() + LOADING_GRACE_SEC * 1000;
  bd.stageDeadline = bd.loadingDeadline;

  const expectedSeq = bd.trackSeq;
  room.bandleTimer = setTimeout(() => {
    beginPlayingStage1(room, expectedSeq, broadcast);
  }, LOADING_GRACE_SEC * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

function beginPlayingStage1(room, expectedSeq, broadcast) {
  const bd = room.bandle;
  if (!bd || room.phase !== 'BD_LOADING' || bd.trackSeq !== expectedSeq) {
    return;
  }
  clearTimer(room);
  bd.tracksReady = true;
  bd.loadingDeadline = null;
  bd.stage = 1;
  room.phase = 'BD_PLAYING';
  scheduleStageTimer(room, broadcast);
  if (typeof broadcast === 'function') broadcast(room);
}

async function skipCurrentSong(room, broadcast) {
  const bd = room.bandle;
  if (!bd || bd.isTransitioning) return;
  clearTimer(room);
  bd.skipSongVotes = [];
  await startNextRound(room, broadcast);
}

function scheduleStageTimer(room, broadcast) {
  clearTimer(room);
  const bd = room.bandle;
  if (!bd) return;

  const expectedRound = bd.round;
  const expectedStage = bd.stage;
  const expectedSeq = bd.trackSeq;
  const durationMs = Math.round(bd.stageDurationSec * 1000);
  bd.stageDeadline = Date.now() + durationMs;

  room.bandleTimer = setTimeout(() => {
    advanceStage(room, expectedRound, expectedStage, broadcast, expectedSeq);
  }, durationMs);
}

function advanceStage(room, expectedRound, expectedStage, broadcast, expectedSeq) {
  const bd = room.bandle;
  if (
    room.phase !== 'BD_PLAYING' ||
    !bd ||
    bd.round !== expectedRound ||
    bd.stage !== expectedStage ||
    (expectedSeq !== undefined && bd.trackSeq !== expectedSeq)
  ) {
    return;
  }
  clearTimer(room);

  if (bd.stage < TOTAL_STAGES) {
    bd.stage += 1;
    scheduleStageTimer(room, broadcast);
    if (typeof broadcast === 'function') broadcast(room);
  } else {
    enterReveal(room, expectedRound, broadcast, bd.trackSeq);
  }
}

function enterReveal(room, expectedRound, broadcast, expectedSeq) {
  const bd = room.bandle;
  const seq = expectedSeq !== undefined ? expectedSeq : bd && bd.trackSeq;
  if (room.phase !== 'BD_PLAYING' || !bd || bd.round !== expectedRound || bd.trackSeq !== seq) {
    return;
  }
  clearTimer(room);

  bd.stage = TOTAL_STAGES;
  room.phase = 'BD_REVEAL';
  bd.loadingDeadline = null;
  bd.stageDeadline = Date.now() + REVEAL_SECONDS * 1000;

  room.bandleTimer = setTimeout(() => {
    advanceAfterReveal(room, expectedRound, broadcast, seq);
  }, REVEAL_SECONDS * 1000);

  if (typeof broadcast === 'function') broadcast(room);
}

async function advanceAfterReveal(room, expectedRound, broadcast, expectedSeq) {
  const bd = room.bandle;
  if (
    room.phase !== 'BD_REVEAL' ||
    !bd ||
    bd.round !== expectedRound ||
    (expectedSeq !== undefined && bd.trackSeq !== expectedSeq)
  ) {
    return;
  }
  clearTimer(room);

  if (bd.round < bd.totalRounds && bd.deck.length > 0) {
    await startNextRound(room, broadcast);
  } else {
    enterPodium(room, broadcast);
  }
}

function enterPodium(room, broadcast) {
  clearTimer(room);
  if (!room.bandle) return;
  room.phase = 'BD_PODIUM';
  room.bandle.loadingDeadline = null;
  room.bandle.stageDeadline = null;
  room.bandle.skipSongVotes = [];
  room.bandle.isTransitioning = false;
  if (typeof broadcast === 'function') broadcast(room);
}

function checkStageOrRoundCompletion(room, broadcast) {
  const bd = room.bandle;
  if (!bd || room.phase !== 'BD_PLAYING') return;
  const eligible = getEligiblePlayers(room);
  if (eligible.length === 0) return;

  const ensureState = (pid) => {
    if (!bd.roundState[pid]) {
      bd.roundState[pid] = {
        solvedStage: null,
        solvedAt: null,
        pointsEarned: 0,
        lockedStage: null,
        passedStage: null
      };
    }
    return bd.roundState[pid];
  };

  const allSolved = eligible.every((p) => ensureState(p.id).solvedStage !== null);
  if (allSolved) {
    enterReveal(room, bd.round, broadcast, bd.trackSeq);
    return;
  }

  const allDoneWithStage = eligible.every((p) => {
    const rs = ensureState(p.id);
    return (
      rs.solvedStage !== null ||
      rs.passedStage === bd.stage ||
      rs.lockedStage === bd.stage
    );
  });

  if (allDoneWithStage) {
    advanceStage(room, bd.round, bd.stage, broadcast, bd.trackSeq);
  }
}

// ============================================================================
// Controller Interface
// ============================================================================

function initRoom(room) {
  const stemsCount = loadMultitracksCatalog().length;
  const currentRounds = Number(room.settings && room.settings.bandleRounds);
  room.settings = {
    ...(room.settings || {}),
    bandleCatalogMode: stemsCount >= 1 ? 'stems_only' : 'all_playlists',
    bandleRounds: VALID_ROUNDS.includes(currentRounds) ? currentRounds : DEFAULT_ROUNDS,
    bandleYearMin:
      room.settings && room.settings.bandleYearMin !== undefined
        ? room.settings.bandleYearMin
        : null,
    bandleYearMax:
      room.settings && room.settings.bandleYearMax !== undefined
        ? room.settings.bandleYearMax
        : null,
    bandleGenres:
      room.settings && Array.isArray(room.settings.bandleGenres)
        ? room.settings.bandleGenres
        : []
  };
  room.bandle = null;
  room.bandleTimer = null;
  room.bandleRecentIds = room.bandleRecentIds || [];
  room.lastBandleFirstTrackId = room.lastBandleFirstTrackId || null;
}

function initPlayer(room, player) {
  player.bandleScore = 0;
  player.bandleStats = {
    solved: 0,
    stage1Solves: 0,
    firstSolves: 0
  };
  if (
    room.gameMode === 'bandle' &&
    room.bandle &&
    (room.phase === 'BD_LOADING' || room.phase === 'BD_PLAYING')
  ) {
    room.bandle.roundState[player.id] = {
      solvedStage: null,
      solvedAt: null,
      pointsEarned: 0,
      lockedStage: null,
      passedStage: null
    };
  }
}

function normalizeNullableYear(rawVal, bounds, isMin) {
  if (rawVal === null || rawVal === undefined || rawVal === '') return null;
  const n = Number(rawVal);
  if (!Number.isFinite(n)) return null;
  const clamped = Math.max(bounds.minYear, Math.min(bounds.maxYear, Math.trunc(n)));
  if (isMin) return clamped <= bounds.minYear ? null : clamped;
  return clamped >= bounds.maxYear ? null : clamped;
}

function updateSettings(room, action) {
  if (!room.settings) room.settings = {};

  if (
    action.bandleCatalogMode === 'stems_only' ||
    action.bandleCatalogMode === 'all_playlists'
  ) {
    if (action.bandleCatalogMode === 'stems_only' && loadMultitracksCatalog().length === 0) {
      return { ok: false, error: 'No hay stems reales descargados aún' };
    }
    room.settings.bandleCatalogMode = action.bandleCatalogMode;

    const nextPool = getPoolForMode(action.bandleCatalogMode);
    const nextBounds = getYearBoundsForPool(nextPool);
    const nextAvail = getAvailableGenreIdsForPool(nextPool);

    const existingGenres = Array.isArray(room.settings.bandleGenres)
      ? room.settings.bandleGenres.filter((g) => nextAvail.has(g))
      : [];
    room.settings.bandleGenres =
      nextAvail.size > 0 && existingGenres.length >= nextAvail.size ? [] : existingGenres;

    let nMin = normalizeNullableYear(room.settings.bandleYearMin, nextBounds, true);
    let nMax = normalizeNullableYear(room.settings.bandleYearMax, nextBounds, false);
    if (nMin !== null && nMax !== null && nMin > nMax) {
      nMax = nMin >= nextBounds.maxYear ? null : nMin;
    }
    room.settings.bandleYearMin = nMin;
    room.settings.bandleYearMax = nMax;
  }

  if (action.bandleRounds !== undefined) {
    const rounds = Number(action.bandleRounds);
    if (!VALID_ROUNDS.includes(rounds)) {
      return { ok: false, error: 'Número de rondas inválido (elige 5, 10 o 20)' };
    }
    room.settings.bandleRounds = rounds;
  }

  if (action.resetBandleFilters === true) {
    room.settings.bandleYearMin = null;
    room.settings.bandleYearMax = null;
    room.settings.bandleGenres = [];
    return { ok: true };
  }

  const hasFilterEdit =
    action.bandleYearRange !== undefined ||
    action.bandleYearMin !== undefined ||
    action.bandleYearMax !== undefined ||
    action.bandleGenres !== undefined ||
    action.toggleBandleGenre !== undefined;

  if (hasFilterEdit) {
    const activeMode = room.settings.bandleCatalogMode || 'stems_only';
    const basePool = getPoolForMode(activeMode);
    const bounds = getYearBoundsForPool(basePool);
    const availSet = getAvailableGenreIdsForPool(basePool);

    if (action.bandleYearRange && typeof action.bandleYearRange === 'object') {
      let newMin = normalizeNullableYear(action.bandleYearRange.min, bounds, true);
      let newMax = normalizeNullableYear(action.bandleYearRange.max, bounds, false);
      if (newMin !== null && newMax !== null && newMin > newMax) {
        newMax = newMin >= bounds.maxYear ? null : newMin;
      }
      room.settings.bandleYearMin = newMin;
      room.settings.bandleYearMax = newMax;
    } else {
      if (action.bandleYearMin !== undefined) {
        const newMin = normalizeNullableYear(action.bandleYearMin, bounds, true);
        room.settings.bandleYearMin = newMin;
        if (
          newMin !== null &&
          room.settings.bandleYearMax !== null &&
          room.settings.bandleYearMax !== undefined &&
          newMin > room.settings.bandleYearMax
        ) {
          room.settings.bandleYearMax = newMin >= bounds.maxYear ? null : newMin;
        }
      }
      if (action.bandleYearMax !== undefined) {
        const newMax = normalizeNullableYear(action.bandleYearMax, bounds, false);
        room.settings.bandleYearMax = newMax;
        if (
          newMax !== null &&
          room.settings.bandleYearMin !== null &&
          room.settings.bandleYearMin !== undefined &&
          newMax < room.settings.bandleYearMin
        ) {
          room.settings.bandleYearMin = newMax <= bounds.minYear ? null : newMax;
        }
      }
    }

    if (Array.isArray(action.bandleGenres)) {
      const seen = new Set();
      const cleaned = [];
      for (const id of action.bandleGenres) {
        if (VALID_BANDLE_GENRE_IDS.has(id) && availSet.has(id) && !seen.has(id)) {
          seen.add(id);
          cleaned.push(id);
        }
      }
      room.settings.bandleGenres =
        availSet.size > 0 && cleaned.length >= availSet.size ? [] : cleaned;
    }

    if (typeof action.toggleBandleGenre === 'string') {
      const gid = action.toggleBandleGenre;
      if (!VALID_BANDLE_GENRE_IDS.has(gid) || !availSet.has(gid)) {
        return { ok: false, error: 'Género no disponible en este catálogo' };
      }
      const cur = Array.isArray(room.settings.bandleGenres)
        ? room.settings.bandleGenres.filter((id) => VALID_BANDLE_GENRE_IDS.has(id) && availSet.has(id))
        : [];
      const idx = cur.indexOf(gid);
      if (idx === -1) {
        cur.push(gid);
      } else {
        cur.splice(idx, 1);
      }
      room.settings.bandleGenres =
        availSet.size > 0 && cur.length >= availSet.size ? [] : cur;
    }
  }

  return { ok: true };
}

async function startGame(room, broadcast) {
  if (room.players.length < MIN_PLAYERS) {
    return {
      ok: false,
      error: `Desbloquea la Pista necesita al menos ${MIN_PLAYERS} jugadores (hay ${room.players.length})`
    };
  }
  if (room.players.length > MAX_PLAYERS) {
    return {
      ok: false,
      error: `Máximo ${MAX_PLAYERS} jugadores en Desbloquea la Pista`
    };
  }

  let mode = room.settings.bandleCatalogMode || 'stems_only';
  if (mode === 'stems_only' && getPoolForMode('stems_only').length === 0) {
    mode = 'all_playlists';
  }
  if (getPoolForMode(mode).length === 0) {
    return { ok: false, error: 'No hay pistas disponibles en el catálogo' };
  }

  const filterInfo = resolveFiltersForRoom(room, mode);
  if (filterInfo.filteredPool.length === 0) {
    return {
      ok: false,
      error:
        'No hay canciones disponibles con los filtros seleccionados. Amplía el rango de años o géneros.'
    };
  }

  clearTimer(room);
  for (const p of room.players) {
    p.bandleScore = 0;
    p.bandleStats = { solved: 0, stage1Solves: 0, firstSolves: 0 };
  }

  const deck = buildRandomizedDeck(room, filterInfo.filteredPool);
  const configuredRounds = VALID_ROUNDS.includes(Number(room.settings.bandleRounds))
    ? Number(room.settings.bandleRounds)
    : DEFAULT_ROUNDS;

  room.bandle = {
    round: 0,
    trackSeq: 0,
    totalRounds: Math.min(configuredRounds, deck.length),
    catalogMode: mode,
    activeFilters: {
      yearMin: filterInfo.yearMin,
      yearMax: filterInfo.yearMax,
      selectedGenres: filterInfo.selectedGenres
    },
    deck,
    currentTrack: null,
    stage: 1,
    stageDurationSec: STAGE_SEC_FULL,
    loadingDurationSec: LOADING_GRACE_SEC,
    loadingDeadline: null,
    stageDeadline: null,
    tracksReady: false,
    skipSongVotes: [],
    isTransitioning: false,
    roundState: {},
    firstSolver: null,
    token: 1
  };

  await startNextRound(room, broadcast);
  return { ok: true };
}

async function handleAction(room, action, broadcast) {
  const type = action && action.type;
  const bd = room.bandle;
  if (!bd) return { ok: false, error: 'Partida de Desbloquea la Pista no iniciada' };

  if (type === 'BD_TRACKS_READY') {
    if (room.phase !== 'BD_LOADING' || !bd.currentTrack) {
      return { ok: true, ignored: true };
    }
    const expectedToken = `${bd.trackSeq}:${bd.currentTrack.id}`;
    if (action.trackToken && String(action.trackToken) !== expectedToken) {
      return { ok: true, ignored: true };
    }
    beginPlayingStage1(room, bd.trackSeq, broadcast);
    return { ok: true, started: true };
  }

  if (type === 'BD_VOTE_SKIP_SONG') {
    if ((room.phase !== 'BD_LOADING' && room.phase !== 'BD_PLAYING') || bd.isTransitioning) {
      return { ok: false, error: 'Solo puedes votar durante la ronda' };
    }
    const player = room.players.find((p) => p.id === action.playerId);
    if (!player) return { ok: false, error: 'Jugador no encontrado' };

    if (!Array.isArray(bd.skipSongVotes)) {
      bd.skipSongVotes = [];
    }
    const idx = bd.skipSongVotes.indexOf(player.id);
    let voted;
    if (idx === -1) {
      bd.skipSongVotes.push(player.id);
      voted = true;
    } else {
      bd.skipSongVotes.splice(idx, 1);
      voted = false;
    }

    const stats = getSkipSongVoteStats(room, bd);
    if (stats.count >= stats.required) {
      await skipCurrentSong(room, broadcast);
      return {
        ok: true,
        voted,
        skipped: true,
        skipSongVotesCount: stats.count,
        skipSongVotesRequired: stats.required
      };
    }

    if (typeof broadcast === 'function') broadcast(room);
    return {
      ok: true,
      voted,
      skipped: false,
      skipSongVotesCount: stats.count,
      skipSongVotesRequired: stats.required
    };
  }

  if (type === 'BD_SKIP_SONG') {
    if ((room.phase !== 'BD_LOADING' && room.phase !== 'BD_PLAYING') || bd.isTransitioning) {
      return { ok: false, error: 'No hay canción activa para saltar' };
    }
    await skipCurrentSong(room, broadcast);
    return { ok: true, skipped: true };
  }

  if (type === 'BD_GUESS') {
    if (room.phase === 'BD_LOADING') {
      return { ok: false, error: 'Esperando a que carguen las pistas...' };
    }
    if (room.phase !== 'BD_PLAYING' || !bd.currentTrack) {
      return { ok: false, error: 'La ronda no está en curso' };
    }

    const player = room.players.find((p) => p.id === action.playerId);
    if (!player) return { ok: false, error: 'Jugador no encontrado' };

    if (!bd.roundState[player.id]) {
      bd.roundState[player.id] = {
        solvedStage: null,
        solvedAt: null,
        pointsEarned: 0,
        lockedStage: null,
        passedStage: null
      };
    }
    const rs = bd.roundState[player.id];

    if (rs.solvedStage !== null) {
      return { ok: false, error: 'Ya adivinaste esta canción' };
    }
    if (rs.lockedStage === bd.stage) {
      return {
        ok: false,
        error: `Bloqueado hasta la Etapa ${Math.min(TOTAL_STAGES, bd.stage + 1)}`
      };
    }

    const track = bd.currentTrack;
    const guessTrackId = action.trackId ? String(action.trackId) : '';
    const guessNorm = normalizeText(action.text || '');

    const titleNorm = normalizeText(track.title);
    const combo1 = normalizeText(`${track.title} ${track.artist}`);
    const combo2 = normalizeText(`${track.artist} ${track.title}`);

    const isCorrect =
      (guessTrackId && guessTrackId === track.id) ||
      (guessNorm.length >= 2 &&
        (guessNorm === titleNorm || guessNorm === combo1 || guessNorm === combo2));

    if (isCorrect) {
      const pts = STAGE_POINTS[bd.stage] || 200;
      rs.solvedStage = bd.stage;
      rs.solvedAt = Date.now();
      rs.pointsEarned = pts;

      player.bandleScore = (player.bandleScore || 0) + pts;
      if (!player.bandleStats) player.bandleStats = { solved: 0, stage1Solves: 0, firstSolves: 0 };
      player.bandleStats.solved += 1;
      if (bd.stage === 1) player.bandleStats.stage1Solves += 1;

      if (!bd.firstSolver) {
        bd.firstSolver = {
          playerId: player.id,
          playerName: player.name,
          playerColor: player.color,
          stage: bd.stage,
          points: pts
        };
        player.bandleStats.firstSolves += 1;
      }

      if (typeof broadcast === 'function') broadcast(room);
      checkStageOrRoundCompletion(room, broadcast);
      return { ok: true, correct: true, points: pts, stage: bd.stage };
    }

    // Wrong guess: lock only for the current stage
    rs.lockedStage = bd.stage;
    if (typeof broadcast === 'function') broadcast(room);
    checkStageOrRoundCompletion(room, broadcast);
    return {
      ok: true,
      correct: false,
      lockedStage: bd.stage
    };
  }

  if (type === 'BD_PASS') {
    if (room.phase === 'BD_LOADING') {
      return { ok: false, error: 'Esperando a que carguen las pistas...' };
    }
    if (room.phase !== 'BD_PLAYING') return { ok: false };
    const player = room.players.find((p) => p.id === action.playerId);
    if (!player) return { ok: false };
    if (!bd.roundState[player.id]) {
      bd.roundState[player.id] = {
        solvedStage: null,
        solvedAt: null,
        pointsEarned: 0,
        lockedStage: null,
        passedStage: null
      };
    }
    const rs = bd.roundState[player.id];
    if (rs.solvedStage !== null) return { ok: true };

    rs.passedStage = bd.stage;
    if (typeof broadcast === 'function') broadcast(room);
    checkStageOrRoundCompletion(room, broadcast);
    return { ok: true };
  }

  if (type === 'BD_NEXT' || type === 'BD_SKIP_STAGE') {
    if (room.phase === 'BD_LOADING') {
      beginPlayingStage1(room, bd.trackSeq, broadcast);
      return { ok: true };
    }
    if (room.phase === 'BD_PLAYING') {
      advanceStage(room, bd.round, bd.stage, broadcast, bd.trackSeq);
      return { ok: true };
    }
    if (room.phase === 'BD_REVEAL') {
      await advanceAfterReveal(room, bd.round, broadcast, bd.trackSeq);
      return { ok: true };
    }
    return { ok: false };
  }

  return { ok: false, error: 'Acción desconocida de Desbloquea la Pista' };
}

function resetToLobby(room) {
  clearTimer(room);
  room.bandle = null;
  for (const p of room.players) {
    initPlayer(room, p);
  }
}

function serialize(room, viewerPlayerId) {
  const counts = getCatalogCounts();
  const bd = room.bandle;
  const activeFilterMode =
    (bd && room.phase !== 'LOBBY'
      ? bd.catalogMode
      : room.settings && room.settings.bandleCatalogMode) || 'stems_only';
  const filterInfo = resolveFiltersForRoom(room, activeFilterMode);
  const serializedFilters = {
    yearBounds: { min: filterInfo.bounds.minYear, max: filterInfo.bounds.maxYear },
    yearMin: filterInfo.yearMin,
    yearMax: filterInfo.yearMax,
    isYearFiltered: filterInfo.isYearFiltered,
    selectedGenres: filterInfo.selectedGenres,
    availableGenres: filterInfo.availableGenres,
    totalInMode: filterInfo.totalInMode,
    filteredCount: filterInfo.filteredCount
  };

  if (!bd || room.gameMode !== 'bandle' || room.phase === 'LOBBY') {
    return {
      catalogMeta: counts,
      stagesMeta: STAGES_META,
      totalRounds: (room.settings && room.settings.bandleRounds) || DEFAULT_ROUNDS,
      roundsOptions: VALID_ROUNDS,
      totalStages: TOTAL_STAGES,
      filters: serializedFilters
    };
  }

  const leaderboard = buildLeaderboard(room);
  const track = bd.currentTrack;
  const isReveal = room.phase === 'BD_REVEAL' || room.phase === 'BD_PODIUM';
  const eligible = getEligiblePlayers(room);
  const passedCount = eligible.filter((p) => {
    const rs = bd.roundState[p.id];
    return rs && (rs.passedStage === bd.stage || rs.lockedStage === bd.stage || rs.solvedStage !== null);
  }).length;
  const skipStats = getSkipSongVoteStats(room, bd);
  const skipVoterSet = new Set(skipStats.voters);

  let audioSpec = null;
  if (
    track &&
    (room.phase === 'BD_LOADING' || room.phase === 'BD_PLAYING' || room.phase === 'BD_REVEAL')
  ) {
    const seq = bd.trackSeq || 0;
    if (track.audioMode === 'stems') {
      const q = `room=${encodeURIComponent(room.code)}&r=${bd.round}&seq=${seq}`;
      const urls = {
        drums: `/api/bandle/stem?${q}&stem=drums`,
        bass: `/api/bandle/stem?${q}&stem=bass`,
        other: `/api/bandle/stem?${q}&stem=other`,
        vocals: `/api/bandle/stem?${q}&stem=vocals`
      };
      if (track.folder) {
        for (const optStem of ['keys', 'rhythm', 'guitar']) {
          if (track.stems && track.stems[optStem]) {
            urls[optStem] = `/api/bandle/stem?${q}&stem=${optStem}`;
            continue;
          }
          const optPath = path.join(STEMS_DIR, track.folder, `${optStem}.mp3`);
          try {
            if (fs.existsSync(optPath) && fs.statSync(optPath).size > 5000) {
              urls[optStem] = `/api/bandle/stem?${q}&stem=${optStem}`;
            }
          } catch (_err) {}
        }
      }
      audioSpec = {
        mode: 'stems',
        trackToken: `${seq}:${track.id}`,
        durationSec: track.durationSec || 55,
        urls
      };
    } else {
      audioSpec = {
        mode: 'filter',
        trackToken: `${seq}:${track.id}`,
        durationSec: 30,
        url: `/api/bandle/audio?room=${encodeURIComponent(room.code)}&r=${bd.round}&seq=${seq}`
      };
    }
  }

  const playerProgress = room.players.map((p) => {
    const rs = bd.roundState[p.id] || {};
    return {
      playerId: p.id,
      name: p.name,
      color: p.color,
      score: p.bandleScore || 0,
      solved: rs.solvedStage !== null && rs.solvedStage !== undefined,
      solvedStage: rs.solvedStage || null,
      pointsEarned: rs.pointsEarned || 0,
      lockedThisStage: rs.lockedStage === bd.stage,
      passedThisStage: rs.passedStage === bd.stage,
      votedSkipSong: skipVoterSet.has(p.id)
    };
  });

  const out = {
    catalogMeta: counts,
    catalogMode: bd.catalogMode,
    stagesMeta: STAGES_META,
    roundsOptions: VALID_ROUNDS,
    round: bd.round,
    trackSeq: bd.trackSeq || 0,
    totalRounds: bd.totalRounds,
    stage: bd.stage,
    totalStages: TOTAL_STAGES,
    stagePoints: STAGE_POINTS[bd.stage] || 200,
    stageDurationSec: bd.stageDurationSec,
    loadingDurationSec: bd.loadingDurationSec || LOADING_GRACE_SEC,
    loadingDeadline: bd.loadingDeadline || null,
    tracksReady: Boolean(bd.tracksReady),
    stageDeadline: bd.stageDeadline,
    serverNow: Date.now(),
    passedCount,
    eligibleCount: eligible.length,
    skipSongVotesCount: skipStats.count,
    skipSongVotesRequired: skipStats.required,
    skipSongVoterIds: skipStats.voters,
    filters: serializedFilters,
    audio: audioSpec,
    firstSolver: bd.firstSolver,
    playerProgress,
    leaderboard
  };

  if (viewerPlayerId) {
    const myRs = bd.roundState[viewerPlayerId] || {};
    out.myProgress = {
      solved: myRs.solvedStage !== null && myRs.solvedStage !== undefined,
      solvedStage: myRs.solvedStage || null,
      pointsEarned: myRs.pointsEarned || 0,
      lockedThisStage: myRs.lockedStage === bd.stage,
      passedThisStage: myRs.passedStage === bd.stage,
      votedSkipSong: skipVoterSet.has(viewerPlayerId)
    };
  }

  // Track metadata is strictly withheld until BD_REVEAL / BD_PODIUM!
  if (isReveal && track) {
    out.track = {
      id: track.id,
      title: track.title,
      artist: track.artist,
      year: track.year,
      genre: track.genre || null,
      coverUrl: track.coverUrl || track.resolvedArtworkUrl || null,
      audioMode: track.audioMode
    };
  }

  if (room.phase === 'BD_PODIUM') {
    out.podium = leaderboard.slice(0, 3);
    out.awards = buildAwards(leaderboard);
  }

  return out;
}

// ============================================================================
// HTTP Route Handlers (/api/bandle/catalog, /api/bandle/stem, /api/bandle/audio)
// ============================================================================

function handleCatalogRequest(req, res, parsedUrl) {
  const mode = parsedUrl.searchParams.get('mode') === 'all_playlists' ? 'all_playlists' : 'stems_only';
  const pool = getPoolForMode('all_playlists')
    .map((t) => ({
      id: t.id,
      title: t.title,
      artist: t.artist,
      year: t.year
    }))
    .sort((a, b) => a.title.localeCompare(b.title, 'es', { sensitivity: 'base' }));

  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-cache'
  });
  res.end(JSON.stringify({ ok: true, mode, tracks: pool }));
}

function sendBinaryWithRanges(req, res, filePath, contentType) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Archivo no encontrado');
      return;
    }

    const total = stat.size;
    const range = req.headers.range;
    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/);
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
        if (start <= end && start < total) {
          res.writeHead(206, {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Cache-Control': 'no-store'
          });
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': total,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

function sendBufferWithRanges(req, res, buffer, contentType) {
  const total = buffer.length;
  const range = req.headers.range;
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
      if (start <= end && start < total) {
        res.writeHead(206, {
          'Content-Type': contentType,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Cache-Control': 'no-store'
        });
        res.end(buffer.subarray(start, end + 1));
        return;
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': total,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store'
  });
  res.end(buffer);
}

async function handleStemRequest(req, res, parsedUrl, rooms) {
  const roomCode = String(parsedUrl.searchParams.get('room') || '').toUpperCase();
  const stem = String(parsedUrl.searchParams.get('stem') || '').toLowerCase();
  if (!VALID_STEMS.has(stem)) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Stem inválido');
    return;
  }

  const room = rooms.get(roomCode);
  const track = room && room.bandle && room.bandle.currentTrack;
  if (!track || track.audioMode !== 'stems' || !track.folder) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Pista multitrack no activa');
    return;
  }

  const seqParam = parsedUrl.searchParams.get('seq');
  if (seqParam !== null && Number(seqParam) !== room.bandle.trackSeq) {
    res.writeHead(409, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Pista obsoleta');
    return;
  }

  const filePath = path.resolve(STEMS_DIR, track.folder, `${stem}.mp3`);
  if (!filePath.startsWith(STEMS_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acceso denegado');
    return;
  }

  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).size > 5000) {
      sendBinaryWithRanges(req, res, filePath, 'audio/mpeg');
      return;
    }
  } catch (_e) {}

  const fetched = await fetchAndCacheStemFile(track.folder, `${stem}.mp3`);
  if (!fetched.ok) {
    res.writeHead(fetched.status === 404 ? 404 : 502, {
      'Content-Type': 'text/plain; charset=utf-8'
    });
    res.end(fetched.error || 'No se pudo obtener el stem');
    return;
  }

  if (fetched.filePath) {
    sendBinaryWithRanges(req, res, fetched.filePath, 'audio/mpeg');
    return;
  }
  sendBufferWithRanges(req, res, fetched.buffer, 'audio/mpeg');
}

function proxyHttpsAudio(targetUrl, res, redirectsLeft) {
  const req = https.get(targetUrl, { timeout: 7000 }, (upstream) => {
    if (
      [301, 302, 307, 308].includes(upstream.statusCode) &&
      upstream.headers.location &&
      redirectsLeft > 0
    ) {
      upstream.resume();
      proxyHttpsAudio(upstream.headers.location, res, redirectsLeft - 1);
      return;
    }
    if (upstream.statusCode !== 200 && upstream.statusCode !== 206) {
      upstream.resume();
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Error obteniendo audio');
      }
      return;
    }

    res.writeHead(200, {
      'Content-Type': upstream.headers['content-type'] || 'audio/mp4',
      'Cache-Control': 'no-store'
    });
    upstream.pipe(res);
  });

  req.on('timeout', () => {
    req.destroy();
    if (!res.headersSent) {
      res.writeHead(504, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Tiempo agotado');
    }
  });
  req.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Error de red');
    }
  });
}

function handleAudioProxyRequest(req, res, parsedUrl, rooms) {
  const roomCode = String(parsedUrl.searchParams.get('room') || '').toUpperCase();
  const room = rooms.get(roomCode);
  const track = room && room.bandle && room.bandle.currentTrack;

  if (!track || !track.resolvedOriginalUrl) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Audio no disponible');
    return;
  }

  const seqParam = parsedUrl.searchParams.get('seq');
  if (seqParam !== null && Number(seqParam) !== room.bandle.trackSeq) {
    res.writeHead(409, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Pista obsoleta');
    return;
  }

  proxyHttpsAudio(track.resolvedOriginalUrl, res, 3);
}

function getHealthStatus() {
  return {
    catalogTotal: loadMultitracksCatalog().length,
    localCount: countValidStemFolders(),
    cdnEnabled: isCdnEnabled(),
    cdnBase: STEMS_CDN_BASE || null
  };
}

module.exports = {
  id: 'bandle',
  MIN_PLAYERS,
  MAX_PLAYERS,
  VALID_ROUNDS,
  DEFAULT_ROUNDS,
  TOTAL_ROUNDS,
  TOTAL_STAGES,
  STAGES_META,
  STAGE_POINTS,
  BANDLE_GENRES,
  initRoom,
  initPlayer,
  updateSettings,
  startGame,
  handleAction,
  resetToLobby,
  serialize,
  handleCatalogRequest,
  handleStemRequest,
  handleAudioProxyRequest,
  getCatalogCounts,
  getHealthStatus,
  loadMultitracksCatalog,
  invalidateCatalogCache,
  getPoolForMode
};
