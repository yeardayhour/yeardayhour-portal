document.addEventListener('DOMContentLoaded', () => {
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    const loading = document.getElementById('loading');
    const errorBox = document.getElementById('errorBox');
    const errorMsg = document.getElementById('errorMsg');
    
    // Candidate Search Results UI Elements
    const candidateContainer = document.getElementById('candidateContainer');
    const candidateList = document.getElementById('candidateList');
    const searchKeywordText = document.getElementById('searchKeywordText');
    const candidateCountText = document.getElementById('candidateCountText');
    
    // Main Result Container
    const resultContainer = document.getElementById('resultContainer');

    // UI Elements for Profile
    const summonerIcon = document.getElementById('summonerIcon');
    const summonerLevel = document.getElementById('summonerLevel');
    const summonerName = document.getElementById('summonerName');
    
    // UI Elements for Rank
    const tierIcon = document.getElementById('tierIcon');
    const rankTier = document.getElementById('rankTier');
    const rankLp = document.getElementById('rankLp');
    const rankWinrate = document.getElementById('rankWinrate');

    // UI Elements for Champion Stats Table
    const champStatsBody = document.getElementById('champStatsBody');
    const filterTabs = document.querySelectorAll('.filter-tab');

    // UI Elements for Match History
    const matchList = document.getElementById('matchList');

    // Data Dragon & State Management
    let ddragonVersion = '14.24.1'; // Default fallback
    let globalMatches = [];
    let globalPuuid = '';
    let currentQueueFilter = 'all';

    // Fetch Latest DataDragon Version dynamically
    async function initDDragonVersion() {
        try {
            const res = await fetch('https://ddragon.leagueoflegends.com/api/versions.json');
            if (res.ok) {
                const versions = await res.json();
                if (versions && versions.length > 0) {
                    ddragonVersion = versions[0];
                }
            }
        } catch (e) {
            console.warn('DataDragon version fetch fallback activated:', e);
        }
    }
    initDDragonVersion();

    // Image Fallback Handlers
    window.handleProfileIconError = function(img) {
        img.onerror = null;
        img.src = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/0.jpg';
    };

    window.handleChampIconError = function(img) {
        img.onerror = null;
        img.src = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/-1.png';
    };

    window.handleItemIconError = function(img) {
        img.onerror = null;
        img.style.display = 'none';
    };

    // Queue ID Map
    const QUEUE_MAP = {
        420: { name: '솔랭', color: '#60a5fa' },
        440: { name: '자랭', color: '#a78bfa' },
        450: { name: '칼바람', color: '#38bdf8' },
        400: { name: '일반', color: '#94a3b8' },
        430: { name: '일반', color: '#94a3b8' },
        490: { name: '빠른플레이', color: '#94a3b8' },
        1700: { name: '아레나', color: '#f59e0b' },
        1900: { name: 'URF', color: '#ec4899' },
        1300: { name: '넥서스블리츠', color: '#10b981' }
    };

    const getQueueInfo = (queueId) => {
        return QUEUE_MAP[queueId] || { name: '일반게임', color: '#94a3b8' };
    };

    // Queue Filter Tab Event Listeners
    filterTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            filterTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentQueueFilter = tab.dataset.queue || 'all';
            
            if (globalMatches && globalMatches.length > 0) {
                renderChampionStatsTable(globalPuuid, globalMatches, currentQueueFilter);
            }
        });
    });

    // Advanced URL Routing Parser
    function parseUrlState() {
        const path = decodeURIComponent(window.location.pathname);
        
        // 1. Specific Summoner Profile URL: /lolsearch/summoners/kr/{gameName}-{tagLine}
        const summonerMatch = path.match(/\/summoners\/[^\/]+\/(.+)$/);
        if (summonerMatch && summonerMatch[1]) {
            const raw = summonerMatch[1];
            const lastHyphenIndex = raw.lastIndexOf('-');
            if (lastHyphenIndex !== -1) {
                const name = raw.substring(0, lastHyphenIndex);
                const tag = raw.substring(lastHyphenIndex + 1);
                return { type: 'summoner', query: `${name}#${tag}` };
            }
            return { type: 'summoner', query: raw };
        }

        // 2. Search Results URL: /lolsearch/search/kr/{gameName}
        const searchMatch = path.match(/\/search\/[^\/]+\/(.+)$/);
        if (searchMatch && searchMatch[1]) {
            return { type: 'search', query: searchMatch[1] };
        }

        return { type: 'home', query: null };
    }

    function updateUrlForSummoner(gameName, tagLine, shouldPushState = true) {
        const targetPath = `/lolsearch/summoners/kr/${encodeURIComponent(gameName)}-${encodeURIComponent(tagLine)}`;
        if (shouldPushState && window.location.pathname !== targetPath) {
            history.pushState({ type: 'summoner', gameName, tagLine }, '', targetPath);
        }
    }

    function updateUrlForSearchPage(gameName, shouldPushState = true) {
        const targetPath = `/lolsearch/search/kr/${encodeURIComponent(gameName)}`;
        if (shouldPushState && window.location.pathname !== targetPath) {
            history.pushState({ type: 'search', gameName }, '', targetPath);
        }
    }

    // Main Search Handler
    const handleSearch = async (targetQuery, shouldPushState = true) => {
        const query = targetQuery || searchInput.value.trim();
        if (!query) return;

        if (targetQuery) {
            searchInput.value = targetQuery;
        }

        // Reset UI State
        errorBox.classList.add('hidden');
        candidateContainer.classList.add('hidden');
        resultContainer.classList.add('hidden');
        loading.classList.remove('hidden');

        // Check if query contains a hashtag
        if (!query.includes('#')) {
            // Smart Candidate Search across regions
            try {
                const searchRes = await fetch(`/lolsearch/api/summoner-search/${encodeURIComponent(query.trim())}`);
                const searchData = await searchRes.json();
                const candidates = searchData.candidates || [];

                if (candidates.length === 1) {
                    // Unique match found! Directly load this summoner
                    const c = candidates[0];
                    return fetchFullSummonerData(c.gameName, c.tagLine, shouldPushState);
                } else if (candidates.length > 1) {
                    // Multiple duplicate candidates found! Render OP.GG style search page & route to /search/kr/{query}
                    loading.classList.add('hidden');
                    updateUrlForSearchPage(query.trim(), shouldPushState);
                    renderCandidatesPage(candidates, query.trim());
                    candidateContainer.classList.remove('hidden');
                    return;
                }
            } catch (e) {
                console.warn('Tag discovery search failed, falling back to KR1:', e);
            }

            // Fallback if no candidate found
            return fetchFullSummonerData(query.trim(), 'KR1', shouldPushState);
        } else {
            const [gameName, tagLine] = query.split('#');
            return fetchFullSummonerData(gameName.trim(), tagLine.trim() || 'KR1', shouldPushState);
        }
    };

    // Fetch Full Profile & Match History for specific gameName#tagLine
    async function fetchFullSummonerData(gameName, tagLine, shouldPushState = true) {
        try {
            const response = await fetch(`/lolsearch/api/summoner/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`);
            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || data.details?.status?.message || '소환사를 찾을 수 없습니다.');
            }

            globalPuuid = data.account.puuid;
            globalMatches = data.matches || [];

            renderProfile(data.account, data.summoner);
            renderRank(data.league);
            renderChampionStatsTable(globalPuuid, globalMatches, currentQueueFilter);
            renderMatches(globalPuuid, globalMatches);

            // Update browser URL bar (OP.GG style: /lolsearch/summoners/kr/Hide%20on%20bush-KR1)
            updateUrlForSummoner(data.account.gameName, data.account.tagLine, shouldPushState);

            loading.classList.add('hidden');
            resultContainer.classList.remove('hidden');

            window.scrollTo({ top: resultContainer.offsetTop - 30, behavior: 'smooth' });

        } catch (error) {
            loading.classList.add('hidden');
            errorMsg.textContent = error.message;
            errorBox.classList.remove('hidden');
        }
    }

    // Render OP.GG Style Search Results Page (for multi-candidate matches)
    function renderCandidatesPage(candidates, searchKeyword) {
        searchKeywordText.textContent = searchKeyword;
        candidateCountText.textContent = candidates.length.toLocaleString();

        candidateList.innerHTML = '';
        candidates.forEach(c => {
            const row = document.createElement('div');
            row.className = 'candidate-row';
            
            const tierDisplay = c.tier && c.tier !== 'UNRANKED' 
                ? `${c.tier} ${c.rank}`
                : 'Unranked';
            
            const lpDisplay = c.tier && c.tier !== 'UNRANKED'
                ? `${c.leaguePoints}LP`
                : '';

            row.innerHTML = `
                <div class="candidate-left">
                    <div class="candidate-avatar-box">
                        <img src="https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/profileicon/${c.profileIconId}.png" 
                             alt="Profile Icon" 
                             onerror="window.handleProfileIconError(this)">
                        <span class="candidate-level-pill">${c.summonerLevel}</span>
                    </div>
                    <div class="candidate-name-box">
                        <div class="candidate-riot-id">
                            ${c.gameName} <span class="candidate-tag-text">#${c.tagLine}</span>
                        </div>
                        <div class="candidate-region-tag">
                            <span>🇰🇷 KR</span>
                        </div>
                    </div>
                </div>

                <div class="candidate-right">
                    <div class="candidate-tier-box">
                        <div class="candidate-tier-title">${tierDisplay}</div>
                        <div class="candidate-tier-lp">${lpDisplay}</div>
                    </div>
                    <div class="candidate-arrow">
                        <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.5" fill="none">
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </div>
                </div>
            `;

            row.addEventListener('click', () => {
                candidateContainer.classList.add('hidden');
                fetchFullSummonerData(c.gameName, c.tagLine, true);
            });

            candidateList.appendChild(row);
        });
    }

    searchBtn.addEventListener('click', () => handleSearch());
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSearch();
    });

    // Handle Browser Back/Forward Buttons
    window.addEventListener('popstate', () => {
        const state = parseUrlState();
        if (state.type === 'summoner') {
            fetchFullSummonerData(state.query.split('#')[0], state.query.split('#')[1] || 'KR1', false);
        } else if (state.type === 'search') {
            handleSearch(state.query, false);
        } else {
            candidateContainer.classList.add('hidden');
            resultContainer.classList.add('hidden');
            searchInput.value = '';
        }
    });

    // Initial load check for direct URL access (Supports both /summoners/kr/... and /search/kr/...)
    const initialState = parseUrlState();
    if (initialState.type === 'summoner') {
        const parts = initialState.query.split('#');
        fetchFullSummonerData(parts[0], parts[1] || 'KR1', false);
    } else if (initialState.type === 'search') {
        handleSearch(initialState.query, false);
    }

    // Render Profile Header
    function renderProfile(account, summoner) {
        summonerName.textContent = `${account.gameName}#${account.tagLine}`;
        summonerLevel.textContent = `Lv. ${summoner.summonerLevel}`;
        summonerIcon.onerror = () => window.handleProfileIconError(summonerIcon);
        summonerIcon.src = `https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/profileicon/${summoner.profileIconId}.png`;
    }

    // Render Rank Section
    function renderRank(leagueData) {
        let soloQ = null;
        if (Array.isArray(leagueData)) {
            soloQ = leagueData.find(q => q.queueType === 'RANKED_SOLO_5x5');
        }
        
        if (soloQ) {
            const tierStr = soloQ.tier.toLowerCase();
            tierIcon.src = `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-shared-components/global/default/${tierStr}.png`;
            tierIcon.style.display = 'block';
            
            rankTier.textContent = `${soloQ.tier} ${soloQ.rank}`;
            rankLp.textContent = `${soloQ.leaguePoints} LP`;
            
            const totalGames = soloQ.wins + soloQ.losses;
            const winrate = Math.round((soloQ.wins / totalGames) * 100);
            rankWinrate.textContent = `${soloQ.wins}승 ${soloQ.losses}패 (승률 ${winrate}%)`;
        } else {
            tierIcon.style.display = 'none';
            rankTier.textContent = 'Unranked (배치 미완료)';
            rankLp.textContent = '';
            rankWinrate.textContent = '';
        }
    }

    // Render Most Champion Stats Table
    function renderChampionStatsTable(myPuuid, matches, filterMode = 'all') {
        champStatsBody.innerHTML = '';

        if (!matches || matches.length === 0) {
            champStatsBody.innerHTML = '<tr><td colspan="14" style="text-align:center; padding:1.5rem; color:#94a3b8;">통계 데이터가 없습니다.</td></tr>';
            return;
        }

        // Filter matches based on Queue Filter Tab
        const filteredMatches = matches.filter(m => {
            if (!m.info) return false;
            if (filterMode === 'solo') return m.info.queueId === 420;
            if (filterMode === 'flex') return m.info.queueId === 440;
            return true; // 'all'
        });

        if (filteredMatches.length === 0) {
            champStatsBody.innerHTML = `<tr><td colspan="14" style="text-align:center; padding:1.5rem; color:#94a3b8;">선택한 큐의 챔피언 기록이 없습니다.</td></tr>`;
            return;
        }

        // Aggregate stats by Champion Name
        const statsMap = {};

        filteredMatches.forEach(m => {
            const participant = m.info.participants.find(p => p.puuid === myPuuid);
            if (!participant) return;

            const name = participant.championName;
            if (!statsMap[name]) {
                statsMap[name] = {
                    championName: name,
                    games: 0,
                    wins: 0,
                    losses: 0,
                    kills: 0,
                    deaths: 0,
                    assists: 0,
                    totalCS: 0,
                    totalGold: 0,
                    tripleKills: 0,
                    quadraKills: 0,
                    pentaKills: 0
                };
            }

            const stat = statsMap[name];
            stat.games += 1;
            if (participant.win) stat.wins += 1; else stat.losses += 1;
            stat.kills += (participant.kills || 0);
            stat.deaths += (participant.deaths || 0);
            stat.assists += (participant.assists || 0);
            stat.totalCS += ((participant.totalMinionsKilled || 0) + (participant.neutralMinionsKilled || 0));
            stat.totalGold += (participant.goldEarned || 0);

            // Multikills
            if (participant.tripleKills) stat.tripleKills += participant.tripleKills;
            if (participant.quadraKills) stat.quadraKills += participant.quadraKills;
            if (participant.pentaKills) stat.pentaKills += participant.pentaKills;
        });

        // Convert map to sorted array (by Games Played DESC)
        const sortedChamps = Object.values(statsMap).sort((a, b) => b.games - a.games);

        sortedChamps.forEach(champ => {
            const winrateVal = ((champ.wins / champ.games) * 100).toFixed(1);
            let winrateClass = 'winrate-normal';
            if (winrateVal >= 60) winrateClass = 'winrate-high';
            else if (winrateVal >= 50) winrateClass = 'winrate-good';

            const avgKills = (champ.kills / champ.games).toFixed(1);
            const avgDeaths = (champ.deaths / champ.games).toFixed(1);
            const avgAssists = (champ.assists / champ.games).toFixed(1);

            const kdaRatioVal = champ.deaths === 0 ? 'Perfect' : ((champ.kills + champ.assists) / champ.deaths).toFixed(2);
            let kdaClass = parseFloat(kdaRatioVal) >= 3.0 || kdaRatioVal === 'Perfect' ? 'kda-great' : '';

            const avgCS = (champ.totalCS / champ.games).toFixed(1);
            const avgGold = Math.round(champ.totalGold / champ.games).toLocaleString();

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <div class="champ-name-cell">
                        <img src="https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${champ.championName}.png" 
                             alt="${champ.championName}" 
                             onerror="window.handleChampIconError(this)">
                        <span>${champ.championName}</span>
                    </div>
                </td>
                <td style="font-weight: 700;">${champ.games}</td>
                <td><span class="${winrateClass}">${winrateVal}%</span></td>
                <td><span class="${kdaClass}">${kdaRatioVal}</span></td>
                <td>${avgKills}</td>
                <td><span style="color:#ef4444">${avgDeaths}</span></td>
                <td>${avgAssists}</td>
                <td>${avgCS}</td>
                <td>${avgGold}</td>
                <td>${champ.tripleKills}</td>
                <td>${champ.quadraKills}</td>
                <td>${champ.pentaKills}</td>
                <td style="color:#22c55e; font-weight:600;">${champ.wins}</td>
                <td style="color:#ef4444; font-weight:600;">${champ.losses}</td>
            `;

            champStatsBody.appendChild(tr);
        });
    }

    // Render Match History Cards
    function renderMatches(myPuuid, matches) {
        matchList.innerHTML = '';
        
        if (!matches || matches.length === 0) {
            matchList.innerHTML = '<p class="loading-text" style="text-align:center; padding:2rem;">최근 매치 기록이 없습니다.</p>';
            return;
        }

        matches.forEach((match, index) => {
            const info = match.info;
            if (!info || !info.participants) return;

            const participant = info.participants.find(p => p.puuid === myPuuid);
            if (!participant) return;

            const isWin = participant.win;
            const queueInfo = getQueueInfo(info.queueId);
            
            // Time & Duration
            const gameDurationMinutes = Math.floor(info.gameDuration / 60);
            const gameDurationSeconds = Math.floor(info.gameDuration % 60);
            const durationStr = `${gameDurationMinutes}분 ${gameDurationSeconds}초`;

            // KDA Calculation
            const kills = participant.kills || 0;
            const deaths = participant.deaths || 0;
            const assists = participant.assists || 0;
            const kdaRatio = deaths === 0 ? 'Perfect' : ((kills + assists) / deaths).toFixed(2);

            // Kill Participation
            const myTeam = info.participants.filter(p => p.teamId === participant.teamId);
            const teamTotalKills = myTeam.reduce((acc, curr) => acc + (curr.kills || 0), 0);
            const kpPercent = teamTotalKills > 0 
                ? Math.round(((kills + assists) / teamTotalKills) * 100)
                : 0;

            // Damage Dealt Comparison (Bar)
            const maxDamageInGame = Math.max(...info.participants.map(p => p.totalDamageDealtToChampions || 0)) || 1;
            const myDamage = participant.totalDamageDealtToChampions || 0;
            const damagePercent = Math.min(100, Math.round((myDamage / maxDamageInGame) * 100));

            // Items Array (0 to 6)
            const itemIds = [
                participant.item0, participant.item1, participant.item2,
                participant.item3, participant.item4, participant.item5,
                participant.item6
            ];

            // Card Wrapper Element
            const matchCard = document.createElement('div');
            matchCard.className = `match-card-wrapper ${isWin ? 'win' : 'loss'}`;
            
            // Generate Items HTML
            let itemsHtml = '';
            itemIds.forEach((itemId, idx) => {
                const isTrinket = idx === 6;
                if (itemId && itemId > 0) {
                    itemsHtml += `
                        <div class="item-slot ${isTrinket ? 'trinket-slot' : ''}">
                            <img src="https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/item/${itemId}.png" 
                                 alt="Item ${itemId}" 
                                 onerror="window.handleItemIconError(this)">
                        </div>`;
                } else {
                    itemsHtml += `<div class="item-slot ${isTrinket ? 'trinket-slot' : ''}"></div>`;
                }
            });

            // Match Main Row HTML
            matchCard.innerHTML = `
                <div class="match-header-row">
                    <div class="match-meta-box">
                        <span class="queue-badge">${queueInfo.name}</span>
                        <span class="game-result-text">${isWin ? '승리' : '패배'}</span>
                        <span class="game-duration-text">${durationStr}</span>
                    </div>

                    <div class="match-champ-box">
                        <div class="champ-icon-relative">
                            <img src="https://ddragon.leagueoflegends.com/cdn/${ddragonVersion}/img/champion/${participant.championName}.png" 
                                 alt="${participant.championName}"
                                 onerror="window.handleChampIconError(this)">
                            <span class="champ-level-badge">${participant.champLevel || 1}</span>
                        </div>
                        <span class="champ-name-text">${participant.championName}</span>
                    </div>

                    <div class="match-kda-box">
                        <div class="kda-score-text">${kills} / <span class="deaths">${deaths}</span> / ${assists}</div>
                        <div class="kda-ratio-badge">${kdaRatio}:1 평점</div>
                        <div class="kp-badge">킬관여 ${kpPercent}%</div>
                    </div>

                    <div class="match-stats-summary">
                        <div class="damage-bar-wrapper">
                            <span>딜량 ${myDamage.toLocaleString()}</span>
                            <div class="damage-bar-outer">
                                <div class="damage-bar-inner" style="width: ${damagePercent}%;"></div>
                            </div>
                        </div>
                        <div class="vision-stat-text">
                            👁️ 시야 ${participant.visionScore || 0}점 (와드 ${participant.wardsPlaced || 0} / 제어 ${participant.detectorWardsPlaced || 0})
                        </div>
                    </div>

                    <div class="match-items-grid">
                        ${itemsHtml}
                    </div>

                    <div class="expand-toggle-btn">
                        <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2.5" fill="none">
                            <polyline points="6 9 12 15 18 9"></polyline>
                        </svg>
                    </div>
                </div>

                <!-- Expanded Detail Panel (Hidden by default) -->
                <div class="match-detail-panel hidden">
                    <div class="detail-content">
                        ${renderLeaderboardHTML(info, myPuuid, ddragonVersion)}
                    </div>
                </div>
            `;

            // Toggle Expansion on Row Click
            const headerRow = matchCard.querySelector('.match-header-row');
            const detailPanel = matchCard.querySelector('.match-detail-panel');

            headerRow.addEventListener('click', () => {
                const isExpanded = matchCard.classList.toggle('expanded');
                if (isExpanded) {
                    detailPanel.classList.remove('hidden');
                } else {
                    detailPanel.classList.add('hidden');
                }
            });

            matchList.appendChild(matchCard);
        });
    }

    // Helper: Render 10-Player Leaderboard Table
    function renderLeaderboardHTML(info, myPuuid, version) {
        const team100 = info.participants.filter(p => p.teamId === 100);
        const team200 = info.participants.filter(p => p.teamId === 200);

        const team100Win = team100.length > 0 && team100[0].win;
        const team200Win = team200.length > 0 && team200[0].win;

        const maxDamage = Math.max(...info.participants.map(p => p.totalDamageDealtToChampions || 0)) || 1;

        const renderTeamRows = (team) => {
            return team.map(p => {
                const isMe = p.puuid === myPuuid;
                const nameDisplay = p.riotIdGameName ? `${p.riotIdGameName}#${p.riotIdTagline}` : (p.summonerName || '알 수 없음');
                const pDamage = p.totalDamageDealtToChampions || 0;
                const pDamagePercent = Math.min(100, Math.round((pDamage / maxDamage) * 100));

                const pItems = [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5, p.item6];
                let pItemsHtml = '';
                pItems.forEach((itemId, idx) => {
                    if (itemId && itemId > 0) {
                        pItemsHtml += `<div class="item-slot ${idx === 6 ? 'trinket-slot' : ''}"><img src="https://ddragon.leagueoflegends.com/cdn/${version}/img/item/${itemId}.png" onerror="window.handleItemIconError(this)"></div>`;
                    } else {
                        pItemsHtml += `<div class="item-slot ${idx === 6 ? 'trinket-slot' : ''}"></div>`;
                    }
                });

                return `
                    <tr>
                        <td style="width: 25%;">
                            <div class="player-cell-info">
                                <img src="https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${p.championName}.png" 
                                     alt="${p.championName}" 
                                     onerror="window.handleChampIconError(this)">
                                <span class="player-name-link ${isMe ? 'me' : ''}" 
                                      onclick="event.stopPropagation(); window.searchSummonerFromLink('${nameDisplay}')">
                                    ${nameDisplay}
                                </span>
                            </div>
                        </td>
                        <td style="width: 15%; text-align: center;">
                            ${p.kills || 0} / <span style="color:#ef4444">${p.deaths || 0}</span> / ${p.assists || 0}
                        </td>
                        <td style="width: 25%;">
                            <div class="damage-bar-wrapper">
                                <span style="font-size:0.7rem;">${pDamage.toLocaleString()}</span>
                                <div class="damage-bar-outer">
                                    <div class="damage-bar-inner" style="width:${pDamagePercent}%;"></div>
                                </div>
                            </div>
                        </td>
                        <td style="width: 12%; text-align: center; font-size: 0.75rem; color: #94a3b8;">
                            👁️ ${p.visionScore || 0}
                        </td>
                        <td style="width: 23%;">
                            <div class="match-items-grid" style="justify-content: flex-end;">
                                ${pItemsHtml}
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');
        };

        return `
            <div class="team-table-title team-title-blue">
                <span>블루팀 (${team100Win ? '승리 🏆' : '패배'})</span>
            </div>
            <table class="player-list-table">
                <tbody>
                    ${renderTeamRows(team100)}
                </tbody>
            </table>

            <div class="team-table-title team-title-red" style="margin-top: 1rem;">
                <span>레드팀 (${team200Win ? '승리 🏆' : '패배'})</span>
            </div>
            <table class="player-list-table">
                <tbody>
                    ${renderTeamRows(team200)}
                </tbody>
            </table>
        `;
    }

    // Global click search delegate
    window.searchSummonerFromLink = function(summonerFullTag) {
        if (summonerFullTag) {
            handleSearch(summonerFullTag);
        }
    };
});
