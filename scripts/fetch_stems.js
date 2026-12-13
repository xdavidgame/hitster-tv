'use strict';

/**
 * Automatic Multitrack Stem Downloader & Normalizer for "Desbloquea la Pista" (Bandle 7-stage mode).
 *
 * Primary Source: Chorus Encore API (https://api.enchor.us/search + /search/advanced + https://files.enchor.us/<md5>.sng)
 * Secondary Fallback: MUSDB18 open 7-stem sample pack (https://github.com/sigsep/sigsep-mus-db/releases)
 *
 * Features:
 *  - Searches a curated priority hit list (EDM, 80s, Rock, Pop) and fills remaining quota from
 *    popular verified full-band multitrack charts by recognized artists (skipping duplicates).
 *  - Downloads & converts in parallel batches of 3 workers (`--concurrency=3`).
 *  - Encodes lightweight 88 kbps MP3s (`drums.mp3`, `bass.mp3`, `other.mp3`, `vocals.mp3`, plus
 *    separate `keys.mp3` when the chart includes dedicated keyboards alongside guitar/backing).
 *  - Generates silent fallback stems for missing minor layers and cleans temp directories immediately.
 *  - Rebuilds `data/multitracks_catalog.json` and keeps `public/stems/` in `.gitignore` above 50 MB.
 *
 * Usage:
 *   node scripts/fetch_stems.js --add=100
 *   node scripts/fetch_stems.js --limit=128 --concurrency=3
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFileSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const STEMS_DIR = path.join(ROOT_DIR, 'public', 'stems');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const CATALOG_PATH = path.join(DATA_DIR, 'multitracks_catalog.json');
const GITIGNORE_PATH = path.join(ROOT_DIR, '.gitignore');

const CLIP_SECONDS = 55;
const MP3_BITRATE = '88k';
const MAX_REPO_STEMS_BYTES = 50 * 1024 * 1024; // 50 MB

const addArg = process.argv.find((a) => a.startsWith('--add='));
const limitArg = process.argv.find((a) => a.startsWith('--limit='));
const concArg = process.argv.find((a) => a.startsWith('--concurrency='));

const ADD_NEW_DEFAULT = addArg ? Math.max(0, parseInt(addArg.split('=')[1], 10) || 0) : 100;
const EXPLICIT_LIMIT = limitArg ? Math.max(1, parseInt(limitArg.split('=')[1], 10) || 100) : null;
const CONCURRENCY = concArg ? Math.max(1, Math.min(6, parseInt(concArg.split('=')[1], 10) || 3)) : 3;
const FORCE = process.argv.includes('--force');
const INCLUDE_MUSDB = process.argv.includes('--include-musdb');

const AUDIO_EXT_RE = /\.(opus|ogg|mp3|wav|flac|m4a)$/i;
const DISQUALIFY_RE =
  /(\[|\()?(cover|live|acoustic|8-?bit|parody|medley|karaoke|demo|tv size|ghx|instrumental|mashup|sped up|nightcore|remake|wavegroup)/i;

// ~68 priority hits requested by the user (existing catalog entries are automatically skipped)
const PRIORITY_QUERIES = [
  // EDM & Dance
  { artist: 'David Guetta', title: 'Titanium', genre: 'EDM / Dance', year: 2011 },
  { artist: 'David Guetta', title: 'Memories', genre: 'EDM / Dance', year: 2009 },
  { artist: 'David Guetta', title: 'Without You', genre: 'EDM / Dance', year: 2011 },
  { artist: 'Martin Garrix', title: 'Animals', genre: 'EDM / Dance', year: 2013 },
  { artist: 'Martin Garrix', title: 'Scared to Be Lonely', genre: 'EDM / Dance', year: 2017 },
  { artist: 'Zedd', title: 'Clarity', genre: 'EDM / Dance', year: 2012 },
  { artist: 'Zedd', title: 'The Middle', genre: 'EDM / Pop', year: 2018 },
  { artist: 'Pitbull', title: 'Give Me Everything', genre: 'Dance-Pop', year: 2011 },
  { artist: 'Pitbull', title: 'Timber', genre: 'Dance-Pop', year: 2013 },
  { artist: 'Pitbull', title: 'Hotel Room Service', genre: 'Dance-Pop', year: 2009 },
  { artist: 'LMFAO', title: 'Party Rock Anthem', genre: 'EDM / Dance', year: 2011 },
  { artist: 'LMFAO', title: 'Sexy and I Know It', genre: 'EDM / Dance', year: 2011 },
  { artist: 'Black Eyed Peas', title: 'I Gotta Feeling', genre: 'Dance-Pop', year: 2009 },
  { artist: 'Black Eyed Peas', title: 'Boom Boom Pow', genre: 'Dance-Pop', year: 2009 },
  { artist: 'Black Eyed Peas', title: 'Pump It', genre: 'Hip-Hop / Dance', year: 2006 },
  { artist: 'Black Eyed Peas', title: 'Rock That Body', genre: 'Dance-Pop', year: 2010 },
  { artist: 'Major Lazer', title: 'Lean On', genre: 'EDM / Dance', year: 2015 },
  { artist: 'Robin Schulz', title: 'Sugar', genre: 'EDM / Dance', year: 2015 },
  { artist: 'Eric Prydz', title: 'Call On Me', genre: 'EDM / House', year: 2004 },
  { artist: 'Darude', title: 'Sandstorm', genre: 'EDM / Trance', year: 1999 },
  { artist: 'Foster the People', title: 'Pumped Up Kicks', genre: 'Indie Pop', year: 2010 },
  { artist: 'MGMT', title: 'Kids', genre: 'Synth-Pop / Indie', year: 2007 },
  { artist: 'MGMT', title: 'Electric Feel', genre: 'Synth-Pop / Indie', year: 2007 },

  // 80s & Clásicos Atemporales
  { artist: 'Bon Jovi', title: "It's My Life", genre: 'Rock', year: 2000 },
  { artist: "Guns N' Roses", title: "Sweet Child O' Mine", genre: 'Hard Rock', year: 1987 },
  { artist: "Guns N' Roses", title: 'Welcome to the Jungle', genre: 'Hard Rock', year: 1987 },
  { artist: 'AC/DC', title: 'Back in Black', genre: 'Hard Rock', year: 1980 },
  { artist: 'AC/DC', title: 'Highway to Hell', genre: 'Hard Rock', year: 1979 },
  { artist: 'AC/DC', title: 'Thunderstruck', genre: 'Hard Rock', year: 1990 },
  { artist: 'Earth, Wind & Fire', title: 'September', genre: 'Disco / Funk', year: 1978 },
  { artist: 'Whitney Houston', title: 'I Wanna Dance with Somebody', genre: 'Pop / 80s', year: 1987 },
  { artist: 'Cyndi Lauper', title: 'Girls Just Want to Have Fun', genre: 'Pop / 80s', year: 1983 },
  { artist: 'Eurythmics', title: 'Sweet Dreams', genre: 'Synth-Pop / 80s', year: 1983 },
  { artist: 'Depeche Mode', title: 'Enjoy the Silence', genre: 'Synth-Pop', year: 1990 },
  { artist: 'Journey', title: "Don't Stop Believin'", genre: 'Classic Rock', year: 1981 },
  { artist: 'Survivor', title: 'Eye of the Tiger', genre: 'Classic Rock / 80s', year: 1982 },
  { artist: 'Elton John', title: "I'm Still Standing", genre: 'Pop Rock / 80s', year: 1983 },
  { artist: 'Phil Collins', title: 'In the Air Tonight', genre: 'Pop Rock / 80s', year: 1981 },

  // Pop & 2000s/2010s
  { artist: 'Maroon 5', title: 'Moves Like Jagger', genre: 'Pop', year: 2011 },
  { artist: 'Maroon 5', title: 'Sugar', genre: 'Pop', year: 2014 },
  { artist: 'Maroon 5', title: 'Payphone', genre: 'Pop', year: 2012 },
  { artist: 'Dua Lipa', title: 'Levitating', genre: 'Dance-Pop', year: 2020 },
  { artist: 'Dua Lipa', title: "Don't Start Now", genre: 'Dance-Pop', year: 2019 },
  { artist: 'Justin Timberlake', title: "Can't Stop the Feeling!", genre: 'Pop', year: 2016 },
  { artist: 'Justin Timberlake', title: 'SexyBack', genre: 'Pop / R&B', year: 2006 },
  { artist: 'Britney Spears', title: 'Toxic', genre: 'Pop', year: 2003 },
  { artist: 'Britney Spears', title: '...Baby One More Time', genre: 'Pop', year: 1998 },
  { artist: 'Backstreet Boys', title: 'I Want It That Way', genre: 'Pop', year: 1999 },
  { artist: 'Shakira', title: "Hips Don't Lie", genre: 'Latin Pop', year: 2005 },
  { artist: 'Shakira', title: 'Waka Waka', genre: 'Latin Pop', year: 2010 },
  { artist: 'Ricky Martin', title: "Livin' la Vida Loca", genre: 'Latin Pop', year: 1999 },
  { artist: 'Luis Fonsi', title: 'Despacito', genre: 'Latin Pop', year: 2017 },
  { artist: 'Daddy Yankee', title: 'Gasolina', genre: 'Reggaeton', year: 2004 },
  { artist: 'Blink-182', title: 'All the Small Things', genre: 'Pop Punk', year: 1999 },
  { artist: 'Green Day', title: 'American Idiot', genre: 'Punk Rock', year: 2004 },
  { artist: 'Red Hot Chili Peppers', title: "Can't Stop", genre: 'Funk Rock', year: 2002 },
  { artist: 'Coldplay', title: 'A Sky Full of Stars', genre: 'Pop / EDM', year: 2014 },
  { artist: 'Imagine Dragons', title: 'Believer', genre: 'Pop Rock', year: 2017 },
  { artist: 'Imagine Dragons', title: 'Radioactive', genre: 'Alternative Rock', year: 2012 },
  { artist: 'Ed Sheeran', title: 'Shape of You', genre: 'Pop', year: 2017 },
  { artist: 'Harry Styles', title: 'As It Was', genre: 'Pop', year: 2022 },
  { artist: 'Miley Cyrus', title: 'Flowers', genre: 'Pop', year: 2023 },
  { artist: 'Miley Cyrus', title: 'Party in the U.S.A.', genre: 'Pop', year: 2009 },
  { artist: 'Taylor Swift', title: 'Shake It Off', genre: 'Pop', year: 2014 },
  { artist: 'Taylor Swift', title: 'Blank Space', genre: 'Pop', year: 2014 },
  { artist: 'Ariana Grande', title: 'Break Free', genre: 'Dance-Pop', year: 2014 },
  { artist: 'Ariana Grande', title: '7 rings', genre: 'Pop', year: 2019 }
];

// Broad list of globally recognized artists for automatic popular multitrack fill
const RECOGNIZED_ARTISTS = [
  'Queen', 'Michael Jackson', 'Madonna', 'ABBA', 'Bruno Mars', 'Lady Gaga', 'Maroon 5',
  'Coldplay', 'Green Day', 'Blink-182', 'Red Hot Chili Peppers', 'Bon Jovi', 'Journey',
  'Elton John', 'Billy Joel', 'David Bowie', 'Blondie', 'Depeche Mode', 'Duran Duran',
  'The Cure', 'The Police', 'Tears for Fears', 'Fleetwood Mac', 'Foo Fighters', 'The Killers',
  'Paramore', 'Fall Out Boy', 'Panic! at the Disco', 'My Chemical Romance', 'Weezer',
  'No Doubt', 'Gwen Stefani', 'Avril Lavigne', 'Kelly Clarkson', 'Katy Perry', 'Rihanna',
  'Amy Winehouse', 'Franz Ferdinand', 'Arctic Monkeys', 'The Strokes', 'Kings of Leon',
  'Muse', 'Linkin Park', 'Evanescence', 'Imagine Dragons', 'Oasis', 'Blur', 'The Cranberries',
  'R.E.M.', 'U2', 'Aerosmith', 'KISS', 'Ozzy Osbourne', 'Metallica', 'Iron Maiden',
  'Def Leppard', 'Van Halen', 'Heart', 'Pat Benatar', 'Joan Jett', 'Billy Idol',
  'Stevie Wonder', 'Kool & The Gang', 'Chic', 'Earth, Wind & Fire', 'Jackson 5',
  'Marvin Gaye', 'Toto', 'Foreigner', 'Boston', 'Kansas', 'Survivor', 'Santana',
  'Lenny Kravitz', 'Beastie Boys', 'OutKast', 'Smash Mouth', 'Sublime', 'Nirvana',
  'Pearl Jam', 'Soundgarden', 'System of a Down', 'Lynyrd Skynyrd',
  'Creedence Clearwater Revival', 'The Rolling Stones', 'The Who', 'The Doors', 'The Beatles',
  'Guns N\' Roses', 'AC/DC', 'Ramones', 'The Clash', 'Talking Heads', 'INXS', 'Roxette',
  'The Cars', 'Hall & Oates', 'Huey Lewis and the News', 'Kenny Loggins', 'Bryan Adams',
  'a-ha', 'Cyndi Lauper', 'Whitney Houston', 'Phil Collins', 'Genesis', 'Peter Gabriel',
  'Stevie Nicks', 'Tom Petty', 'Bruce Springsteen', 'Eagles', 'Steve Miller Band',
  'Chicago', 'Doobie Brothers', 'Dire Straits', 'Pink Floyd', 'Led Zeppelin', 'Black Sabbath',
  'Deep Purple', 'Judas Priest', 'Scorpions', 'Europe', 'Whitesnake', 'Twisted Sister',
  'Mötley Crüe', 'Poison', 'Nickelback', '3 Doors Down', 'Creed', 'Audioslave',
  'Rage Against the Machine', 'Stone Temple Pilots', 'Alice in Chains', 'Smashing Pumpkins',
  'Nine Inch Nails', 'Incubus', '311', 'Sum 41', 'Good Charlotte', 'The Offspring',
  'Rise Against', 'Jimmy Eat World', 'Yellowcard', 'Simple Plan', 'All Time Low',
  'Twenty One Pilots', 'OneRepublic', 'The Script', 'Train', 'John Mayer', 'Jason Mraz',
  'Shania Twain', 'Alanis Morissette', 'Sheryl Crow', 'P!nk', 'P!NK', 'Christina Aguilera',
  'Nelly Furtado', 'Fergie', 'Black Eyed Peas', 'Pitbull', 'Flo Rida', 'LMFAO',
  'Justin Timberlake', 'Usher', 'Pharrell Williams', 'Snoop Dogg', 'Eminem', 'Run-DMC',
  'Gorillaz', 'Daft Punk', 'Moby', 'Fatboy Slim', 'The Chemical Brothers', 'Prodigy',
  'Foster the People', 'MGMT', 'Phoenix', 'Two Door Cinema Club', 'Vampire Weekend',
  'Cage the Elephant', 'The Black Keys', 'The White Stripes', 'Jack White', 'Beck',
  'Cake', 'Barenaked Ladies', 'They Might Be Giants', 'Hozier', 'Lorde', 'Billie Eilish',
  'Dua Lipa', 'Harry Styles', 'Ed Sheeran', 'Taylor Swift', 'Miley Cyrus', 'Ariana Grande',
  'Justin Bieber', 'Sia', 'Shawn Mendes', 'Demi Lovato', 'Miley Cyrus', 'Selena Gomez',
  'Jonas Brothers', 'The Weeknd', 'Carly Rae Jepsen', 'Walk the Moon', 'DNCE',
  'Mark Ronson', 'Ellie Goulding', 'Avicii', 'Calvin Harris', 'Zedd', 'David Guetta',
  'Santana', 'Juanes', 'Mana', 'Maná', 'Soda Stereo', 'Shakira', 'Ricky Martin'
];

// ============================================================================
// String Normalization & Deduplication Helpers
// ============================================================================

function sanitizeName(str) {
  return String(str || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripChartSuffixes(str) {
  return String(str || '')
    .replace(/\s*\[(cover|rb\d*[^\]]*|gh\d*[^\]]*|live[^\]]*|remaster[^\]]*|explicit[^\]]*)\]/gi, '')
    .replace(
      /\s*\((rb\d*[^)]*|gh\d*[^)]*|full band|remaster[^)]*|explicit|clean|album version|single version|radio edit|wavegroup)\)/gi,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDisplayTitle(str) {
  return stripChartSuffixes(str);
}

function cleanFolderSegment(str) {
  return stripChartSuffixes(str)
    .replace(/&/g, ' and ')
    .replace(/[<>:"/\\|?*\x00-\x1f!#$%+;=~()[\]^{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalToken(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(\w+)in\b/g, '$1ing')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalTitle(str) {
  let s = stripChartSuffixes(str)
    .replace(/\s*\((feat\.|ft\.|featuring|with)[^)]*\)/gi, '')
    .replace(/\s*\[[^\]]*\]/g, '');
  return canonicalToken(s).replace(/\s+/g, '');
}

function canonicalArtistList(artistStr, titleStr) {
  const combined = `${artistStr || ''} ${titleStr || ''}`;
  const artists = new Set();

  const mainRaw = stripChartSuffixes(artistStr)
    .replace(/\b(feat\.?|ft\.?|featuring|with)\b.*/gi, '')
    .trim();
  const mainNorm = canonicalToken(mainRaw).replace(/^the\s+/, '').replace(/\s+/g, '');
  if (mainNorm) artists.add(mainNorm);

  // Split collaborations like "Queen & David Bowie" or "Flo Rida ft. T-Pain"
  const parts = String(artistStr || '')
    .split(/\s*(?:&|,|\band\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bx\b)\s*/i)
    .map((p) => canonicalToken(p).replace(/^the\s+/, '').replace(/\s+/g, ''))
    .filter((p) => p.length >= 3);
  for (const p of parts) artists.add(p);

  // Featured artist inside title
  const featMatch = combined.match(/\b(?:feat\.?|ft\.?|featuring)\s+([^()[\]]+)/i);
  if (featMatch && featMatch[1]) {
    const fNorm = canonicalToken(featMatch[1]).replace(/^the\s+/, '').replace(/\s+/g, '');
    if (fNorm.length >= 3) artists.add(fNorm);
  }

  return [...artists];
}

