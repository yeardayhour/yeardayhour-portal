import express from 'express';
import fs from 'fs';
import net from 'net';
import crypto from 'crypto';

const ALLOWED_REACTIONS = ['👍', '❤️', '🎮'];
const PRESENCE_TTL_MS = 45_000;
const STATUS_CACHE_MS = 15_000;
const MC_CACHE_MS = 8_000;

function getKSTDateString() {
  const kstNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Seoul' }));
  const yyyy = kstNow.getFullYear();
  const mm = String(kstNow.getMonth() + 1).padStart(2, '0');
  const dd = String(kstNow.getDate()).padStart(2, '0');
  const hh = String(kstNow.getHours()).padStart(2, '0');
  const min = String(kstNow.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || typeof password !== 'string') return false;
  if (stored.startsWith('scrypt:')) {
    const parts = stored.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  }
  // Legacy plaintext compatibility for existing guestbook.json records
  const a = Buffer.from(stored.trim(), 'utf-8');
  const b = Buffer.from(password.trim(), 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// Minecraft VarInt helpers & SLP Ping
function writeVarInt(value) {
  const bytes = [];
  let v = value >>> 0;
  while (true) {
    if ((v & ~0x7f) === 0) {
      bytes.push(v);
      break;
    }
    bytes.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  return Buffer.from(bytes);
}

function readVarInt(buffer, offset = 0) {
  let numRead = 0;
  let result = 0;
  while (offset + numRead < buffer.length) {
    const read = buffer[offset + numRead];
    result |= (read & 0x7f) << (7 * numRead);
    numRead += 1;
    if (numRead > 5) return null;
    if ((read & 0x80) === 0) {
      return { value: result, length: numRead };
    }
  }
  return null;
}

function extractMotd(desc) {
  if (!desc) return '';
  if (typeof desc === 'string') return desc.replace(/§[0-9a-fk-or]/gi, '').trim();
  let text = typeof desc.text === 'string' ? desc.text : '';
  if (Array.isArray(desc.extra)) {
    text += desc.extra.map((part) => extractMotd(part)).join('');
  }
  return text.replace(/§[0-9a-fk-or]/gi, '').trim();
}

function pingSingleMinecraftTarget(connectHost, handshakeHost, port, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    let settled = false;
    const finishOk = (result) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch (_e) {}
      resolve(result);
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch (_e) {}
      reject(new Error('offline'));
    };

    const socket = net.createConnection({ host: connectHost, port });
    socket.setTimeout(timeoutMs);

    let chunks = Buffer.alloc(0);

    socket.on('connect', () => {
      const hostBuf = Buffer.from(handshakeHost, 'utf8');
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(port, 0);

      const handshakeData = Buffer.concat([
        writeVarInt(0x00),
        writeVarInt(765),
        writeVarInt(hostBuf.length),
        hostBuf,
        portBuf,
        writeVarInt(1),
      ]);
      const handshakePacket = Buffer.concat([writeVarInt(handshakeData.length), handshakeData]);
      const statusRequest = Buffer.from([0x01, 0x00]);
      socket.write(Buffer.concat([handshakePacket, statusRequest]));
    });

    socket.on('data', (chunk) => {
      chunks = Buffer.concat([chunks, chunk]);
      const totalLen = readVarInt(chunks, 0);
      if (!totalLen) return;
      const packetStart = totalLen.length;
      if (chunks.length < packetStart + totalLen.value) return;

      const packetId = readVarInt(chunks, packetStart);
      if (!packetId || packetId.value !== 0x00) {
        return fail();
      }
      const strLen = readVarInt(chunks, packetStart + packetId.length);
      if (!strLen) {
        return fail();
      }
      const jsonStart = packetStart + packetId.length + strLen.length;
      if (chunks.length < jsonStart + strLen.value) return;

      try {
        const jsonStr = chunks.subarray(jsonStart, jsonStart + strLen.value).toString('utf8');
        const info = JSON.parse(jsonStr);
        const samplePlayers = Array.isArray(info.players?.sample)
          ? info.players.sample.map((p) => p?.name).filter(Boolean).slice(0, 8)
          : [];
        finishOk({
          online: true,
          host: handshakeHost,
          port,
          playersOnline: Number(info.players?.online ?? 0),
          playersMax: Number(info.players?.max ?? 0),
          version: info.version?.name || '',
          samplePlayers,
          motd: extractMotd(info.description),
          latencyMs: Date.now() - started,
        });
      } catch (_err) {
        fail();
      }
    });

    socket.on('timeout', fail);
    socket.on('error', fail);
    socket.on('close', fail);
  });
}

async function pingMinecraftServer(connectHosts, handshakeHost, port, timeoutMs = 2500) {
  const uniqueHosts = Array.from(new Set(connectHosts.filter(Boolean)));
  try {
    return await Promise.any(
      uniqueHosts.map((h) => pingSingleMinecraftTarget(h, handshakeHost, port, timeoutMs))
    );
  } catch (_allFailed) {
    return { online: false, host: handshakeHost, port };
  }
}

