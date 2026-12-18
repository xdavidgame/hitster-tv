'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const QR = require('./qr');
const hitster = require('./games/hitster');
const quiplash = require('./games/quiplash');
const bandle = require('./games/bandle');
const {
  fetchAndCacheStemFile,
  countValidStemFolders,
  isCdnEnabled
} = require('./scripts/ensure_stems');

const GAMES = {
  hitster,
  quiplash,
  bandle
};

const PORT = Number(process.env.PORT) || 3000;

const AVATAR_COLORS = [
  '#f59e0b', // Amber
  '#10b981', // Emerald
  '#ef4444', // Coral Red
  '#06b6d4', // Cyan
  '#f97316', // Orange
  '#84cc16', // Lime
  '#ec4899', // Rose
  '#3b82f6', // Blue
  '#14b8a6', // Teal
  '#eab308', // Gold
  '#fb7185', // Flamingo
  '#38bdf8'  // Sky
];

const rooms = new Map();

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

function createRoom(requestedCode) {
  const code =
    requestedCode && /^[A-Z0-9]{3,6}$/.test(requestedCode)
      ? requestedCode
      : generateRoomCode();

  if (rooms.has(code)) return rooms.get(code);

  const room = {
    code,
    createdAt: Date.now(),
    phase: 'LOBBY',
    gameMode: 'hitster',
    settings: {},
    players: [],
    hostPlayerId: null,
    clients: new Set()
  };

  hitster.initRoom(room);
  quiplash.initRoom(room);
  bandle.initRoom(room);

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

function serializeRoom(room, viewerPlayerId) {
  const hitsterData = hitster.serialize(room);
  const quiplashData = quiplash.serialize(room, viewerPlayerId || null);
  const bandleData = bandle.serialize(room, viewerPlayerId || null);

  return {
    code: room.code,
    phase: room.phase,
    gameMode: room.gameMode,
    settings: room.settings,
    hostPlayerId: room.hostPlayerId,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      connected: p.connected,
      // Hitster player state
      tokens: p.tokens,
      cardCount: Array.isArray(p.timeline) ? p.timeline.length : 0,
      timeline: (p.timeline || []).map((c) => ({
        id: c.id,
        year: c.year,
        title: c.title,
        artist: c.artist,
        movie: c.movie || null
      })),
      // Quiplash player state
      quiplashScore: p.quiplashScore || 0,
      quiplashStats: p.quiplashStats || { quiplashes: 0, duelWins: 0, finalPoints: 0 },
      // Bandle player state
      bandleScore: p.bandleScore || 0,
      bandleStats: p.bandleStats || { solved: 0, stage1Solves: 0, firstSolves: 0 }
    })),
    ...hitsterData,
    quiplash: quiplashData,
    bandle: bandleData
  };
}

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
  let tvFrame = null;
  for (const client of room.clients) {
    if (!client.destroyed && client.writable) {
      try {
        if (client._playerId) {
          const frame = encodeWsFrame(
            JSON.stringify({ type: 'STATE', state: serializeRoom(room, client._playerId) })
          );
          client.write(frame);
        } else {
          if (!tvFrame) {
            tvFrame = encodeWsFrame(
              JSON.stringify({ type: 'STATE', state: serializeRoom(room, null) })
            );
          }
          client.write(tvFrame);
        }
      } catch (_e) {
        room.clients.delete(client);
      }
    } else {
      room.clients.delete(client);
    }
  }
}

async function handleAction(room, action) {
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
      player = {
        id,
        name: rawName,
        color,
        connected: true
      };
      hitster.initPlayer(room, player);
      quiplash.initPlayer(room, player);
      bandle.initPlayer(room, player);
      room.players.push(player);
    }

    if (!room.hostPlayerId || !room.players.some((p) => p.id === room.hostPlayerId)) {
      room.hostPlayerId = player.id;
    }

    broadcastRoom(room);
    return { ok: true, playerId: player.id, state: serializeRoom(room, player.id) };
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

  if (type === 'UPDATE_SETTINGS' || type === 'SELECT_GAME_MODE') {
    if (room.phase !== 'LOBBY') return { ok: false, error: 'Solo configurable en sala' };

    if (
      action.gameMode === 'hitster' ||
      action.gameMode === 'quiplash' ||
      action.gameMode === 'bandle'
    ) {
      room.gameMode = action.gameMode;
    }

    const hitsterRes = hitster.updateSettings(room, action);
    if (!hitsterRes.ok) return hitsterRes;

    const bandleRes = bandle.updateSettings(room, action);
    if (!bandleRes.ok) return bandleRes;

    broadcastRoom(room);
    return { ok: true };
  }

  if (type === 'START_GAME') {
    const controller = GAMES[room.gameMode] || hitster;
    return await controller.startGame(room, broadcastRoom);
  }

  if (type === 'RESET_LOBBY') {
    hitster.resetToLobby(room);
    quiplash.resetToLobby(room);
    bandle.resetToLobby(room);
    room.phase = 'LOBBY';
    broadcastRoom(room);
    return { ok: true };
  }

  if (type.startsWith('QP_')) {
    return quiplash.handleAction(room, action, broadcastRoom);
  }

  if (type.startsWith('BD_')) {
    return await bandle.handleAction(room, action, broadcastRoom);
  }

  return hitster.handleAction(room, action, broadcastRoom);
}