function buildSongKeys(artist, title) {
  const cTitle = canonicalTitle(title);
  if (!cTitle) return [];
  const cArtists = canonicalArtistList(artist, title);
  return cArtists.map((a) => `${a}|${cTitle}`);
}

function buildRecognizedArtistSet() {
  const set = new Set();
  for (const a of RECOGNIZED_ARTISTS) {
    const n = canonicalToken(a).replace(/^the\s+/, '').replace(/\s+/g, '');
    if (n) set.add(n);
  }
  return set;
}

const RECOGNIZED_ARTIST_SET = buildRecognizedArtistSet();

function isRecognizedArtist(artistStr) {
  return canonicalArtistList(artistStr, '').some((a) => RECOGNIZED_ARTIST_SET.has(a));
}

function isDisqualifiedChart(item) {
  const txt = `${item.name || ''} ${item.artist || ''}`;
  return DISQUALIFY_RE.test(txt);
}

// ============================================================================
// SNG Binary Parser & Stem Classification
// ============================================================================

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

  const drums = audio.filter((f) => /^drums(_\d+)?\./i.test(path.basename(f.name)));
  const explicitBass = audio.filter((f) => /^bass(_\d+)?\./i.test(path.basename(f.name)));
  const rhythm = audio.filter((f) => /^rhythm(_\d+)?\./i.test(path.basename(f.name)));
  const keysRaw = audio.filter((f) => /^keys(_\d+)?\./i.test(path.basename(f.name)));
  const guitarRaw = audio.filter((f) => /^guitar(_\d+)?\./i.test(path.basename(f.name)));
  const backingRaw = audio.filter((f) => /^(song|backing|synth)(_\d+)?\./i.test(path.basename(f.name)));
  const vocals = audio.filter((f) => /^vocals(_\d+)?\./i.test(path.basename(f.name)));

  const bass = explicitBass.length > 0 ? explicitBass : rhythm;
  const extraRhythm = explicitBass.length > 0 ? rhythm : [];
  const leadAndExtra = [...guitarRaw, ...extraRhythm, ...backingRaw];

  const distinctGroups = [
    drums.length > 0,
    bass.length > 0,
    keysRaw.length + leadAndExtra.length > 0,
    vocals.length > 0
  ].filter(Boolean).length;

  // Require real drums + isolated vocals + at least 3 distinct groups (so vocals aren't baked into drums/other)
  if (drums.length === 0 || vocals.length === 0 || distinctGroups < 3) {
    return null;
  }

  let separateKeys = [];
  let other = [];
  if (keysRaw.length > 0 && leadAndExtra.length > 0) {
    separateKeys = keysRaw;
    other = leadAndExtra;
  } else {
    separateKeys = [];
    other = [...leadAndExtra, ...keysRaw];
  }

  const stemScore =
    drums.length +
    bass.length +
    other.length +
    separateKeys.length * 2 +
    vocals.length +
    (distinctGroups === 4 ? 10 : 0);

  const art = files.find((f) => /^album\.(jpg|jpeg|png)$/i.test(path.basename(f.name))) || null;
  return {
    drums,
    bass,
    other,
    keys: separateKeys,
    vocals,
    art,
    distinctGroups,
    stemScore
  };
}

