'use strict';

/**
 * Automatic Multitrack Stem Downloader & Normalizer for "Desbloquea la Pista" (Bandle mode).
 *
 * Primary Source: Chorus Encore API (https://api.enchor.us/search + https://files.enchor.us/<md5>.sng)
 * Secondary Fallback: MUSDB18 open 7-stem sample pack (https://github.com/sigsep/sigsep-mus-db/releases)
 *
 * Outputs standardized 96kbps MP3 stems (drums.mp3, bass.mp3, other.mp3, vocals.mp3) + cover.jpg
 * inside public/stems/<Artist - Title>/ and generates data/multitracks_catalog.json.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const STEMS_DIR = path.join(ROOT_DIR, 'public', 'stems');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const CATALOG_PATH = path.join(DATA_DIR, 'multitracks_catalog.json');
const GITIGNORE_PATH = path.join(ROOT_DIR, '.gitignore');

const limitArg = process.argv.find((a) => a.startsWith('--limit='));
const TARGET_TRACKS = limitArg ? Math.max(1, parseInt(limitArg.split('=')[1], 10) || 5) : 5;
const MIN_REQUIRED_TRACKS = Math.min(TARGET_TRACKS, 5);
const CLIP_SECONDS = 55;
const MAX_REPO_STEMS_BYTES = 50 * 1024 * 1024; // 50 MB

const FORCE = process.argv.includes('--force');
const INCLUDE_MUSDB = process.argv.includes('--include-musdb');

const CURATED_QUERIES = [
  // 5 muestras ya existentes
  { artist: 'Queen', title: 'Bohemian Rhapsody', genre: 'Classic Rock', year: 1975 },
  { artist: 'Michael Jackson', title: 'Beat It', genre: 'Pop / 80s', year: 1982 },
  { artist: 'a-ha', title: 'Take on Me', genre: 'Synth-Pop / 80s', year: 1985 },
  { artist: 'Nirvana', title: 'Smells Like Teen Spirit', genre: 'Grunge / 90s', year: 1991 },
  { artist: 'Coldplay', title: 'Viva la Vida', genre: 'Pop Rock / 2000s', year: 2008 },

  // Lista prioritaria: 80s & Pop-Rock
  { artist: 'Michael Jackson', title: 'Billie Jean', genre: 'Pop / 80s', year: 1982 },
  { artist: 'Michael Jackson', title: 'Smooth Criminal', genre: 'Pop / 80s', year: 1987 },
  { artist: 'Queen', title: 'Another One Bites the Dust', genre: 'Classic Rock', year: 1980 },
  { artist: 'Queen', title: "Don't Stop Me Now", genre: 'Classic Rock', year: 1978 },
  { artist: 'ABBA', title: 'Gimme! Gimme! Gimme!', genre: 'Disco / Pop', year: 1979 },
  { artist: 'Madonna', title: 'Hung Up', genre: 'Dance-Pop', year: 2005 },
  { artist: 'Madonna', title: 'Like a Prayer', genre: 'Pop / 80s', year: 1989 },
  { artist: 'Roxette', title: 'Listen to Your Heart', genre: 'Pop Rock / 80s', year: 1988 },
  { artist: 'Toto', title: 'Africa', genre: 'Pop Rock / 80s', year: 1982 },

  // Lista prioritaria: EDM & Dance
  { artist: 'Daft Punk', title: 'Get Lucky', genre: 'Electronic / Disco', year: 2013 },
  { artist: 'Daft Punk', title: 'Around the World', genre: 'Electronic / House', year: 1997 },
  { artist: 'Daft Punk', title: 'One More Time', genre: 'Electronic / House', year: 2000 },
  { artist: 'Avicii', title: 'Levels', genre: 'EDM / Dance', year: 2011 },
  { artist: 'Avicii', title: 'Wake Me Up', genre: 'EDM / Dance', year: 2013 },
  { artist: 'Calvin Harris', title: 'Summer', genre: 'EDM / Dance', year: 2014 },
  { artist: 'Calvin Harris', title: 'Feel So Close', genre: 'EDM / Dance', year: 2011 },
  { artist: 'Swedish House Mafia', title: "Don't You Worry Child", genre: 'EDM / Dance', year: 2012 },

  // Lista prioritaria: Pop & Modernos
  { artist: 'The Weeknd', title: 'Blinding Lights', genre: 'Synth-Pop', year: 2019 },
  { artist: 'The Weeknd', title: 'Starboy', genre: 'Pop / R&B', year: 2016 },
  { artist: 'Katy Perry', title: 'California Gurls', genre: 'Pop', year: 2010 },
  { artist: 'Katy Perry', title: 'Firework', genre: 'Pop', year: 2010 },
  { artist: 'Rihanna', title: "Don't Stop the Music", genre: 'Dance-Pop', year: 2007 },
  { artist: 'Rihanna', title: 'Umbrella', genre: 'Pop / R&B', year: 2007 },
  { artist: 'Lady Gaga', title: 'Bad Romance', genre: 'Electropop / Dance', year: 2009 },
  { artist: 'Mark Ronson', title: 'Uptown Funk', genre: 'Funk / Pop', year: 2014 },
  { artist: 'Bruno Mars', title: '24K Magic', genre: 'Funk / Pop', year: 2016 },
  { artist: 'Flo Rida', title: 'Good Feeling', genre: 'Hip-Hop / Dance', year: 2011 },

  // Respaldo de éxitos verificados en Enchor para completar 30 canciones
  { artist: 'Queen', title: 'Under Pressure', genre: 'Classic Rock', year: 1981 },
  { artist: 'Tears for Fears', title: 'Everybody Wants to Rule the World', genre: 'Synth-Pop / 80s', year: 1985 },
  { artist: 'Bon Jovi', title: "Livin' on a Prayer", genre: 'Rock / 80s', year: 1986 },
  { artist: 'The Police', title: 'Every Breath You Take', genre: 'Rock / 80s', year: 1983 },
  { artist: 'Bee Gees', title: "Stayin' Alive", genre: 'Disco / 70s', year: 1977 },
  { artist: 'Fleetwood Mac', title: 'Dreams', genre: 'Classic Rock / 70s', year: 1977 },
  { artist: 'Radiohead', title: 'Creep', genre: 'Alternative Rock / 90s', year: 1992 },
  { artist: 'Oasis', title: 'Wonderwall', genre: 'Britpop / 90s', year: 1995 },
  { artist: 'Red Hot Chili Peppers', title: 'Californication', genre: 'Rock / 90s', year: 1999 },
  { artist: 'Linkin Park', title: 'In the End', genre: 'Nu Metal / 2000s', year: 2000 },
  { artist: 'Coldplay', title: 'Clocks', genre: 'Pop Rock / 2000s', year: 2002 },
  { artist: 'The Killers', title: 'Mr. Brightside', genre: 'Indie Rock / 2000s', year: 2003 },
  { artist: 'Gorillaz', title: 'Feel Good Inc.', genre: 'Electronic / Alternative', year: 2005 },
  { artist: 'Lady Gaga', title: 'Poker Face', genre: 'Electropop / Dance', year: 2008 },
  { artist: 'Bruno Mars', title: 'Grenade', genre: 'Pop', year: 2010 },
  { artist: 'The White Stripes', title: 'Seven Nation Army', genre: 'Garage Rock', year: 2003 },
  { artist: 'Green Day', title: 'Basket Case', genre: 'Punk Rock / 90s', year: 1994 }
];

const AUDIO_EXT_RE = /\.(opus|ogg|mp3|wav|flac|m4a)$/i;

function sanitizeName(str) {
  return String(str || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDisplayTitle(str) {
  return String(str || '')
    .replace(/\s*\[(cover|rb\d*|gh\d*|live.*?)\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSngHeader(buf) {
  if (buf.length < 40 || buf.subarray(0, 6).toString('ascii') !== 'SNGPKG') {
    return null;
  }
  const version = buf.readUInt32LE(6);
  const xorMask = Buffer.from(buf.subarray(10, 26));
  const metaLen = Number(buf.readBigUInt64LE(26));
  let off = 34 + metaLen;
  if (off + 16 > buf.length) return null;

  const fileCount = Number(buf.readBigUInt64LE(off + 8));
  off += 16;

  const files = [];
  for (let i = 0; i < fileCount; i++) {
    if (off >= buf.length) return null;
    const nameLen = buf.readUInt8(off++);
    if (off + nameLen + 16 > buf.length) return null;
    const name = buf.subarray(off, off + nameLen).toString('utf8');
    off += nameLen;
    const size = Number(buf.readBigUInt64LE(off));
    off += 8;
    const fileOffset = Number(buf.readBigUInt64LE(off));
    off += 8;
    files.push({ name, size, fileOffset });
  }
  return { version, xorMask, files };
}

function classifySngStems(files) {
  const audio = files.filter(
    (f) => AUDIO_EXT_RE.test(f.name) && !/^(crowd|preview)\./i.test(path.basename(f.name))
  );

  const drums = audio.filter((f) => /^drums(_\d+)?\./i.test(f.name));
  const explicitBass = audio.filter((f) => /^bass(_\d+)?\./i.test(f.name));
  const rhythm = audio.filter((f) => /^rhythm(_\d+)?\./i.test(f.name));
  const guitarKeysSong = audio.filter((f) => /^(guitar|keys|song)(_\d+)?\./i.test(f.name));

  const bass = explicitBass.length > 0 ? explicitBass : rhythm;
  const other = explicitBass.length > 0 ? [...guitarKeysSong, ...rhythm] : guitarKeysSong;
  const vocals = audio.filter((f) => /^vocals(_\d+)?\./i.test(f.name));

  if (drums.length === 0 || bass.length === 0 || other.length === 0 || vocals.length === 0) {
    return null;
  }

  const art = files.find((f) => /^album\.(jpg|jpeg|png)$/i.test(f.name)) || null;
  return { drums, bass, other, vocals, art };
}

function unmaskSngSlice(fullBuf, fileOffset, size, xorMask) {
  const raw = fullBuf.subarray(fileOffset, fileOffset + size);
  const out = Buffer.allocUnsafe(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw[i] ^ (xorMask[i & 15] ^ (i & 0xff));
  }
  return out;
}

function runFfmpeg(args, captureStderr) {
  try {
    const out = execFileSync('ffmpeg', ['-hide_banner', '-y', ...args], {
      stdio: captureStderr ? ['ignore', 'pipe', 'pipe'] : 'ignore',
      maxBuffer: 10 * 1024 * 1024
    });
    return { ok: true, stderr: captureStderr ? '' : '' , stdout: out ? out.toString('utf8') : '' };
  } catch (err) {
    return {
      ok: false,
      stderr: err.stderr ? err.stderr.toString('utf8') : err.message
    };
  }
}

function getDurationSeconds(filePath) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { stdio: ['ignore', 'pipe', 'ignore'] }
    ).toString('utf8').trim();
    const val = parseFloat(out);
    return Number.isFinite(val) ? val : 0;
  } catch (_e) {
    return 0;
  }
}

function probeMeanVolumeDb(filePath, startSec, probeLenSec) {
  try {
    execFileSync(
      'ffmpeg',
      ['-hide_banner', '-ss', String(startSec), '-t', String(probeLenSec), '-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'],
      { stdio: ['ignore', 'ignore', 'pipe'], maxBuffer: 4 * 1024 * 1024 }
    );
    return -99;
  } catch (err) {
    // ffmpeg -f null succeeds and writes to stderr, so actually execFileSync returns stdout when exit 0!
    const text = err.stderr ? err.stderr.toString('utf8') : '';
    const m = text.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
    return m ? parseFloat(m[1]) : -99;
  }
}

function measureMeanVolumeDb(filePath, startSec, probeLenSec) {
  const { spawnSync } = require('child_process');
  const res = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-ss', String(startSec), '-t', String(probeLenSec), '-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }
  );
  const text = (res.stderr || '') + (res.stdout || '');
  const m = text.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
  return m ? parseFloat(m[1]) : -99;
}

function chooseHighlightStartSec(drumsTempFiles, previewStartMs, songLengthMs) {
  const firstFile = drumsTempFiles[0];
  const probedDur = getDurationSeconds(firstFile);
  const totalSec = probedDur > 1 ? probedDur : (songLengthMs > 0 ? songLengthMs / 1000 : 180);

  if (totalSec <= CLIP_SECONDS + 2) {
    return { startSec: 0, clipDuration: Math.max(15, Math.floor(totalSec)) };
  }

  const maxStart = Math.max(0, Math.floor(totalSec - CLIP_SECONDS - 1));
  const previewSec = previewStartMs && previewStartMs > 0 ? Math.floor(previewStartMs / 1000) : 35;

  const rawCandidates = [previewSec, 35, 50, 20, 65, 5, 0];
  const candidates = [];
  for (const c of rawCandidates) {
    const clamped = Math.max(0, Math.min(maxStart, c));
    if (!candidates.includes(clamped)) candidates.push(clamped);
  }

  let bestStart = candidates[0];
  let bestDb = -Infinity;

  for (const cand of candidates) {
    const db = measureMeanVolumeDb(firstFile, cand, 10);
    if (db > -30) {
      return { startSec: cand, clipDuration: CLIP_SECONDS };
    }
    if (db > bestDb) {
      bestDb = db;
      bestStart = cand;
    }
  }

  return { startSec: bestStart, clipDuration: CLIP_SECONDS };
}

function convertStemGroupToMp3(inputFiles, startSec, clipDuration, outMp3Path) {
  if (!inputFiles || inputFiles.length === 0) {
    const res = runFfmpeg(
      ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', String(clipDuration), '-b:a', '96k', '-c:a', 'libmp3lame', outMp3Path],
      true
    );
    if (!res.ok) {
      throw new Error(`ffmpeg silent fallback failed for ${path.basename(outMp3Path)}`);
    }
    return;
  }
  const args = [];
  for (const f of inputFiles) {
    args.push('-ss', String(startSec), '-t', String(clipDuration), '-i', f);
  }
  if (inputFiles.length > 1) {
    const inputs = inputFiles.map((_, idx) => `[${idx}:a]`).join('');
    args.push(
      '-filter_complex',
      `${inputs}amix=inputs=${inputFiles.length}:normalize=0:dropout_transition=0,alimiter=limit=0.95[aout]`,
      '-map',
      '[aout]'
    );
  }
  args.push('-ar', '44100', '-ac', '2', '-b:a', '96k', '-c:a', 'libmp3lame', outMp3Path);
  const res = runFfmpeg(args, true);
  if (!res.ok) {
    throw new Error(`ffmpeg failed for ${path.basename(outMp3Path)}: ${res.stderr.slice(-300)}`);
  }
}

async function searchBestEnchorChart(query) {
  const res = await fetch('https://api.enchor.us/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      search: `${query.artist} ${query.title}`,
      per_page: 12,
      page: 1
    })
  });
  if (!res.ok) return null;
  const json = await res.json();
  const list = Array.isArray(json.data) ? json.data : [];

  const normQueryTitle = query.title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const sorted = list.slice().sort((a, b) => {
    const rank = (x) => {
      let s = 0;
      const nm = String(x.name || '').toLowerCase();
      const ch = String(x.charter || '').toLowerCase();
      if (/harmonix|neversoft|activision/.test(ch)) s += 20;
      if (nm.replace(/[^a-z0-9]/g, '').includes(normQueryTitle)) s += 8;
      if (/cover|live|8-bit|remix|acoustic|karaoke/.test(nm + ' ' + String(x.artist || '').toLowerCase())) s -= 15;
      if (x.albumArtMd5) s += 2;
      return s;
    };
    return rank(b) - rank(a);
  });

  let best = null;
  let bestScore = -1;

  for (const item of sorted.slice(0, 8)) {
    if (/\[cover\]/i.test(item.name || '')) continue;
    const hdrRes = await fetch(`https://files.enchor.us/${item.md5}.sng`, {
      headers: { Range: 'bytes=0-16383' }
    });
    if (!hdrRes.ok) continue;
    const hdrBuf = Buffer.from(await hdrRes.arrayBuffer());
    const parsed = parseSngHeader(hdrBuf);
    if (!parsed) continue;
    const stems = classifySngStems(parsed.files);
    if (stems) {
      const stemCount =
        stems.drums.length + stems.bass.length + stems.other.length + stems.vocals.length;
      if (stemCount > bestScore) {
        best = { item, stems };
        bestScore = stemCount;
      }
    }
  }
  return best;
}

async function downloadAndExtractEnchorTrack(query, candidate) {
  const { item } = candidate;
  const displayArtist = sanitizeName(cleanDisplayTitle(item.artist || query.artist));
  const displayTitle = sanitizeName(cleanDisplayTitle(item.name || query.title));
  const folderName = `${displayArtist} - ${displayTitle}`;
  const outDir = path.join(STEMS_DIR, folderName);

  const expectedFiles = ['drums.mp3', 'bass.mp3', 'other.mp3', 'vocals.mp3'];
  const alreadyExists =
    !FORCE &&
    expectedFiles.every((fn) => {
      const p = path.join(outDir, fn);
      return fs.existsSync(p) && fs.statSync(p).size > 10000;
    });

  if (alreadyExists) {
    const metaFile = path.join(outDir, 'meta.json');
    if (fs.existsSync(metaFile)) {
      return JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    }
  }

  console.log(`⬇️  Descargando SNG de Enchor: ${folderName} (${item.charter})...`);
  const sngRes = await fetch(`https://files.enchor.us/${item.md5}.sng`);
  if (!sngRes.ok) {
    throw new Error(`HTTP ${sngRes.status} descargando ${item.md5}.sng`);
  }
  const fullBuf = Buffer.from(await sngRes.arrayBuffer());
  const parsed = parseSngHeader(fullBuf);
  if (!parsed) throw new Error('Cabecera SNGPKG inválida tras descarga');
  const stems = classifySngStems(parsed.files);
  if (!stems) throw new Error('No se encontraron los 4 stems requeridos');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bandle-sng-'));
  try {
    const writeGroup = (groupName, entries) => {
      const outPaths = [];
      entries.forEach((entry, idx) => {
        const ext = path.extname(entry.name) || '.ogg';
        const tmpPath = path.join(tmpDir, `${groupName}_${idx}${ext}`);
        const unmasked = unmaskSngSlice(fullBuf, entry.fileOffset, entry.size, parsed.xorMask);
        fs.writeFileSync(tmpPath, unmasked);
        outPaths.push(tmpPath);
      });
      return outPaths;
    };

    const drumsPaths = writeGroup('drums', stems.drums);
    const bassPaths = writeGroup('bass', stems.bass);
    const otherPaths = writeGroup('other', stems.other);
    const vocalsPaths = writeGroup('vocals', stems.vocals);

    const { startSec, clipDuration } = chooseHighlightStartSec(
      drumsPaths,
      item.preview_start_time,
      item.song_length
    );

    fs.mkdirSync(outDir, { recursive: true });
    convertStemGroupToMp3(drumsPaths, startSec, clipDuration, path.join(outDir, 'drums.mp3'));
    convertStemGroupToMp3(bassPaths, startSec, clipDuration, path.join(outDir, 'bass.mp3'));
    convertStemGroupToMp3(otherPaths, startSec, clipDuration, path.join(outDir, 'other.mp3'));
    convertStemGroupToMp3(vocalsPaths, startSec, clipDuration, path.join(outDir, 'vocals.mp3'));

    // Extract or fetch album cover
    let hasCover = false;
    if (stems.art) {
      const artBuf = unmaskSngSlice(fullBuf, stems.art.fileOffset, stems.art.size, parsed.xorMask);
      if (/\.png$/i.test(stems.art.name)) {
        const tmpArt = path.join(tmpDir, 'art.png');
        fs.writeFileSync(tmpArt, artBuf);
        const r = runFfmpeg(['-i', tmpArt, path.join(outDir, 'cover.jpg')]);
        hasCover = r.ok;
      } else {
        fs.writeFileSync(path.join(outDir, 'cover.jpg'), artBuf);
        hasCover = true;
      }
    } else if (item.albumArtMd5) {
      try {
        const artRes = await fetch(`https://files.enchor.us/${item.albumArtMd5}.jpg`);
        if (artRes.ok) {
          fs.writeFileSync(path.join(outDir, 'cover.jpg'), Buffer.from(await artRes.arrayBuffer()));
          hasCover = true;
        }
      } catch (_e) {}
    }

    const parsedYear = Number(String(item.year || query.year || '').slice(0, 4)) || query.year || 2000;
    const meta = {
      title: displayTitle,
      artist: displayArtist,
      year: parsedYear,
      genre: item.genre || query.genre || 'Pop / Rock',
      folder: folderName,
      durationSec: clipDuration,
      highlightStartSec: startSec,
      source: 'enchor',
      hasCover
    };
    fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2));
    console.log(`✅ Listo: ${folderName} (${clipDuration}s desde ${startSec}s)`);
    return meta;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function fetchMusdbFallback(neededCount) {
  if (neededCount <= 0) return [];
  const url = 'https://github.com/sigsep/sigsep-mus-db/releases/download/v0.4.0/MUSDB18-7-STEMS.zip';
  console.log(`⬇️  Descargando respaldo MUSDB18 sample (${url})...`);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bandle-musdb-'));
  const added = [];
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} descargando MUSDB18 sample`);
    const zipPath = path.join(tmpDir, 'musdb.zip');
    fs.writeFileSync(zipPath, Buffer.from(await res.arrayBuffer()));

    const extractDir = path.join(tmpDir, 'extracted');
    fs.mkdirSync(extractDir, { recursive: true });
    execFileSync('unzip', ['-q', zipPath, '-d', extractDir]);

    // Walk extracted files looking for *.stem.mp4 or folders containing drums/bass/other/vocals
    const walk = (dir) => {
      let entries = [];
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, item.name);
        if (item.isDirectory()) entries = entries.concat(walk(full));
        else entries.push(full);
      }
      return entries;
    };

    const files = walk(extractDir);
    const stemMp4s = files.filter((f) => /\.stem\.mp4$/i.test(f));

    for (const mp4 of stemMp4s) {
      if (added.length >= neededCount) break;
      const base = sanitizeName(path.basename(mp4).replace(/\.stem\.mp4$/i, ''));
      const parts = base.split(' - ');
      const artist = sanitizeName(parts[0] || 'MUSDB18 Artist');
      const title = sanitizeName(parts.slice(1).join(' - ') || base);
      const folderName = `${artist} - ${title}`;
      const outDir = path.join(STEMS_DIR, folderName);
      fs.mkdirSync(outDir, { recursive: true });

      // MUSDB18 stem.mp4 stream map: 0=mixture, 1=drums, 2=bass, 3=other, 4=vocals
      const mapStreams = [
        ['drums.mp3', '0:a:1'],
        ['bass.mp3', '0:a:2'],
        ['other.mp3', '0:a:3'],
        ['vocals.mp3', '0:a:4']
      ];
      for (const [outName, streamMap] of mapStreams) {
        const r = runFfmpeg(
          ['-i', mp4, '-map', streamMap, '-ar', '44100', '-ac', '2', '-b:a', '96k', '-c:a', 'libmp3lame', path.join(outDir, outName)],
          true
        );
        if (!r.ok) throw new Error(r.stderr);
      }
      const meta = {
        title,
        artist,
        year: 2017,
        genre: 'MUSDB18 Studio Stems',
        folder: folderName,
        durationSec: Math.round(getDurationSeconds(path.join(outDir, 'drums.mp3')) || 7),
        highlightStartSec: 0,
        source: 'musdb18',
        hasCover: false
      };
      fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2));
      added.push(meta);
      console.log(`✅ MUSDB18 extraído: ${folderName}`);
    }
    return added;
  } catch (err) {
    console.warn('⚠️  Error en respaldo MUSDB18:', err.message);
    return added;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function getDirSizeBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += getDirSizeBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

function buildCatalogFromDisk() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(STEMS_DIR)) {
    fs.writeFileSync(CATALOG_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), totalTracks: 0, tracks: [] }, null, 2));
    return [];
  }

  const dirs = fs
    .readdirSync(STEMS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const tracks = [];
  for (const folder of dirs) {
    const dirPath = path.join(STEMS_DIR, folder);
    const reqStems = ['drums.mp3', 'bass.mp3', 'other.mp3', 'vocals.mp3'];
    const allPresent = reqStems.every(
      (f) => fs.existsSync(path.join(dirPath, f)) && fs.statSync(path.join(dirPath, f)).size > 5000
    );
    if (!allPresent) continue;

    let meta = {};
    const metaPath = path.join(dirPath, 'meta.json');
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch (_e) {}
    }

    const parts = folder.split(' - ');
    const artist = meta.artist || parts[0] || 'Artista';
    const title = meta.title || parts.slice(1).join(' - ') || folder;
    const hasCover = fs.existsSync(path.join(dirPath, 'cover.jpg'));
    const encodedFolder = encodeURIComponent(folder);

    tracks.push({
      id: `mt_${String(tracks.length + 1).padStart(2, '0')}`,
      title,
      artist,
      year: meta.year || 2000,
      genre: meta.genre || 'Pop / Rock',
      folder,
      durationSec: meta.durationSec || Math.round(getDurationSeconds(path.join(dirPath, 'drums.mp3')) || 55),
      source: meta.source || 'enchor',
      coverUrl: hasCover ? `/stems/${encodedFolder}/cover.jpg` : null,
      stems: {
        drums: `/stems/${encodedFolder}/drums.mp3`,
        bass: `/stems/${encodedFolder}/bass.mp3`,
        other: `/stems/${encodedFolder}/other.mp3`,
        vocals: `/stems/${encodedFolder}/vocals.mp3`
      }
    });
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    totalTracks: tracks.length,
    tracks
  };
  fs.writeFileSync(CATALOG_PATH, JSON.stringify(payload, null, 2));
  return tracks;
}

function updateGitignoreIfLarge(totalBytes) {
  const sizeMB = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(`📦 Tamaño total de public/stems/: ${sizeMB} MB`);
  const rulesToEnsure = ['public/stems/*.mp3', 'public/stems/**/*.mp3'];
  const current = fs.existsSync(GITIGNORE_PATH) ? fs.readFileSync(GITIGNORE_PATH, 'utf8') : '';
  const lines = current.split(/\r?\n/);

  if (totalBytes <= MAX_REPO_STEMS_BYTES) {
    const filtered = lines.filter((l) => !rulesToEnsure.includes(l.trim()));
    if (filtered.length !== lines.length) {
      while (filtered.length > 0 && filtered[filtered.length - 1] === '') {
        filtered.pop();
      }
      fs.writeFileSync(GITIGNORE_PATH, filtered.join('\n') + '\n');
      console.log('✓ Menor o igual a 50 MB -> limpiadas reglas *.mp3 de .gitignore para incluir las muestras.');
    } else {
      console.log('✓ Menor a 50 MB: se puede incluir en el repositorio.');
    }
    return;
  }

  let changed = false;
  for (const rule of rulesToEnsure) {
    if (!lines.includes(rule)) {
      lines.push(rule);
      changed = true;
    }
  }
  if (changed) {
    fs.writeFileSync(GITIGNORE_PATH, lines.filter((l, idx, a) => !(idx === a.length - 1 && l === '')).join('\n') + '\n');
    console.log('📝 public/stems/ supera 50 MB -> agregado public/stems/*.mp3 y public/stems/**/*.mp3 a .gitignore');
  }
}

