'use strict';

/**
 * Stems Hydrator & On-Demand CDN Cache for Render / Clean Deployments.
 *
 * - Default runtime behavior (Render / Zero-wait boot):
 *   Servers boot immediately exposing all 128 multitracks from `data/multitracks_catalog.json`,
 *   fetching and atomically caching individual `.mp3` stems and `.jpg` covers (~600 KB each)
 *   on-demand from the `v1.0-stems` GitHub tag CDN (`raw.githubusercontent.com`), while prewarming
 *   the current and upcoming round in the background.
 *
 * - Optional CLI bulk download (`npm run download-stems`):
 *   Streams `v1.0-stems.tar.gz` via native `https.get` + `tar -xz` with real backpressure.
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { spawn } = require('child_process');
const { Transform } = require('stream');
const { pipeline } = require('stream/promises');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const STEMS_DIR = path.join(PUBLIC_DIR, 'stems');
const CATALOG_PATH = path.join(ROOT_DIR, 'data', 'multitracks_catalog.json');

const STEMS_CDN_BASE =
  process.env.STEMS_CDN_BASE === 'off'
    ? ''
    : (
        process.env.STEMS_CDN_BASE ||
        'https://raw.githubusercontent.com/xdavidgame/hitster-tv/v1.0-stems/stems'
      ).replace(/\/+$/, '');

const DEFAULT_RELEASE_URL =
  'https://github.com/xdavidgame/hitster-tv/archive/refs/tags/v1.0-stems.tar.gz';
const MIN_STEM_SONGS = 100;
const REQUIRED_STEMS = ['drums.mp3', 'bass.mp3', 'other.mp3', 'vocals.mp3'];
const ALLOWED_EXT_RE = /\.(mp3|jpg|jpeg|png)$/i;

let inFlightBulkPromise = null;
const inFlightFiles = new Map();

function isCdnEnabled() {
  return Boolean(STEMS_CDN_BASE);
}

function getRemoteStemUrl(folder, filename) {
  return `${STEMS_CDN_BASE}/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`;
}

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

function httpGetStream(url, redirectsLeft = 5, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('http://') ? http : https;
    const req = client.get(
      url,
      {
        headers: { 'User-Agent': 'hitster-tv-render/1.0' }
      },
      (res) => {
        if (
          [301, 302, 303, 307, 308].includes(res.statusCode) &&
          res.headers.location &&
          redirectsLeft > 0
        ) {
          const nextUrl = new URL(res.headers.location, url).toString();
          res.resume();
          httpGetStream(nextUrl, redirectsLeft - 1, timeoutMs).then(resolve, reject);
          return;
        }
        resolve(res);
      }
    );

    req.setTimeout(timeoutMs, () => {
      req.destroy(new Error(`Timeout (${timeoutMs} ms) descargando ${url}`));
    });
    req.on('error', reject);
  });
}

async function downloadBufferWithRetries(url, minBytes, maxAttempts = 3) {
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await httpGetStream(url, 4, 15000);
      if (res.statusCode !== 200) {
        res.resume();
        const err = new Error(`HTTP ${res.statusCode} desde CDN`);
        err.statusCode = res.statusCode;
        // 404 from CDN is permanent unless transient 429/5xx
        if (res.statusCode === 404 || (res.statusCode >= 400 && res.statusCode < 500 && res.statusCode !== 429)) {
          throw err;
        }
        throw err;
      }

      const buf = await new Promise((resolve, reject) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      });

      if (buf.length < minBytes) {
        throw new Error(`Archivo incompleto (${buf.length} bytes < ${minBytes})`);
      }
      return buf;
    } catch (err) {
      lastErr = err;
      if (err && err.statusCode && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 429) {
        throw err;
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 350 * attempt));
      }
    }
  }
  throw lastErr || new Error('Error descargando archivo desde CDN');
}

function isSafeSegment(seg) {
  return (
    typeof seg === 'string' &&
    seg.length > 0 &&
    seg !== '.' &&
    seg !== '..' &&
    !seg.includes('/') &&
    !seg.includes('\\') &&
    !seg.includes('\0')
  );
}

async function fetchAndCacheStemFile(folder, filename) {
  if (!isSafeSegment(folder) || !isSafeSegment(filename) || !ALLOWED_EXT_RE.test(filename)) {
    return { ok: false, status: 400, error: 'Ruta de stem inválida' };
  }

  const targetPath = path.resolve(STEMS_DIR, folder, filename);
  if (!targetPath.startsWith(STEMS_DIR + path.sep)) {
    return { ok: false, status: 403, error: 'Acceso denegado' };
  }

  const minBytes = filename.toLowerCase().endsWith('.mp3') ? 5000 : 100;

  try {
    if (fs.existsSync(targetPath)) {
      const stat = fs.statSync(targetPath);
      if (stat.isFile() && stat.size >= minBytes) {
        return { ok: true, filePath: targetPath, buffer: null, cached: true };
      }
    }
  } catch (_e) {}

  if (!isCdnEnabled()) {
    return { ok: false, status: 404, error: 'Archivo local no encontrado' };
  }

  const key = `${folder}/${filename}`;
  if (inFlightFiles.has(key)) {
    return inFlightFiles.get(key);
  }

  const task = (async () => {
    try {
      const url = getRemoteStemUrl(folder, filename);
      const buffer = await downloadBufferWithRetries(url, minBytes, 3);

      try {
        const dirPath = path.dirname(targetPath);
        fs.mkdirSync(dirPath, { recursive: true });
        const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
        fs.writeFileSync(tmpPath, buffer);
        fs.renameSync(tmpPath, targetPath);
        return { ok: true, filePath: targetPath, buffer: null, cached: false };
      } catch (_diskErr) {
        // Read-only / full disk fallback: serve directly from memory buffer
        return { ok: true, filePath: null, buffer, cached: false };
      }
    } catch (err) {
      const status = err && err.statusCode === 404 ? 404 : 502;
      return {
        ok: false,
        status,
        error: err && err.message ? err.message : 'Error descargando stem'
      };
    } finally {
      inFlightFiles.delete(key);
    }
  })();

  inFlightFiles.set(key, task);
  return task;
}

function prewarmTrackStems(track) {
  if (!track || !track.folder || !isCdnEnabled()) {
    return Promise.resolve([]);
  }
  const files = ['drums.mp3', 'bass.mp3', 'other.mp3', 'vocals.mp3'];
  if (track.stems) {
    for (const opt of ['keys', 'rhythm', 'guitar']) {
      if (track.stems[opt]) files.push(`${opt}.mp3`);
    }
  }
  if (track.coverUrl) {
    files.push('cover.jpg');
  }
  return Promise.allSettled(files.map((fn) => fetchAndCacheStemFile(track.folder, fn)));
}

async function streamAndExtractTarGz(url) {
  const res = await httpGetStream(url, 5, 30000);
  if (res.statusCode !== 200) {
    res.resume();
    throw new Error(`HTTP ${res.statusCode} descargando ${url}`);
  }

  const totalBytes = Number(res.headers['content-length']) || 0;
  let downloadedBytes = 0;
  let nextMilestone = 25;
  let nextMbMilestone = 25 * 1024 * 1024;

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
      } else if (downloadedBytes >= nextMbMilestone) {
        console.log(
          `⬇️  Descargando y extrayendo stems del Release: ${(downloadedBytes / (1024 * 1024)).toFixed(1)} MB...`
        );
        nextMbMilestone += 25 * 1024 * 1024;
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
    pipeline(res, progressTransform, tarProc.stdin),
    tarExitPromise
  ]);

  if (totalBytes === 0) {
    console.log(
      `⬇️  Descargando y extrayendo stems del Release: 100% (${(downloadedBytes / (1024 * 1024)).toFixed(1)} MB)`
    );
  }
}

async function ensureStems() {
  if (inFlightBulkPromise) return inFlightBulkPromise;

  inFlightBulkPromise = (async () => {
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
      `⚠️  No se pudo descargar el tarball (${lastError ? lastError.message : 'error desconocido'}). Continuando con CDN bajo demanda.`
    );
    return {
      ok: false,
      count: fallbackCount,
      downloaded: false,
      error: lastError ? lastError.message : 'download_failed'
    };
  })().finally(() => {
    inFlightBulkPromise = null;
  });

  return inFlightBulkPromise;
}

module.exports = {
  STEMS_CDN_BASE,
  isCdnEnabled,
  getRemoteStemUrl,
  fetchAndCacheStemFile,
  prewarmTrackStems,
  ensureStems,
  countValidStemFolders,
  MIN_STEM_SONGS
};

if (require.main === module) {
  ensureStems().catch((err) => {
    console.warn('⚠️  Error inesperado en ensure_stems:', err && err.message ? err.message : err);
  });
}