async function probeHttpService(url, timeoutMs = 2500) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'GET', signal: controller.signal, redirect: 'manual' });
    const ok = res.status >= 200 && res.status < 500;
    return {
      status: ok ? 'online' : 'offline',
      latencyMs: Date.now() - started,
    };
  } catch (_err) {
    return { status: 'offline', latencyMs: null };
  } finally {
    clearTimeout(timer);
  }
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter({ max, windowMs }) {
  const hits = new Map();
  let lastPrune = Date.now();
  return function checkLimit(key) {
    const now = Date.now();
    if (now - lastPrune > windowMs) {
      for (const [k, timestamps] of hits.entries()) {
        const fresh = timestamps.filter((ts) => now - ts < windowMs);
        if (fresh.length === 0) hits.delete(k);
        else hits.set(k, fresh);
      }
      lastPrune = now;
    }
    const existing = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (existing.length >= max) {
      hits.set(key, existing);
      return false;
    }
    existing.push(now);
    hits.set(key, existing);
    return true;
  };
}

export function createPortalApiRouter({ dataFile, isDocker = true, localPort = 3000 }) {
  const router = express.Router();
  router.use(express.json({ limit: '64kb' }));

  const checkCreateLimit = createRateLimiter({ max: 5, windowMs: 60_000 });
  const checkDeleteLimit = createRateLimiter({ max: 10, windowMs: 5 * 60_000 });

  function readGuestbookData() {
    try {
      if (!fs.existsSync(dataFile)) {
        writeGuestbookData([]);
        return [];
      }
      const raw = fs.readFileSync(dataFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.error('[Portal API] Error reading guestbook file:', e);
      return [];
    }
  }

  function writeGuestbookData(data) {
    const tmpFile = `${dataFile}.tmp.${process.pid}.${Date.now()}`;
    try {
      fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmpFile, dataFile);
    } catch (e) {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch (_cleanupErr) {}
      console.error('[Portal API] Error writing guestbook file:', e);
    }
  }

  function sanitizeEntries(entries) {
    return entries.map(({ password: _pw, ...rest }) => ({
      ...rest,
      reactions: rest.reactions || {},
    }));
  }

  // 0. Health Check (/api/health)
  router.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      uptimeSec: Math.floor(process.uptime()),
      timestamp: Date.now(),
    });
  });

  // 1. Guestbook API (/api/guestbook)
  router.get('/api/guestbook', (_req, res) => {
    const entries = readGuestbookData();
    res.json({ success: true, entries: sanitizeEntries(entries) });
  });

  router.post('/api/guestbook', (req, res) => {
    const clientIp = getClientIp(req);
    if (!checkCreateLimit(clientIp)) {
      return res.status(429).json({ error: '잠시 후 다시 작성해 주세요. (요청이 너무 빠릅니다)' });
    }

    const { nickname, password, message } = req.body || {};
    if (
      typeof nickname !== 'string' ||
      typeof password !== 'string' ||
      typeof message !== 'string' ||
      !nickname.trim() ||
      !password.trim() ||
      !message.trim()
    ) {
      return res.status(400).json({ error: '모든 필드를 입력해 주세요.' });
    }

    const entries = readGuestbookData();
    const dateStr = getKSTDateString();

    const newEntry = {
      id: Date.now(),
      nickname: nickname.trim().slice(0, 20),
      password: hashPassword(password.trim().slice(0, 32)),
      message: message.trim().slice(0, 200),
      date: dateStr,
      reactions: {},
    };

    entries.unshift(newEntry);
    writeGuestbookData(entries);

    return res.json({ success: true, entries: sanitizeEntries(entries) });
  });

  router.post('/api/guestbook/:id/react', (req, res) => {
    const id = parseInt(req.params.id, 10);
    const emoji = req.body?.emoji;
    const action = req.body?.action === 'remove' ? 'remove' : 'add';
    if (!ALLOWED_REACTIONS.includes(emoji)) {
      return res.status(400).json({ error: '지원하지 않는 반응입니다.' });
    }

    const entries = readGuestbookData();
    const target = entries.find((e) => e.id === id);
    if (!target) {
      return res.status(404).json({ error: '해당 방명록 항목을 찾을 수 없습니다.' });
    }

    if (!target.reactions || typeof target.reactions !== 'object') {
      target.reactions = {};
    }
    const curr = Number(target.reactions[emoji] || 0);
    target.reactions[emoji] = action === 'remove'
      ? Math.max(0, curr - 1)
      : Math.min(curr + 1, 9999);
    writeGuestbookData(entries);

    return res.json({ success: true, entries: sanitizeEntries(entries) });
  });

  router.delete('/api/guestbook/:id', (req, res) => {
    const clientIp = getClientIp(req);
    if (!checkDeleteLimit(clientIp)) {
      return res.status(429).json({ error: '삭제 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.' });
    }

    const id = parseInt(req.params.id, 10);
    const { password } = req.body || {};

    if (typeof password !== 'string' || !password.trim()) {
      return res.status(400).json({ error: '비밀번호를 입력해 주세요.' });
    }

    const entries = readGuestbookData();
    const targetIdx = entries.findIndex((e) => e.id === id);
    if (targetIdx === -1) {
      return res.status(404).json({ error: '해당 방명록 항목을 찾을 수 없습니다.' });
    }

    if (!verifyPassword(password.trim(), entries[targetIdx].password)) {
      return res.status(401).json({ error: '비밀번호가 일치하지 않습니다.' });
    }

    entries.splice(targetIdx, 1);
    writeGuestbookData(entries);

    return res.json({ success: true, entries: sanitizeEntries(entries) });
  });

  // 2. Live Presence API (/api/presence)
  const activeSessions = new Map();
  function prunePresence(now = Date.now()) {
    for (const [sid, ts] of activeSessions.entries()) {
      if (now - ts > PRESENCE_TTL_MS) {
        activeSessions.delete(sid);
      }
    }
  }

  router.get('/api/presence', (_req, res) => {
    prunePresence();
    res.json({ activeCount: activeSessions.size });
  });

  router.post('/api/presence', (req, res) => {
    const { sessionId } = req.body || {};
    const now = Date.now();
    prunePresence(now);
    if (typeof sessionId === 'string' && sessionId.trim().length > 0 && sessionId.length <= 64 && activeSessions.size < 10000) {
      activeSessions.set(sessionId.trim(), now);
    }
    res.json({ activeCount: activeSessions.size });
  });

  router.post('/api/presence/leave', (req, res) => {
    let sessionId = req.body?.sessionId;
    if (!sessionId && typeof req.body === 'string') {
      try {
        sessionId = JSON.parse(req.body).sessionId;
      } catch (_e) {}
    }
    if (typeof sessionId === 'string') {
      activeSessions.delete(sessionId.trim());
    }
    prunePresence();
    res.json({ activeCount: activeSessions.size });
  });

  // 3. Service Live Health Probe (/api/services/status)
  let statusCache = null;
  let statusCacheAt = 0;

  function getProbeTargets() {
    if (isDocker) {
      return {
        champdle: 'http://champdle-web:80/champdle/',
        pokemantle: 'http://pokemantle-web:80/pokemantle/',
        strike: 'http://strike:80/strike/',
        onecard: 'http://onecard:80/onecard/',
        youtubesynk: 'http://youtubesynk:80/youtubesynk/',
        lolsearch: 'http://lolsearch:80/',
        kakaolol: 'http://kakaolol:80/',
        'fastapi-lab': 'http://fastapi-lab:80/',
        drop: 'http://drop:80/api/health',
        mnist154: 'http://mnist154:80/api/health',
        pickroom: 'http://pickroom:80/api/health',
        soundmesh: 'http://soundmesh:80/api/health',
        sandforge: 'http://sandforge:80/api/health',
        reflexlab: 'http://reflexlab:80/api/health',
      };
    }
    const base = `http://127.0.0.1:${localPort}`;
    return {
      strike: `${base}/strike/`,
      onecard: `${base}/onecard/`,
      lolsearch: `${base}/lolsearch/`,
      drop: `${base}/drop/api/health`,
    };
  }

  router.get('/api/services/status', async (req, res) => {
    const now = Date.now();
    const wantFresh = req.query?.fresh === '1';
    const canBypassCache = wantFresh && now - statusCacheAt >= 3000;
    if (statusCache && !canBypassCache && now - statusCacheAt < STATUS_CACHE_MS) {
      return res.json(statusCache);
    }

    const targets = getProbeTargets();
    const entries = await Promise.all(
      Object.entries(targets).map(async ([id, url]) => [id, await probeHttpService(url)])
    );

    const services = Object.fromEntries(entries);
    if (!isDocker) {
      // External Python/Nuxt containers only run in Docker Compose on OCI
      for (const id of ['champdle', 'pokemantle', 'youtubesynk', 'kakaolol', 'fastapi-lab']) {
        if (!services[id]) {
          services[id] = { status: 'standby', latencyMs: null };
        }
      }
    }

    statusCache = { updatedAt: now, services };
    statusCacheAt = now;
    return res.json(statusCache);
  });

  // 4. Minecraft Server Live Status (/api/minecraft)
  let mcCache = null;
  let mcCacheAt = 0;
  const mcPublicHost = process.env.MC_PUBLIC_HOST || 'yeardayhour.duckdns.org';
  const mcPort = Number(process.env.MC_PORT || 25565);
  const mcTargets = process.env.MC_HOST
    ? [process.env.MC_HOST, mcPublicHost]
    : isDocker
      ? ['host.docker.internal', 'mc_server', '172.17.0.1', mcPublicHost]
      : [mcPublicHost];

  router.get('/api/minecraft', async (req, res) => {
    const now = Date.now();
    const wantFresh = req.query?.fresh === '1';
    const canBypassCache = wantFresh && now - mcCacheAt >= 3000;
    if (mcCache && !canBypassCache && now - mcCacheAt < MC_CACHE_MS) {
      return res.json(mcCache);
    }
    const result = await pingMinecraftServer(mcTargets, mcPublicHost, mcPort, 2500);
    mcCache = { ...result, updatedAt: now };
    mcCacheAt = now;
    return res.json(mcCache);
  });

  return router;
}