function unmaskSngSlice(fullBuf, fileOffset, size, xorMask) {
  const raw = fullBuf.subarray(fileOffset, fileOffset + size);
  const out = Buffer.allocUnsafe(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw[i] ^ (xorMask[i & 15] ^ (i & 0xff));
  }
  return out;
}

// ============================================================================
// Async Media Helpers (ffmpeg / ffprobe)
// ============================================================================

function spawnCapture(cmd, args) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const outChunks = [];
    const errChunks = [];
    child.stdout.on('data', (d) => outChunks.push(d));
    child.stderr.on('data', (d) => errChunks.push(d));
    child.on('error', (err) => {
      resolve({ ok: false, stdout: '', stderr: err.message });
    });
    child.on('close', (code) => {
      resolve({
        ok: code === 0,
        stdout: Buffer.concat(outChunks).toString('utf8'),
        stderr: Buffer.concat(errChunks).toString('utf8')
      });
    });
  });
}

function runFfmpegAsync(args) {
  return spawnCapture('ffmpeg', ['-hide_banner', '-y', ...args]);
}

function getDurationSecondsSync(filePath) {
  try {
    const out = execFileSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { stdio: ['ignore', 'pipe', 'ignore'] }
    )
      .toString('utf8')
      .trim();
    const val = parseFloat(out);
    return Number.isFinite(val) ? val : 0;
  } catch (_e) {
    return 0;
  }
}