async function main() {
  fs.mkdirSync(STEMS_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });

  let existing = buildCatalogFromDisk();
  console.log(`🎵 Pistas multitrack ya en disco: ${existing.length}`);

  if (existing.length < TARGET_TRACKS || FORCE) {
    for (const q of CURATED_QUERIES) {
      const currentCount = buildCatalogFromDisk().length;
      if (!FORCE && currentCount >= TARGET_TRACKS) break;

      const expectedFolder = sanitizeName(`${q.artist} - ${q.title}`);
      if (!FORCE && existing.some((t) => t.folder.toLowerCase() === expectedFolder.toLowerCase())) {
        continue;
      }

      try {
        const match = await searchBestEnchorChart(q);
        if (!match) {
          console.log(`⏭️  Sin 4 stems claros en Enchor: ${q.artist} - ${q.title}`);
          continue;
        }
        await downloadAndExtractEnchorTrack(q, match);
      } catch (err) {
        console.warn(`⚠️  Fallo en ${q.artist} - ${q.title}: ${err.message}`);
      }
    }
  }

  let finalTracks = buildCatalogFromDisk();
  if (finalTracks.length < MIN_REQUIRED_TRACKS || INCLUDE_MUSDB) {
    const needed = Math.max(4, MIN_REQUIRED_TRACKS - finalTracks.length);
    await fetchMusdbFallback(needed);
    finalTracks = buildCatalogFromDisk();
  }

  const totalBytes = getDirSizeBytes(STEMS_DIR);
  updateGitignoreIfLarge(totalBytes);

  console.log(`\n🎉 Catálogo generado en ${CATALOG_PATH}: ${finalTracks.length} canciones multitrack listas!`);
}

main().catch((err) => {
  console.error('❌ Error fatal en fetch_stems.js:', err);
  process.exit(1);
});