// ============================================================================
// Minimal RFC 6455 WebSocket implementation (zero external dependencies)
// ============================================================================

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
          state: serializeRoom(room, socket._playerId)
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
            Promise.resolve(handleAction(room, msg))
              .then((res) => {
                if (res && res.playerId && !socket._playerId) {
                  socket._playerId = res.playerId;
                }
                if (!socket.destroyed && socket.writable) {
                  socket.write(
                    encodeWsFrame(
                      JSON.stringify({
                        type: 'ACK',
                        reqId: msg.reqId || null,
                        ...res
                      })
                    )
                  );
                }
              })
              .catch(() => {});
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

async function sendPublicStemFile(req, res, pathname) {
  const stemsRoot = path.resolve(__dirname, 'public', 'stems');
  let relPath = '';
  try {
    relPath = decodeURIComponent(pathname.slice('/stems/'.length));
  } catch (_e) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Ruta inválida');
    return;
  }
  const resolved = path.resolve(stemsRoot, relPath);
  if (!resolved.startsWith(stemsRoot + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acceso denegado');
    return;
  }

  const ext = path.extname(resolved).toLowerCase();
  const mime =
    ext === '.mp3'
      ? 'audio/mpeg'
      : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.png'
          ? 'image/png'
          : ext === '.json'
            ? 'application/json; charset=utf-8'
            : 'application/octet-stream';

  let fileToServe = resolved;
  let stat = null;
  try {
    stat = fs.statSync(resolved);
    if (!stat.isFile()) stat = null;
  } catch (_e) {
    stat = null;
  }

  if (!stat) {
    const segments = relPath.split('/').filter(Boolean);
    if (segments.length === 2 && ['.jpg', '.jpeg', '.png', '.mp3'].includes(ext)) {
      const fetched = await fetchAndCacheStemFile(segments[0], segments[1]);
      if (fetched && fetched.ok) {
        if (fetched.filePath) {
          fileToServe = fetched.filePath;
          try {
            stat = fs.statSync(fileToServe);
          } catch (_e) {
            stat = null;
          }
        } else if (fetched.buffer) {
          res.writeHead(200, {
            'Content-Type': mime,
            'Content-Length': fetched.buffer.length,
            'Cache-Control': 'public, max-age=3600'
          });
          res.end(fetched.buffer);
          return;
        }
      }
    }
  }

  if (!stat) {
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
          'Content-Type': mime,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Cache-Control': 'public, max-age=3600'
        });
        fs.createReadStream(fileToServe, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': total,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600'
  });
  fs.createReadStream(fileToServe).pipe(res);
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

  if (pathname === '/games/sfx.js') {
    sendFile(res, 'games/sfx.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/games/quiplash-tv.js') {
    sendFile(res, 'games/quiplash-tv.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/games/quiplash-play.js') {
    sendFile(res, 'games/quiplash-play.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/games/bandle-audio.js') {
    sendFile(res, 'games/bandle-audio.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/games/bandle-tv.js') {
    sendFile(res, 'games/bandle-tv.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname === '/games/bandle-play.js') {
    sendFile(res, 'games/bandle-play.js', 'application/javascript; charset=utf-8');
    return;
  }

  if (pathname.startsWith('/stems/')) {
    await sendPublicStemFile(req, res, pathname);
    return;
  }

  if (pathname === '/api/info') {
    const room = getOrCreateDefaultRoom(parsedUrl.searchParams.get('room'));
    const origin = resolveBaseOrigin(req);
    const joinUrl = `${origin}/play?room=${encodeURIComponent(room.code)}`;
    const hitsterMeta = hitster.getInfoMetadata();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        roomCode: room.code,
        origin,
        joinUrl,
        lanIp: getLanIPv4(),
        port: PORT,
        totalSongs: hitsterMeta.totalSongs,
        expansions: hitsterMeta.expansions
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
    await hitster.handlePreviewRequest(req, res, parsedUrl, rooms);
    return;
  }

  if (pathname === '/api/bandle/status') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, ...bandle.getHealthStatus() }));
    return;
  }

  if (pathname === '/api/bandle/catalog') {
    bandle.handleCatalogRequest(req, res, parsedUrl, rooms);
    return;
  }

  if (pathname === '/api/bandle/stem') {
    await bandle.handleStemRequest(req, res, parsedUrl, rooms);
    return;
  }

  if (pathname === '/api/bandle/audio') {
    bandle.handleAudioProxyRequest(req, res, parsedUrl, rooms);
    return;
  }

  if (pathname === '/api/state') {
    const room = getOrCreateDefaultRoom(parsedUrl.searchParams.get('room'));
    const viewerPlayerId = parsedUrl.searchParams.get('playerId') || null;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, state: serializeRoom(room, viewerPlayerId) }));
    return;
  }

  if (pathname === '/api/action' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const room = getOrCreateDefaultRoom(body.room || parsedUrl.searchParams.get('room'));
      const result = await handleAction(room, body);
      const viewerPlayerId = result.playerId || body.playerId || null;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ...result, state: serializeRoom(room, viewerPlayerId) }));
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
  const meta = hitster.getInfoMetadata();
  const bdCounts = bandle.getCatalogCounts();
  const localCount = countValidStemFolders();
  const modeLabel =
    localCount < bdCounts.stemsCount && isCdnEnabled()
      ? `${bdCounts.stemsCount} stems (${localCount} locales + CDN bajo demanda)`
      : `${bdCounts.stemsCount} stems`;
  console.log(`\n🎉 Party TV Pack listo! (Hitster ${meta.totalSongs} éxitos + Completa la Frase + Desbloquea la Pista ${modeLabel})`);
  console.log(`   📺 Pantalla TV:    http://localhost:${PORT}/tv`);
  console.log(`   📱 Móviles (LAN):  http://${lanIp}:${PORT}/play\n`);
});
