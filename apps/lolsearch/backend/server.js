require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 8200;

app.use(cors());
app.use(express.json());

const publicDir = fs.existsSync(path.join(__dirname, 'public'))
    ? path.join(__dirname, 'public')
    : path.join(__dirname, '../frontend');

app.use('/lolsearch', express.static(publicDir));
app.use(express.static(publicDir));

const apiRouter = express.Router();

const RIOT_API_KEY = process.env.RIOT_API_KEY;

// 기본 리전 설정 (필요에 따라 클라이언트에서 받도록 수정 가능)
const ASIA_REGION = 'https://asia.api.riotgames.com';
const KR_REGION = 'https://kr.api.riotgames.com';

const getHeaders = () => ({
    headers: {
        'X-Riot-Token': RIOT_API_KEY,
    },
});

apiRouter.get('/summoner/:gameName/:tagLine', async (req, res) => {
    try {
        const { gameName, tagLine } = req.params;

        if (!RIOT_API_KEY) {
            return res.status(500).json({ error: 'Riot API Key is not configured in backend' });
        }

        // 1. Account-V1: get puuid
        const accountRes = await axios.get(
            `${ASIA_REGION}/riot/account/v1/accounts/by-riot-id/${encodeURI(gameName)}/${encodeURI(tagLine)}`,
            getHeaders()
        );
        const { puuid, gameName: resGameName, tagLine: resTagLine } = accountRes.data;

        // 2. Summoner-V4: get summoner info
        const summonerRes = await axios.get(
            `${KR_REGION}/lol/summoner/v4/summoners/by-puuid/${puuid}`,
            getHeaders()
        );
        const summonerData = summonerRes.data;

        // 3. League-V4: get rank info (Use PUUID endpoint in modern Riot API)
        let leagueData = [];
        try {
            const leagueRes = await axios.get(
                `${KR_REGION}/lol/league/v4/entries/by-puuid/${puuid}`,
                getHeaders()
            );
            leagueData = leagueRes.data;
        } catch (lErr) {
            if (summonerData.id) {
                const fallbackLeagueRes = await axios.get(
                    `${KR_REGION}/lol/league/v4/entries/by-summoner/${summonerData.id}`,
                    getHeaders()
                );
                leagueData = fallbackLeagueRes.data;
            }
        }

        // 4. Match-V5: get match IDs (last 5 for performance)
        const matchIdsRes = await axios.get(
            `${ASIA_REGION}/lol/match/v5/matches/by-puuid/${puuid}/ids?start=0&count=5`,
            getHeaders()
        );
        const matchIds = matchIdsRes.data;

        // 5. Match-V5: get match details
        const matchDetailsPromises = matchIds.map(matchId =>
            axios.get(`${ASIA_REGION}/lol/match/v5/matches/${matchId}`, getHeaders())
                .then(res => res.data)
                .catch(err => null) // Ignore failed match fetches gracefully
        );
        const matchDetails = (await Promise.all(matchDetailsPromises)).filter(m => m !== null);

        // 결과 병합 후 반환
        res.json({
            account: {
                gameName: resGameName,
                tagLine: resTagLine,
                puuid,
            },
            summoner: summonerData,
            league: leagueData,
            matches: matchDetails
        });

    } catch (error) {
        console.error('Error fetching data from Riot API:', error.response?.data || error.message);
        res.status(error.response?.status || 500).json({
            error: 'Failed to fetch summoner data',
            details: error.response?.data || error.message
        });
    }
});

apiRouter.get('/summoner-search/:gameName', async (req, res) => {
    try {
        const { gameName } = req.params;
        if (!RIOT_API_KEY) {
            return res.status(500).json({ error: 'Riot API Key is not configured in backend' });
        }

        const candidateTags = ['KR1', 'KR', 'NA1', 'NA', 'EUW', 'JP1', 'LAN', 'LAS', 'OCE'];
        
        // Probe candidate tags in parallel
        const probePromises = candidateTags.map(async (tag) => {
            try {
                const accountRes = await axios.get(
                    `${ASIA_REGION}/riot/account/v1/accounts/by-riot-id/${encodeURI(gameName)}/${encodeURI(tag)}`,
                    getHeaders()
                );
                const { puuid, gameName: resGameName, tagLine: resTagLine } = accountRes.data;

                // Summoner V4
                const summonerRes = await axios.get(
                    `${KR_REGION}/lol/summoner/v4/summoners/by-puuid/${puuid}`,
                    getHeaders()
                ).catch(() => null);

                const summonerData = summonerRes ? summonerRes.data : { summonerLevel: 1, profileIconId: 0 };

                // League V4
                let soloQ = null;
                try {
                    const leagueRes = await axios.get(
                        `${KR_REGION}/lol/league/v4/entries/by-puuid/${puuid}`,
                        getHeaders()
                    );
                    if (Array.isArray(leagueRes.data)) {
                        soloQ = leagueRes.data.find(q => q.queueType === 'RANKED_SOLO_5x5');
                    }
                } catch (e) {}

                return {
                    gameName: resGameName,
                    tagLine: resTagLine,
                    puuid,
                    summonerLevel: summonerData.summonerLevel,
                    profileIconId: summonerData.profileIconId,
                    tier: soloQ ? soloQ.tier : 'UNRANKED',
                    rank: soloQ ? soloQ.rank : '',
                    leaguePoints: soloQ ? soloQ.leaguePoints : 0
                };
            } catch (err) {
                return null;
            }
        });

        const results = (await Promise.all(probePromises)).filter(item => item !== null);

        res.json({ candidates: results });
    } catch (error) {
        console.error('Error searching summoner tags:', error.message);
        res.status(500).json({ error: 'Failed to search summoner tags', candidates: [] });
    }
});

app.use('/lolsearch/api', apiRouter);
app.use('/api', apiRouter);
app.use('/', apiRouter);

app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/lolsearch/api')) {
        return res.sendFile(path.join(publicDir, 'index.html'));
    }
    next();
});

app.listen(PORT, () => {
    console.log(`lolsearch unified server running on port ${PORT}`);
});
