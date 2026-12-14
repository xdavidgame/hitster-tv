'use strict';

/**
 * Ephemeral Filesystem Stems Hydrator for Render / Clean Deployments.
 *
 * Checks `public/stems/`: if fewer than 100 complete multitrack folders exist,
 * streams `stems_pack.tar.gz` directly from GitHub Releases into `tar -xz`
 * without buffering in RAM or writing temporary `.tar.gz` files to `/tmp`.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const STEMS_DIR = path.join(PUBLIC_DIR, 'stems');
const CATALOG_PATH = path.join(ROOT_DIR, 'data', 'multitracks_catalog.json');

const DEFAULT_RELEASE_URL =
  'https://github.com/xdavidgame/hitster-tv/archive/refs/tags/v1.0-stems.tar.gz';
const MIN_STEM_SONGS = 100;
const REQUIRED_STEMS = ['drums.mp3', 'bass.mp3', 'other.mp3', 'vocals.mp3'];

let inFlightPromise = null;

function countValidStemFolders() {
  try {
    if (!fs.existsSync(STEMS_DIR)) return 0;
    const entries = fs.readdirSync(STEMS_DIR, { withFileTypes: true });
    let count = 0;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const folderPath = path.join(STEMS_DIR, entry.name);
      const valid = REQUIRED_STEMS.every((file) => {
        const p = path.join(folderPath, file);
        try {
          return fs.existsSync(p) && fs.statSync(p).size > 5000;
        } catch (_e) {
          return false;
        }
      });
      if (valid) count += 1;
    }
    return count;
  } catch (_err) {
    return 0;
  }
}

async function streamAndExtractTarGz(url) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status || 'sin respuesta'} descargando ${url}`);
  }

  const totalBytes = Number(res.headers.get('content-length')) || 0;
  let downloadedBytes = 0;
  let nextMilestone = 25;

  const progressTransform = new Transform({
    transform(chunk, _enc, cb) {
      downloadedBytes += chunk.length;
      if (totalBytes > 0) {
        const pct = Math.floor((downloadedBytes / totalBytes) * 100);
        while (nextMilestone <= 100 && pct >= nextMilestone) {
          console.log(
            `⬇️  Descargando y extrayendo stems del Release: ${nextMilestone}% (${(downloadedBytes / (1024 * 1024)).toFixed(1)} MB)`
          );
          nextMilestone += 25;
        }
      }
      cb(null, chunk);
    }
  });

  const stripTopDir = /\/archive\/refs\/|\/tarball\//i.test(url);
  const tarArgs = stripTopDir
    ? ['-xz', '--strip-components=1', '-C', PUBLIC_DIR]
    : ['-xz', '-C', PUBLIC_DIR];

  const tarProc = spawn('tar', tarArgs, {
    stdio: ['pipe', 'ignore', 'pipe']
  });

  let tarStderr = '';
  tarProc.stderr.on('data', (d) => {
    tarStderr += d.toString();
  });

  const tarExitPromise = new Promise((resolve, reject) => {
    tarProc.on('error', reject);
    tarProc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`tar exited with code ${code}: ${tarStderr.trim().slice(-240)}`));
    });
  });

  await Promise.all([
    pipeline(Readable.fromWeb(res.body), progressTransform, tarProc.stdin),
    tarExitPromise
  ]);

  if (totalBytes === 0) {
    console.log(
      `⬇️  Descargando y extrayendo stems_pack.tar.gz: 100% (${(downloadedBytes / (1024 * 1024)).toFixed(1)} MB)`
    );
  }
}

async function ensureStems() {
  if (inFlightPromise) return inFlightPromise;

  inFlightPromise = (async () => {
    const existingCount = countValidStemFolders();
    if (existingCount >= MIN_STEM_SONGS) {
      console.log(`✓ Stems multitrack verificados (${existingCount} canciones disponibles).`);
      return { ok: true, count: existingCount, downloaded: false };
    }

    const releaseUrl = process.env.STEMS_PACK_URL || DEFAULT_RELEASE_URL;
    fs.mkdirSync(PUBLIC_DIR, { recursive: true });
    console.log(
      `📦 Detectadas ${existingCount} canciones en public/stems/ (< ${MIN_STEM_SONGS}). Descargando paquete completo desde GitHub Release...`
    );

    const maxAttempts = 3;
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await streamAndExtractTarGz(releaseUrl);
        try {
          if (fs.existsSync(CATALOG_PATH)) {
            const now = new Date();
            fs.utimesSync(CATALOG_PATH, now, now);
          }
        } catch (_e) {}

        const afterCount = countValidStemFolders();
        console.log(`✅ Stems listos desde GitHub Release: ${afterCount} canciones multitrack!`);
        return { ok: true, count: afterCount, downloaded: true };
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts) {
          console.warn(`⚠️  Reintentando descarga de stems (intento ${attempt}/${maxAttempts}): ${err.message}`);
          await new Promise((r) => setTimeout(r, 1200 * attempt));
        }
      }
    }

    const fallbackCount = countValidStemFolders();
    console.warn(
      `⚠️  No se pudo descargar stems_pack.tar.gz (${lastError ? lastError.message : 'error desconocido'}). Continuando con los stems locales disponibles (${fallbackCount}).`
    );
    return {
      ok: false,
      count: fallbackCount,
      downloaded: false,
      error: lastError ? lastError.message : 'download_failed'
    };
  })().finally(() => {
    inFlightPromise = null;
  });

  return inFlightPromise;
}

module.exports = {
  ensureStems,
  countValidStemFolders,
  MIN_STEM_SONGS
};

if (require.main === module) {
  ensureStems().catch((err) => {
    console.warn('⚠️  Error inesperado en ensure_stems:', err && err.message ? err.message : err);
  });
}