async function getDurationSecondsAsync(filePath) {
  const r = await spawnCapture('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath
  ]);
  const val = parseFloat((r.stdout || '').trim());
  return Number.isFinite(val) ? val : 0;
}

async function measureMeanVolumeDbAsync(filePath, startSec, probeLenSec) {
  const res = await spawnCapture('ffmpeg', [
    '-hide_banner',
    '-ss',
    String(startSec),
    '-t',
    String(probeLenSec),
    '-i',
    filePath,
    '-af',
    'volumedetect',
    '-f',
    'null',
    '-'
  ]);
  const text = (res.stderr || '') + (res.stdout || '');
  const m = text.match(/mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/);
  return m ? parseFloat(m[1]) : -99;
}

async function chooseHighlightStartSec(drumsTempFiles, previewStartMs, songLengthMs) {
  const firstFile = drumsTempFiles[0];
  const probedDur = await getDurationSecondsAsync(firstFile);
  const totalSec = probedDur > 1 ? probedDur : songLengthMs > 0 ? songLengthMs / 1000 : 180;

  if (totalSec <= CLIP_SECONDS + 2) {
    return { startSec: 0, clipDuration: Math.max(15, Math.floor(totalSec)) };
  }

  const maxStart = Math.max(0, Math.floor(totalSec - CLIP_SECONDS - 1));
  const previewSec = previewStartMs && previewStartMs > 0 ? Math.floor(previewStartMs / 1000) : 35;

  const rawCandidates = [previewSec, 45, 60, 30, 75, 15, 0];
  const candidates = [];
  for (const c of rawCandidates) {
    const clamped = Math.max(0, Math.min(maxStart, c));
    if (!candidates.includes(clamped)) candidates.push(clamped);
  }

  let bestStart = candidates[0];
  let bestDb = -Infinity;

  for (const cand of candidates) {
    const db = await measureMeanVolumeDbAsync(firstFile, cand, 10);
    if (db > -28) {
      return { startSec: cand, clipDuration: CLIP_SECONDS };
    }
    if (db > bestDb) {
      bestDb = db;
      bestStart = cand;
    }
  }

  return { startSec: bestStart, clipDuration: CLIP_SECONDS };
}

