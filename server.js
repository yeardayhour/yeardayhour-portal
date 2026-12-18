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
import { createPortalApiRouter } from './apps/portal-hub/backend/portalRoutes.js';
import { createDropRouter } from './apps/drop/router.js';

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
// 1. Portal Hub API (/api/guestbook, /api/presence, /api/services/status, /api/minecraft)
// ==========================================
app.use(createPortalApiRouter({
  dataFile: GUESTBOOK_FILE,
  isDocker: false,
  localPort: PORT,
}));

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

app.get('/drop', (req, res, next) => {
  if (req.originalUrl.split('?')[0] === '/drop') return res.redirect(301, '/drop/');
  return next();
});
app.use('/drop', createDropRouter({
  dataDir: path.join(__dirname, 'apps/drop/data'),
  publicDir: path.join(__dirname, 'apps/drop/public'),
}));

// Static UI previews for Python FastAPI apps when running outside Docker Compose
for (const [mountPath, staticDir] of [
  ['/fastapi', path.join(__dirname, 'apps/fastapi-lab/static')],
  ['/youtubesynk', path.join(__dirname, 'apps/youtubesynk/static')],
  ['/kakaolol', path.join(__dirname, 'apps/kakaolol/static')],
  ['/couple', path.join(__dirname, 'apps/couple/static')],
]) {
  app.get(mountPath, (req, res, next) => {
    if (req.originalUrl.split('?')[0] === mountPath) return res.redirect(301, `${mountPath}/`);
    return next();
  });
  app.use(`${mountPath}/static`, express.static(staticDir));
  app.use(mountPath, express.static(staticDir));
  app.get(`${mountPath}/*`, (_req, res) => {
    res.sendFile(path.join(staticDir, 'index.html'));
  });
}

// Helpful fallback for Docker/Nuxt/Python apps not running inside Node dev gateway
for (const [mountPath, title, liveUrl] of [
  ['/champdle', 'Champdle', 'https://yeardayhour.duckdns.org/champdle/'],
  ['/pokemantle', 'Pokémantle', 'https://yeardayhour.duckdns.org/pokemantle/'],
]) {
  app.get([mountPath, `${mountPath}/`, `${mountPath}/*`], (_req, res) => {
    res.status(200).send(`<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} · yeardayhour</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:-apple-system,BlinkMacSystemFont,"Pretendard",sans-serif;background:#f5f5f7;color:#1d1d1f;padding:24px}
    .card{max-width:440px;width:100%;background:#fff;border:1px solid rgba(0,0,0,.08);border-radius:20px;padding:28px;box-shadow:0 12px 32px rgba(0,0,0,.06)}
    h1{margin:0 0 8px;font-size:22px} p{margin:0 0 20px;color:#515154;line-height:1.55;font-size:14px}
    .actions{display:flex;gap:10px;flex-wrap:wrap}
    a{text-decoration:none;padding:10px 16px;border-radius:12px;font-weight:600;font-size:14px}
    .primary{background:#0071e3;color:#fff}.ghost{background:#f2f2f7;color:#1d1d1f}
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>이 서비스는 Python FastAPI + Nuxt 3 컨테이너 환경(Docker Compose / OCI)에서 실행됩니다. AI Studio 미리보기에서는 Node.js 기반 서비스(Strike, One Card, LoLSearch, 임시 드롭)를 바로 테스트할 수 있습니다.</p>
    <div class="actions">
      <a class="primary" href="${liveUrl}" target="_blank" rel="noopener noreferrer">실서버에서 열기</a>
      <a class="ghost" href="/">← 포털로 돌아가기</a>
    </div>
  </div>
</body>
</html>`);
  });
}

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
