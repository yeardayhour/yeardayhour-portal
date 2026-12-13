import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { createServer } from 'http';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import axios from 'axios';
import { Server as SocketIOServer } from 'socket.io';
import { registerStrikeSockets } from './apps/strike/server/server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const app = express();
const httpServer = createServer(app);
const PORT = 3000;

const PORTAL_ROOT = path.join(__dirname, 'apps/portal-hub');
const GUESTBOOK_FILE = path.join(PORTAL_ROOT, 'backend/guestbook.json');
const STRIKE_DIST = path.join(__dirname, 'apps/strike/dist');
const ONECARD_DIST = path.join(__dirname, 'apps/onecard/frontend/dist');
const ONECARD_GAME_MODULE = path.join(__dirname, 'apps/onecard/backend/dist/game.js');
const LOLSEARCH_FRONTEND = path.join(__dirname, 'apps/lolsearch/frontend');

app.use(cors());
app.use(express.json());

// ==========================================
// 1. Portal Hub Guestbook API (/api/guestbook)
// ==========================================
function getKSTDateString() {
  const kstNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Seoul' }));
  const yyyy = kstNow.getFullYear();
  const mm = String(kstNow.getMonth() + 1).padStart(2, '0');
  const dd = String(kstNow.getDate()).padStart(2, '0');
  const hh = String(kstNow.getHours()).padStart(2, '0');
  const min = String(kstNow.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function readGuestbookData() {
  try {
    if (!fs.existsSync(GUESTBOOK_FILE)) {
      fs.writeFileSync(GUESTBOOK_FILE, JSON.stringify([]));
      return [];
    }
    return JSON.parse(fs.readFileSync(GUESTBOOK_FILE, 'utf-8'));
  } catch (e) {
    console.error('Error reading guestbook file:', e);
    return [];
  }
}

function writeGuestbookData(data) {
  try {
    fs.writeFileSync(GUESTBOOK_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (e) {
    console.error('Error writing guestbook file:', e);
  }
}

app.get('/api/guestbook', (_req, res) => {
  const entries = readGuestbookData();
  const safeEntries = entries.map(({ password, ...rest }) => rest);
  res.json({ success: true, entries: safeEntries });
});

app.post('/api/guestbook', (req, res) => {
  const { nickname, password, message } = req.body;
  if (!nickname || !password || !message) {
    return res.status(400).json({ error: '모든 필드를 입력해 주세요.' });
  }

  const entries = readGuestbookData();
  const dateStr = getKSTDateString();
  const newEntry = {
    id: Date.now(),
    nickname: nickname.trim(),
    password: password.trim(),
    message: message.trim(),
    date: dateStr,
  };

  entries.unshift(newEntry);
  writeGuestbookData(entries);

  const safeEntries = entries.map(({ password: _pw, ...rest }) => rest);
  res.json({ success: true, entries: safeEntries });
});

app.delete('/api/guestbook/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { password } = req.body;
  if (!password) {
    return res.status(400).json({ error: '비밀번호를 입력해 주세요.' });
  }

  const entries = readGuestbookData();
  const targetIdx = entries.findIndex((e) => e.id === id);
  if (targetIdx === -1) {
    return res.status(404).json({ error: '해당 방명록 항목을 찾을 수 없습니다.' });
  }
  if (entries[targetIdx].password.trim() !== password.trim()) {
    return res.status(401).json({ error: '비밀번호가 일치하지 않습니다.' });
  }

  entries.splice(targetIdx, 1);
  writeGuestbookData(entries);

  const safeEntries = entries.map(({ password: _pw, ...rest }) => rest);
  res.json({ success: true, entries: safeEntries });
});

// ==========================================
// 1.5 Portal Hub Live Presence API (/api/presence)
// ==========================================
const PRESENCE_TTL_MS = 45_000;
const activeSessions = new Map();

function prunePresence(now = Date.now()) {
  for (const [sid, ts] of activeSessions.entries()) {
    if (now - ts > PRESENCE_TTL_MS) {
      activeSessions.delete(sid);
    }
  }
}

app.get('/api/presence', (_req, res) => {
  prunePresence();
  res.json({ activeCount: activeSessions.size });
});

app.post('/api/presence', (req, res) => {
  const { sessionId } = req.body || {};
  const now = Date.now();
  prunePresence(now);
  if (typeof sessionId === 'string' && sessionId.trim().length > 0 && sessionId.length <= 64 && activeSessions.size < 10000) {
    activeSessions.set(sessionId.trim(), now);
  }
  res.json({ activeCount: activeSessions.size });
});

app.post('/api/presence/leave', (req, res) => {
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

// ==========================================
// 2. LoLSearch API (/lolsearch/api/*)
// ==========================================
const ASIA_REGION = 'https://asia.api.riotgames.com';
const KR_REGION = 'https://kr.api.riotgames.com';
const getRiotHeaders = () => ({
  headers: { 'X-Riot-Token': process.env.RIOT_API_KEY },
});

app.get('/lolsearch/api/summoner/:gameName/:tagLine', async (req, res) => {
  try {
    const { gameName, tagLine } = req.params;
    if (!process.env.RIOT_API_KEY) {
      return res.status(500).json({ error: 'Riot API Key is not configured in backend' });
    }

    const accountRes = await axios.get(
      `${ASIA_REGION}/riot/account/v1/accounts/by-riot-id/${encodeURI(gameName)}/${encodeURI(tagLine)}`,
      getRiotHeaders()
    );
    const { puuid, gameName: resGameName, tagLine: resTagLine } = accountRes.data;

    const summonerRes = await axios.get(
      `${KR_REGION}/lol/summoner/v4/summoners/by-puuid/${puuid}`,
      getRiotHeaders()
    );
    const summonerData = summonerRes.data;

    let leagueData = [];
    try {
      const leagueRes = await axios.get(
        `${KR_REGION}/lol/league/v4/entries/by-puuid/${puuid}`,
        getRiotHeaders()
      );
      leagueData = leagueRes.data;
    } catch (_lErr) {
      if (summonerData.id) {
        const fallbackLeagueRes = await axios.get(
          `${KR_REGION}/lol/league/v4/entries/by-summoner/${summonerData.id}`,
          getRiotHeaders()
        );
        leagueData = fallbackLeagueRes.data;
      }
    }

    const matchIdsRes = await axios.get(
      `${ASIA_REGION}/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=5`,
      getRiotHeaders()
    );
    const matchDetails = (
      await Promise.all(
        matchIdsRes.data.map((matchId) =>
          axios
            .get(`${ASIA_REGION}/lol/match/v5/matches/${matchId}`, getRiotHeaders())
            .then((r) => r.data)
            .catch(() => null)
        )
      )
    ).filter((m) => m !== null);

    res.json({
      account: { gameName: resGameName, tagLine: resTagLine, puuid },
      summoner: summonerData,
      league: leagueData,
      matches: matchDetails,
    });
  } catch (error) {
    res.status(error.response?.status || 500).json({
      error: 'Failed to fetch summoner data',
      details: error.response?.data || error.message,
    });
  }
});

app.get('/lolsearch/api/summoner-search/:gameName', async (req, res) => {
  try {
    const { gameName } = req.params;
    if (!process.env.RIOT_API_KEY) {
      return res.status(500).json({ error: 'Riot API Key is not configured in backend' });
    }

    const candidateTags = ['KR1', 'KR', 'NA1', 'NA', 'EUW', 'JP1', 'LAN', 'LAS', 'OCE'];
    const results = (
      await Promise.all(
        candidateTags.map(async (tag) => {
          try {
            const accountRes = await axios.get(
              `${ASIA_REGION}/riot/account/v1/accounts/by-riot-id/${encodeURI(gameName)}/${encodeURI(tag)}`,
              getRiotHeaders()
            );
            const { puuid, gameName: resGameName, tagLine: resTagLine } = accountRes.data;
            const summonerRes = await axios
              .get(`${KR_REGION}/lol/summoner/v4/summoners/by-puuid/${puuid}`, getRiotHeaders())
              .catch(() => null);
            const summonerData = summonerRes
              ? summonerRes.data
              : { summonerLevel: 1, profileIconId: 0 };

            let soloQ = null;
            try {
              const leagueRes = await axios.get(
                `${KR_REGION}/lol/league/v4/entries/by-puuid/${puuid}`,
                getRiotHeaders()
              );
              if (Array.isArray(leagueRes.data)) {
                soloQ = leagueRes.data.find((q) => q.queueType === 'RANKED_SOLO_5x5');
              }
            } catch (_e) {}

            return {
              gameName: resGameName,
              tagLine: resTagLine,
              puuid,
              summonerLevel: summonerData.summonerLevel,
              profileIconId: summonerData.profileIconId,
              tier: soloQ ? soloQ.tier : 'UNRANKED',
              rank: soloQ ? soloQ.rank : '',
              leaguePoints: soloQ ? soloQ.leaguePoints : 0,
            };
          } catch (_err) {
            return null;
          }
        })
      )
    ).filter((item) => item !== null);

    res.json({ candidates: results });
  } catch (error) {
    res.status(500).json({ error: 'Failed to search summoner tags', candidates: [] });
  }
});

// ==========================================
// 3. Static Frontends & Sub-App Routes
// ==========================================
app.get('/strike', (req, res, next) => {
  if (req.originalUrl.split('?')[0] === '/strike') return res.redirect(301, '/strike/');
  return next();
});
app.use('/strike', express.static(STRIKE_DIST));
app.get('/strike/*', (_req, res) => {
  const indexFile = path.join(STRIKE_DIST, 'index.html');
  return fs.existsSync(indexFile) ? res.sendFile(indexFile) : res.status(503).send('Strike not built.');
});

app.get('/onecard', (req, res, next) => {
  if (req.originalUrl.split('?')[0] === '/onecard') return res.redirect(301, '/onecard/');
  return next();
});
app.use('/onecard', express.static(ONECARD_DIST));
app.get('/onecard/*', (_req, res) => {
  const indexFile = path.join(ONECARD_DIST, 'index.html');
  return fs.existsSync(indexFile) ? res.sendFile(indexFile) : res.status(503).send('OneCard not built.');
});

app.get('/lolsearch', (req, res, next) => {
  if (req.originalUrl.split('?')[0] === '/lolsearch') return res.redirect(301, '/lolsearch/');
  return next();
});
app.use('/lolsearch', express.static(LOLSEARCH_FRONTEND));
app.get('/lolsearch/*', (_req, res) => {
  res.sendFile(path.join(LOLSEARCH_FRONTEND, 'index.html'));
});

app.use('/backend', (_req, res) => res.status(404).end());
app.use(express.static(PORTAL_ROOT));
app.get('/', (_req, res) => {
  res.sendFile(path.join(PORTAL_ROOT, 'index.html'));
});

// ==========================================
// 4. Socket.IO Real-Time Gateways
// ==========================================
const strikeIo = new SocketIOServer(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  path: '/strike/socket.io',
  destroyUpgrade: false,
});
registerStrikeSockets(strikeIo);

const onecardIo = new SocketIOServer(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  path: '/onecard/socket.io/',
  destroyUpgrade: false,
});

try {
  if (fs.existsSync(ONECARD_GAME_MODULE)) {
    const { GameManager } = require(ONECARD_GAME_MODULE);
    const gameManager = new GameManager();

    onecardIo.on('connection', (socket) => {
      socket.on('joinRoom', ({ roomId, playerName }) => {
        try {
          const game = gameManager.joinGame(roomId, socket.id, playerName);
          socket.join(roomId);
          onecardIo.to(roomId).emit('gameState', game);
        } catch (e) {
          socket.emit('error', e.message);
        }
      });

      socket.on('startGame', (roomId) => {
        try {
          const game = gameManager.startGame(roomId);
          onecardIo.to(roomId).emit('gameState', game);
        } catch (e) {
          socket.emit('error', e.message);
        }
      });

      socket.on('playCard', ({ roomId, cardId, declaredSuit }) => {
        try {
          const game = gameManager.playCard(roomId, socket.id, cardId, declaredSuit);
          onecardIo.to(roomId).emit('gameState', game);
        } catch (e) {
          socket.emit('error', e.message);
        }
      });

      socket.on('drawCard', (roomId) => {
        try {
          const game = gameManager.drawCard(roomId, socket.id);
          onecardIo.to(roomId).emit('gameState', game);
        } catch (e) {
          socket.emit('error', e.message);
        }
      });

      socket.on('disconnecting', () => {
        socket.rooms.forEach((roomId) => {
          if (roomId !== socket.id) {
            gameManager.leaveGame(roomId, socket.id);
            const game = gameManager.getGame(roomId);
            if (game) onecardIo.to(roomId).emit('gameState', game);
          }
        });
      });
    });
  }
} catch (err) {
  console.warn('[OneCard] Failed to initialize GameManager:', err.message);
}

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[Portal Hub] Dev Gateway running on http://0.0.0.0:${PORT}`);
});