async function convertStemGroupToMp3(inputFiles, startSec, clipDuration, outMp3Path) {
  if (!inputFiles || inputFiles.length === 0) {
    const res = await runFfmpegAsync([
      '-threads', '1',
      '-f', 'lavfi',
      '-i', 'anullsrc=r=44100:cl=stereo',
      '-t', String(clipDuration),
      '-b:a', MP3_BITRATE,
      '-c:a', 'libmp3lame',
      outMp3Path
    ]);
    if (!res.ok) {
      throw new Error(`ffmpeg silent fallback failed for ${path.basename(outMp3Path)}`);
    }
    return;
  }

  const args = ['-threads', '1'];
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
  args.push('-ar', '44100', '-ac', '2', '-b:a', MP3_BITRATE, '-c:a', 'libmp3lame', outMp3Path);
  const res = await runFfmpegAsync(args);
  if (!res.ok) {
    throw new Error(`ffmpeg failed for ${path.basename(outMp3Path)}: ${res.stderr.slice(-260)}`);
  }
}

// ============================================================================
// Enchor API Query & Probe Helpers
// ============================================================================

async function fetchJsonWithRetry(url, bodyObj, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj)
      });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch (_err) {
      if (attempt === retries) return null;
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  return null;
}

async function fetchBinaryWithRetry(url, headers = {}, retries = 2) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        continue;
      }
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      lastErr = err;
      if (err && err.status && err.status < 500 && err.status !== 429) throw err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      }
    }
  }
  throw lastErr || new Error('fetch failed');
}

async function probeSngStems(md5) {
  for (const rangeEnd of [32767, 65535]) {
    try {
      const hdrBuf = await fetchBinaryWithRetry(`https://files.enchor.us/${md5}.sng`, {
        Range: `bytes=0-${rangeEnd}`
      });
      const parsed = parseSngHeader(hdrBuf);
      if (parsed) {
        return classifySngStems(parsed.files);
      }
    } catch (_err) {
      return null;
    }
  }
  return null;
}

function matchesPriorityQuery(item, query) {
  const itemTitle = canonicalTitle(item.name);
  const qTitle = canonicalTitle(query.title);
  if (!itemTitle || !qTitle) return false;

  const titleMatch =
    itemTitle === qTitle ||
    (qTitle.length >= 6 && (itemTitle.startsWith(qTitle) || qTitle.startsWith(itemTitle)));
  if (!titleMatch) return false;

  const qArtist = canonicalArtistList(query.artist, '')[0];
  const itemArtists = canonicalArtistList(item.artist, item.name);
  return itemArtists.some((a) => a === qArtist || a.includes(qArtist) || qArtist.includes(a));
}

async function searchPriorityCandidates(query) {
  const candidates = [];
  const seenMd5 = new Set();

  const collect = (arr) => {
    for (const item of arr || []) {
      if (!item || !item.md5 || seenMd5.has(item.md5)) continue;
      if (isDisqualifiedChart(item)) continue;
      if (!matchesPriorityQuery(item, query)) continue;
      seenMd5.add(item.md5);
      candidates.push(item);
    }
  };

  // Query both /search/advanced and /search for best coverage
  const adv = await fetchJsonWithRetry('https://api.enchor.us/search/advanced', {
    artist: { value: query.artist, exact: false, exclude: false },
    name: { value: query.title, exact: false, exclude: false },
    per_page: 20,
    page: 1
  });
  collect(adv && adv.data);

  if (candidates.length === 0) {
    const gen = await fetchJsonWithRetry('https://api.enchor.us/search', {
      search: `${query.artist} ${query.title}`,
      per_page: 20,
      page: 1
    });
    collect(gen && gen.data);
  }

  // Sort likely multitrack charters first
  candidates.sort((a, b) => {
    const score = (x) => {
      let s = 0;
      const ch = String(x.charter || '').toLowerCase();
      if (/harmonix|neversoft|activision|vicarious|beenox/.test(ch)) s += 30;
      if (x.diff_drums >= 0) s += 5;
      if (x.diff_bass >= 0) s += 5;
      if (x.diff_vocals >= 0) s += 5;
      if (x.diff_keys >= 0) s += 4;
      if (x.albumArtMd5) s += 2;
      return s;
    };
    return score(b) - score(a);
  });

  // Probe up to top 6 versions and pick the one with highest separated stemScore
  let best = null;
  for (const item of candidates.slice(0, 6)) {
    const stems = await probeSngStems(item.md5);
    if (stems) {
      if (!best || stems.stemScore > best.stems.stemScore) {
        best = { item, stems, genreHint: query.genre, yearHint: query.year };
      }
    }
  }
  return best;
}

async function gatherMassFillCandidates(existingKeys) {
  const byArtist = new Map();
  const seenChartKeys = new Set();

  const pushCandidate = (item) => {
    if (!item || !item.md5 || isDisqualifiedChart(item)) return;
    if (item.diff_drums < 0 || item.diff_vocals < 0) return;

    const keys = buildSongKeys(item.artist, item.name);
    if (keys.length === 0 || keys.some((k) => existingKeys.has(k) || seenChartKeys.has(k))) return;

    const mainArtist = canonicalArtistList(item.artist, '')[0] || 'unknown';
    const recognized = isRecognizedArtist(item.artist);
    const ch = String(item.charter || '').toLowerCase();
    const isOfficialBand = /harmonix|neversoft|activision|vicarious|beenox/.test(ch);

    if (!recognized && !isOfficialBand) return;

    const priorityRank =
      (recognized ? 100 : 0) +
      (isOfficialBand ? 40 : 0) +
      (item.diff_keys >= 0 ? 12 : 0) +
      (item.diff_bass >= 0 ? 8 : 0) +
      (item.albumArtMd5 ? 4 : 0);

    for (const k of keys) seenChartKeys.add(k);
    if (!byArtist.has(mainArtist)) byArtist.set(mainArtist, []);
    byArtist.get(mainArtist).push({
      item,
      stems: null,
      recognized,
      priorityRank
    });
  };

  console.log('🔎 Consultando catálogo masivo de charts multitrack verificados (Harmonix / Neversoft + artistas populares)...');

  // 1. Fetch pages of verified full-band Harmonix & Neversoft charts (per_page=100)
  const pageTasks = [];
  for (let p = 1; p <= 18; p++) {
    pageTasks.push({ charter: 'Harmonix', page: p });
  }
  for (let p = 1; p <= 10; p++) {
    pageTasks.push({ charter: 'Neversoft', page: p });
  }

  for (let i = 0; i < pageTasks.length; i += 6) {
    const batch = pageTasks.slice(i, i + 6);
    const results = await Promise.all(
      batch.map((t) =>
        fetchJsonWithRetry('https://api.enchor.us/search/advanced', {
          charter: { value: t.charter, exact: false, exclude: false },
          per_page: 100,
          page: t.page
        })
      )
    );
    for (const j of results) {
      if (j && Array.isArray(j.data)) {
        j.data.forEach(pushCandidate);
      }
    }
  }

  // 2. Supplement with popular search hits across top recognized artists
  const extraArtists = [
    'Billy Joel', 'David Bowie', 'Blondie', 'Duran Duran', 'The Cure', 'Paramore',
    'Fall Out Boy', 'Panic at the Disco', 'My Chemical Romance', 'Weezer', 'No Doubt',
    'Katy Perry', 'Rihanna', 'Amy Winehouse', 'Muse', 'Imagine Dragons', 'Aerosmith',
    'KISS', 'Def Leppard', 'Van Halen', 'Pat Benatar', 'Billy Idol', 'Stevie Wonder',
    'Foreigner', 'Boston', 'Santana', 'Lenny Kravitz', 'OutKast', 'Pearl Jam',
    'System of a Down', 'Lynyrd Skynyrd', 'Creedence Clearwater Revival', 'The Who',
    'Rolling Stones', 'Shania Twain', 'Alanis Morissette', 'The Offspring', 'Sum 41',
    'U2', 'R.E.M.', 'Blur', 'Avril Lavigne', 'Carly Rae Jepsen', 'Sia'
  ];

  for (let i = 0; i < extraArtists.length; i += 6) {
    const batch = extraArtists.slice(i, i + 6);
    const results = await Promise.all(
      batch.map((a) =>
        fetchJsonWithRetry('https://api.enchor.us/search', {
          search: a,
          per_page: 30,
          page: 1
        })
      )
    );
    for (const j of results) {
      if (j && Array.isArray(j.data)) {
        j.data.forEach(pushCandidate);
      }
    }
  }

  // Sort each artist's pool and interleave in round-robin waves (2 recognized tracks per artist per wave)
  const recognizedBuckets = [];
  const otherBuckets = [];
  for (const [, list] of byArtist.entries()) {
    list.sort((a, b) => b.priorityRank - a.priorityRank);
    if (list[0] && list[0].recognized) recognizedBuckets.push(list);
    else otherBuckets.push(list);
  }

  // Sort buckets so highest-ranked / most iconic charts surface cleanly
  recognizedBuckets.sort((a, b) => b[0].priorityRank - a[0].priorityRank);

  const ordered = [];
  const drainRoundRobin = (buckets, perWave) => {
    let added = true;
    let offset = 0;
    while (added) {
      added = false;
      for (const b of buckets) {
        for (let k = 0; k < perWave; k++) {
          if (offset + k < b.length) {
            ordered.push(b[offset + k]);
            added = true;
          }
        }
      }
      offset += perWave;
    }
  };

  drainRoundRobin(recognizedBuckets, 2);
  drainRoundRobin(otherBuckets, 1);
  return ordered;
}

// ============================================================================
// Worker Download, Conversion & Temp Cleanup
// ============================================================================

async function downloadAndExtractCandidate(candidate) {
  const { item } = candidate;
  const displayArtist = sanitizeName(cleanDisplayTitle(item.artist || 'Unknown Artist'));
  const displayTitle = sanitizeName(cleanDisplayTitle(item.name || 'Unknown Song'));
  const folderArtist = cleanFolderSegment(displayArtist) || sanitizeName(displayArtist);
  const folderTitle = cleanFolderSegment(displayTitle) || sanitizeName(displayTitle);
  const folderName = `${folderArtist} - ${folderTitle}`;
  const outDir = path.join(STEMS_DIR, folderName);

  const reqFiles = ['drums.mp3', 'bass.mp3', 'other.mp3', 'vocals.mp3'];
  if (
    !FORCE &&
    reqFiles.every((fn) => {
      const p = path.join(outDir, fn);
      return fs.existsSync(p) && fs.statSync(p).size > 5000;
    })
  ) {
    return null;
  }

  const fullBuf = await fetchBinaryWithRetry(`https://files.enchor.us/${item.md5}.sng`);
  const parsed = parseSngHeader(fullBuf);
  if (!parsed) throw new Error('Cabecera SNGPKG inválida');

  const stems = candidate.stems || classifySngStems(parsed.files);
  if (!stems) {
    return null; // Not enough distinct stems
  }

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
    const keysPaths = writeGroup('keys', stems.keys);
    const vocalsPaths = writeGroup('vocals', stems.vocals);

    const { startSec, clipDuration } = await chooseHighlightStartSec(
      drumsPaths,
      item.preview_start_time,
      item.song_length
    );

    fs.mkdirSync(outDir, { recursive: true });

    const convertTasks = [
      convertStemGroupToMp3(drumsPaths, startSec, clipDuration, path.join(outDir, 'drums.mp3')),
      convertStemGroupToMp3(bassPaths, startSec, clipDuration, path.join(outDir, 'bass.mp3')),
      convertStemGroupToMp3(otherPaths, startSec, clipDuration, path.join(outDir, 'other.mp3')),
      convertStemGroupToMp3(vocalsPaths, startSec, clipDuration, path.join(outDir, 'vocals.mp3'))
    ];
    if (keysPaths.length > 0) {
      convertTasks.push(
        convertStemGroupToMp3(keysPaths, startSec, clipDuration, path.join(outDir, 'keys.mp3'))
      );
    }
    await Promise.all(convertTasks);

    let hasCover = false;
    if (stems.art) {
      const artBuf = unmaskSngSlice(fullBuf, stems.art.fileOffset, stems.art.size, parsed.xorMask);
      if (/\.png$/i.test(stems.art.name)) {
        const tmpArt = path.join(tmpDir, 'art.png');
        fs.writeFileSync(tmpArt, artBuf);
        const r = await runFfmpegAsync(['-i', tmpArt, path.join(outDir, 'cover.jpg')]);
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

    const parsedYear = Number(String(item.year || candidate.yearHint || '').slice(0, 4)) || candidate.yearHint || 2000;
    const meta = {
      title: displayTitle,
      artist: displayArtist,
      year: parsedYear,
      genre: cleanDisplayTitle(item.genre || candidate.genreHint || 'Pop / Rock') || 'Pop / Rock',
      folder: folderName,
      durationSec: clipDuration,
      highlightStartSec: startSec,
      hasSeparateKeys: keysPaths.length > 0,
      source: 'enchor',
      hasCover
    };
    fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2));
    return meta;
  } catch (err) {
    // Clean partial directory on failure
    try {
      if (fs.existsSync(outDir)) fs.rmSync(outDir, { recursive: true, force: true });
    } catch (_e) {}
    throw err;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ============================================================================
// Secondary MUSDB18 Fallback (if needed)
// ============================================================================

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

    const walk = (dir) => {
      let entries = [];
      for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, item.name);
        if (item.isDirectory()) entries = entries.concat(walk(full));
        else entries.push(full);
      }
      return entries;
    };

    const stemMp4s = walk(extractDir).filter((f) => /\.stem\.mp4$/i.test(f));
    for (const mp4 of stemMp4s) {
      if (added.length >= neededCount) break;
      const base = cleanFolderSegment(path.basename(mp4).replace(/\.stem\.mp4$/i, ''));
      const parts = base.split(' - ');
      const artist = sanitizeName(parts[0] || 'MUSDB18 Artist');
      const title = sanitizeName(parts.slice(1).join(' - ') || base);
      const folderName = `${artist} - ${title}`;
      const outDir = path.join(STEMS_DIR, folderName);
      fs.mkdirSync(outDir, { recursive: true });

      const mapStreams = [
        ['drums.mp3', '0:a:1'],
        ['bass.mp3', '0:a:2'],
        ['other.mp3', '0:a:3'],
        ['vocals.mp3', '0:a:4']
      ];
      for (const [outName, streamMap] of mapStreams) {
        const r = await runFfmpegAsync([
          '-i', mp4, '-map', streamMap, '-ar', '44100', '-ac', '2', '-b:a', MP3_BITRATE, '-c:a', 'libmp3lame',
          path.join(outDir, outName)
        ]);
        if (!r.ok) throw new Error(r.stderr);
      }
      const meta = {
        title,
        artist,
        year: 2017,
        genre: 'MUSDB18 Studio Stems',
        folder: folderName,
        durationSec: Math.round((await getDurationSecondsAsync(path.join(outDir, 'drums.mp3'))) || 7),
        highlightStartSec: 0,
        source: 'musdb18',
        hasCover: false
      };
      fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2));
      added.push(meta);
    }
    return added;
  } catch (err) {
    console.warn('⚠️  Error en respaldo MUSDB18:', err.message);
    return added;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ============================================================================
// Catalog Builder & .gitignore Guard
// ============================================================================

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
    fs.writeFileSync(
      CATALOG_PATH,
      JSON.stringify({ generatedAt: new Date().toISOString(), totalTracks: 0, tracks: [] }, null, 2)
    );
    return [];
  }

  const dirs = fs
    .readdirSync(STEMS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));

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
    const hasKeys =
      fs.existsSync(path.join(dirPath, 'keys.mp3')) &&
      fs.statSync(path.join(dirPath, 'keys.mp3')).size > 5000;
    const encodedFolder = encodeURIComponent(folder);

    const stems = {
      drums: `/stems/${encodedFolder}/drums.mp3`,
      bass: `/stems/${encodedFolder}/bass.mp3`,
      other: `/stems/${encodedFolder}/other.mp3`,
      vocals: `/stems/${encodedFolder}/vocals.mp3`
    };
    if (hasKeys) {
      stems.keys = `/stems/${encodedFolder}/keys.mp3`;
    }

    tracks.push({
      id: `mt_${String(tracks.length + 1).padStart(3, '0')}`,
      title,
      artist,
      year: meta.year || 2000,
      genre: meta.genre || 'Pop / Rock',
      folder,
      durationSec: meta.durationSec || Math.round(getDurationSecondsSync(path.join(dirPath, 'drums.mp3')) || 55),
      source: meta.source || 'enchor',
      coverUrl: hasCover ? `/stems/${encodedFolder}/cover.jpg` : null,
      stems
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
  const rules = ['public/stems/', 'public/stems/*.mp3', 'public/stems/**/*.mp3'];
  const current = fs.existsSync(GITIGNORE_PATH) ? fs.readFileSync(GITIGNORE_PATH, 'utf8') : '';
  const lines = current.split(/\r?\n/);

  if (totalBytes <= MAX_REPO_STEMS_BYTES) {
    const filtered = lines.filter((l) => !rules.includes(l.trim()));
    if (filtered.length !== lines.length) {
      while (filtered.length > 0 && filtered[filtered.length - 1] === '') filtered.pop();
      fs.writeFileSync(GITIGNORE_PATH, filtered.join('\n') + '\n');
      console.log('✓ Menor o igual a 50 MB -> reglas de stems limpiadas de .gitignore.');
    }
    return;
  }

  let changed = false;
  for (const rule of rules) {
    if (!lines.map((l) => l.trim()).includes(rule)) {
      lines.push(rule);
      changed = true;
    }
  }
  if (changed) {
    while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    fs.writeFileSync(GITIGNORE_PATH, lines.join('\n') + '\n');
    console.log('📝 public/stems/ supera 50 MB -> asegurado public/stems/ en .gitignore.');
  }
}

// ============================================================================
// Main Orchestrator (Batch Discovery + 3 Parallel Download Workers)
// ============================================================================

async function main() {
  fs.mkdirSync(STEMS_DIR, { recursive: true });
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const existing = buildCatalogFromDisk();
  const seenKeys = new Set();
  const seenFolders = new Set();

  for (const t of existing) {
    seenFolders.add(t.folder.toLowerCase());
    for (const k of buildSongKeys(t.artist, t.title)) {
      seenKeys.add(k);
    }
  }

  const targetTotal = EXPLICIT_LIMIT !== null ? EXPLICIT_LIMIT : existing.length + ADD_NEW_DEFAULT;
  const neededNew = Math.max(0, targetTotal - existing.length);

  console.log(`🎵 Pistas multitrack ya existentes: ${existing.length}`);
  console.log(`🎯 Meta de nuevas descargas: ${neededNew} (total final deseado: ${targetTotal}) · concurrencia=${CONCURRENCY}`);

  let addedCount = 0;

  if (neededNew > 0) {
    // Phase 1: Parallel search across user's priority list (batches of 6 queries)
    const pendingPriority = PRIORITY_QUERIES.filter((q) => {
      const qKeys = buildSongKeys(q.artist, q.title);
      return !qKeys.some((k) => seenKeys.has(k));
    });

    console.log(`🔥 Fase 1: Buscando ${pendingPriority.length} éxitos prioritarios sin duplicar...`);
    const priorityCandidates = [];
    for (let i = 0; i < pendingPriority.length; i += 6) {
      const batch = pendingPriority.slice(i, i + 6);
      const found = await Promise.all(
        batch.map((q) => searchPriorityCandidates(q).catch(() => null))
      );
      for (const c of found) {
        if (c) priorityCandidates.push(c);
      }
    }
    console.log(`✓ Fase 1 encontró ${priorityCandidates.length} canciones prioritarias con 3+ stems reales.`);

    // Phase 2: Massive popular multitrack pool fill if we need more to reach neededNew
    let fillCandidates = [];
    if (priorityCandidates.length < neededNew + 15) {
      fillCandidates = await gatherMassFillCandidates(seenKeys);
      console.log(`✓ Fase 2 recolectó ${fillCandidates.length} candidatos populares adicionales.`);
    }

    const queue = [...priorityCandidates, ...fillCandidates];
    let queueIdx = 0;

    const worker = async (workerId) => {
      while (addedCount < neededNew) {
        let cand = null;
        let reservedKeys = [];
        let folderKey = '';

        // Synchronous reservation before await
        while (queueIdx < queue.length) {
          const next = queue[queueIdx++];
          const keys = buildSongKeys(next.item.artist, next.item.name);
          const fName = `${cleanFolderSegment(cleanDisplayTitle(next.item.artist))} - ${cleanFolderSegment(cleanDisplayTitle(next.item.name))}`.toLowerCase();
          if (keys.length === 0 || keys.some((k) => seenKeys.has(k)) || seenFolders.has(fName)) {
            continue;
          }
          cand = next;
          reservedKeys = keys;
          folderKey = fName;
          for (const k of keys) seenKeys.add(k);
          seenFolders.add(fName);
          break;
        }

        if (!cand) break;

        try {
          // If candidate came from mass Phase 2 without SNG header probe yet, probe now
          if (!cand.stems) {
            cand.stems = await probeSngStems(cand.item.md5);
            if (!cand.stems) {
              // Release reservation only if we didn't download this chart; keep song keys free so another charter for same song can match
              for (const k of reservedKeys) seenKeys.delete(k);
              seenFolders.delete(folderKey);
              continue;
            }
          }

          if (addedCount >= neededNew) break;

          const meta = await downloadAndExtractCandidate(cand);
          if (!meta) {
            for (const k of reservedKeys) seenKeys.delete(k);
            seenFolders.delete(folderKey);
            continue;
          }

          if (addedCount >= neededNew) {
            try {
              fs.rmSync(path.join(STEMS_DIR, meta.folder), { recursive: true, force: true });
            } catch (_e) {}
            break;
          }

          addedCount += 1;
          const keysTag = meta.hasSeparateKeys ? ' +keys' : '';
          console.log(
            `✅ [W${workerId} · +${addedCount}/${neededNew}] ${meta.folder} (${meta.year} · ${meta.durationSec}s${keysTag})`
          );
        } catch (err) {
          for (const k of reservedKeys) seenKeys.delete(k);
          seenFolders.delete(folderKey);
          console.warn(`⚠️  [W${workerId}] Error en ${cand.item.artist} - ${cand.item.name}: ${err.message}`);
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, (_, idx) => worker(idx + 1)));
  }

  let finalTracks = buildCatalogFromDisk();
  if ((finalTracks.length < targetTotal && addedCount < neededNew) || INCLUDE_MUSDB) {
    await fetchMusdbFallback(Math.max(1, targetTotal - finalTracks.length));
    finalTracks = buildCatalogFromDisk();
  }

  const totalBytes = getDirSizeBytes(STEMS_DIR);
  updateGitignoreIfLarge(totalBytes);

  const withKeysCount = finalTracks.filter((t) => t.stems && t.stems.keys).length;
  console.log(`\n🎉 Catálogo actualizado en ${CATALOG_PATH}: ${finalTracks.length} canciones totales (${addedCount} nuevas · ${withKeysCount} con keys.mp3 separado)!`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('❌ Error fatal en fetch_stems.js:', err);
    process.exit(1);
  });
}
