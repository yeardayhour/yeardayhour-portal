(() => {
  'use strict';

  const SLICE_COLORS = [
    '#0071E3', '#EA580C', '#0D9488', '#6D28D9', '#E11D48',
    '#0284C7', '#D97706', '#059669', '#4F46E5', '#BE123C',
  ];

  const WHEEL_PRESETS = {
    lunch: ['김치찌개', '돈까스', '쌀국수', '국밥', '햄버거', '초밥'],
    boardgame: ['스트라이크', '원카드', '스플렌더', '카탄', '코드네임'],
    penalty: ['커피 쏘기', '다음 판 서폿', '노래 1곡', '물 떠오기', '면제'],
    order: ['1번', '2번', '3번', '4번', '5번'],
  };

  const LOL_SAMPLE_PLAYERS = [
    { name: '민수', score: 8 },
    { name: '지훈', score: 6 },
    { name: '서연', score: 7 },
    { name: '현우', score: 5 },
    { name: '유진', score: 9 },
    { name: '도윤', score: 4 },
    { name: '수빈', score: 6 },
    { name: '태현', score: 5 },
    { name: '하은', score: 7 },
    { name: '준호', score: 3 },
  ];

  // Persistent client identity
  const CLIENT_ID_KEY = 'pickroom-client-id';
  const NICK_KEY = 'pickroom-nickname';
  let clientId = '';
  try {
    clientId = localStorage.getItem(CLIENT_ID_KEY) || '';
    if (!clientId) {
      clientId = (crypto.randomUUID ? crypto.randomUUID() : `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      localStorage.setItem(CLIENT_ID_KEY, clientId);
    }
  } catch (_e) {
    clientId = `c-${Date.now()}`;
  }
  let myNick = '게스트';
  try {
    myNick = localStorage.getItem(NICK_KEY) || '게스트';
  } catch (_e) {}

  // DOM
  const themeBtn = document.getElementById('theme-toggle-btn');
  const themeLabel = document.getElementById('theme-label');
  const tabBtns = document.querySelectorAll('[data-tab]');
  const panels = {
    wheel: document.getElementById('panel-wheel'),
    ladder: document.getElementById('panel-ladder'),
    teams: document.getElementById('panel-teams'),
    poll: document.getElementById('panel-poll'),
  };

  const roomDot = document.getElementById('room-dot');
  const roomStatusText = document.getElementById('room-status-text');
  const btnCreateRoom = document.getElementById('btn-create-room');
  const btnOpenJoin = document.getElementById('btn-open-join');
  const btnCopyInvite = document.getElementById('btn-copy-invite');
  const btnLeaveRoom = document.getElementById('btn-leave-room');

  const joinModal = document.getElementById('join-modal');
  const joinModalClose = document.getElementById('join-modal-close');
  const joinModalCancel = document.getElementById('join-modal-cancel');
  const joinModalForm = document.getElementById('join-modal-form');
  const joinCodeInput = document.getElementById('join-code-input');
  const joinNickInput = document.getElementById('join-nick-input');
  const joinModalError = document.getElementById('join-modal-error');

  const wheelCanvas = document.getElementById('wheel-canvas');
  const wheelCtx = wheelCanvas.getContext('2d');
  const btnSpin = document.getElementById('btn-spin');
  const btnSoundToggle = document.getElementById('btn-sound-toggle');
  const wheelWinner = document.getElementById('wheel-winner');
  const chkAutoExclude = document.getElementById('chk-auto-exclude');
  const wheelAddInput = document.getElementById('wheel-add-input');
  const btnWheelAdd = document.getElementById('btn-wheel-add');
  const wheelItemsList = document.getElementById('wheel-items-list');
  const btnWheelReset = document.getElementById('btn-wheel-reset');

  const ladderPlayersInput = document.getElementById('ladder-players-input');
  const ladderOutcomesInput = document.getElementById('ladder-outcomes-input');
  const btnLadderNew = document.getElementById('btn-ladder-new');
  const btnLadderAll = document.getElementById('btn-ladder-all');
  const ladderTopBtns = document.getElementById('ladder-top-btns');
  const ladderBottomLabels = document.getElementById('ladder-bottom-labels');
  const ladderCanvas = document.getElementById('ladder-canvas');
  const ladderCtx = ladderCanvas.getContext('2d');

  const teamCountBtns = document.querySelectorAll('[data-team-count]');
  const btnTeamsLolPreset = document.getElementById('btn-teams-lol-preset');
  const teamPlayerName = document.getElementById('team-player-name');
  const teamPlayerTier = document.getElementById('team-player-tier');
  const btnTeamAdd = document.getElementById('btn-team-add');
  const teamsPlayersList = document.getElementById('teams-players-list');
  const btnSolveBalanced = document.getElementById('btn-solve-balanced');
  const btnSolveRandom = document.getElementById('btn-solve-random');
  const btnCopyTeams = document.getElementById('btn-copy-teams');
  const teamsSpreadMeta = document.getElementById('teams-spread-meta');
  const teamsResultCards = document.getElementById('teams-result-cards');

  const btnPollEditToggle = document.getElementById('btn-poll-edit-toggle');
  const pollEditor = document.getElementById('poll-editor');
  const pollQuestionInput = document.getElementById('poll-question-input');
  const pollOptionsInput = document.getElementById('poll-options-input');
  const btnPollApply = document.getElementById('btn-poll-apply');
  const pollQuestionText = document.getElementById('poll-question-text');
  const pollTotalMeta = document.getElementById('poll-total-meta');
  const pollOptionsList = document.getElementById('poll-options-list');

  const historyEmpty = document.getElementById('history-empty');
  const historyList = document.getElementById('history-list');
  const toastEl = document.getElementById('toast-banner');

  // Local / Synced State
  let roomCode = null;
  let ws = null;
  let soundEnabled = true;
  let audioCtx = null;
  let isSpinning = false;
  let wheelAngle = 0;
  let toastTimer = null;

  let state = {
    tab: 'wheel',
    items: WHEEL_PRESETS.lunch.map((label, i) => ({ id: `i${i + 1}`, label, weight: i % 2 === 0 ? 2 : 1, excluded: false })),
    auto_exclude: false,
    ladder: null,
    teams_players: JSON.parse(JSON.stringify(LOL_SAMPLE_PLAYERS)),
    team_count: 2,
    teams_result: null,
    poll: {
      question: '오늘 저녁 뭐 먹을까요?',
      options: [
        { id: 'o1', label: '치킨', votes: [] },
        { id: 'o2', label: '피자', votes: [] },
        { id: 'o3', label: '삼겹살', votes: [] },
        { id: 'o4', label: '마라탕', votes: [] },
      ],
    },
    history: [],
    participants: [],
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2500);
  }

  async function copyText(val, msg) {
    try {
      await navigator.clipboard.writeText(val);
    } catch (_e) {
      const ta = document.createElement('textarea');
      ta.value = val;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast(msg);
  }

  function kstTimeStr() {
    return new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Seoul', hour12: false });
  }

  function pushLocalHistory(kind, summary) {
    state.history.unshift({ time: kstTimeStr(), kind, summary });
    state.history = state.history.slice(0, 20);
    renderHistory();
  }

  // Theme sync + cross-tab storage listener
  function syncThemeUI(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    themeBtn.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
    themeLabel.textContent = theme === 'dark' ? '다크' : '라이트';
    drawWheel();
    drawLadder();
  }
  syncThemeUI(document.documentElement.getAttribute('data-theme') || 'light');

  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('portal-theme', next); } catch (_e) {}
    syncThemeUI(next);
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'portal-theme' && (e.newValue === 'light' || e.newValue === 'dark')) {
      syncThemeUI(e.newValue);
    }
  });

  // Web Audio Tick Synthesizer
  function playTick() {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.035);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.04);
    } catch (_e) {}
  }

  btnSoundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    btnSoundToggle.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
    btnSoundToggle.textContent = soundEnabled ? '효과음 ON' : '효과음 OFF';
  });

  // Base path helper for subpath (/pick/) WebSocket & API
  function getBasePath() {
    const p = window.location.pathname;
    return p.endsWith('/') ? p : `${p}/`;
  }

  function sendWs(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  function updateRoomBar() {
    if (roomCode && ws && ws.readyState === WebSocket.OPEN) {
      const count = Array.isArray(state.participants) ? state.participants.length : 1;
      roomDot.className = 'live-dot is-online';
      roomStatusText.textContent = `방 #${roomCode} · ${count}명 접속`;
      btnCreateRoom.hidden = true;
      btnOpenJoin.hidden = true;
      btnCopyInvite.hidden = false;
      btnLeaveRoom.hidden = false;
    } else {
      roomDot.className = 'live-dot is-local';
      roomStatusText.textContent = '로컬 모드';
      btnCreateRoom.hidden = false;
      btnOpenJoin.hidden = false;
      btnCopyInvite.hidden = true;
      btnLeaveRoom.hidden = true;
    }
  }

  function connectRoom(code) {
    if (ws) {
      ws.close();
      ws = null;
    }
    const clean = code.trim().toUpperCase();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}${getBasePath()}ws/${clean}`;
    const socket = new WebSocket(url);

    socket.onopen = () => {
      roomCode = clean;
      ws = socket;
      window.history.replaceState({}, '', `${getBasePath()}?room=${clean}`);
      socket.send(JSON.stringify({ type: 'join', nickname: myNick, client_id: clientId }));
      updateRoomBar();
      showToast(`방 #${clean}에 연결되었습니다.`);
    };

    socket.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'state' && msg.state) {
          applyServerState(msg.state);
        } else if (msg.type === 'wheel_spin' && msg.spin) {
          if (msg.state) {
            state.history = msg.state.history || state.history;
            state.participants = msg.state.participants || state.participants;
            renderHistory();
            updateRoomBar();
          }
          animateWheelTo(msg.spin, () => {
            if (msg.state) applyServerState(msg.state);
          });
        }
      } catch (_e) {}
    };

    socket.onclose = (ev) => {
      if (ws === socket) ws = null;
      if (ev.code === 4404) {
        roomCode = null;
        window.history.replaceState({}, '', getBasePath());
        showToast('존재하지 않거나 만료된 방 코드입니다.');
      }
      updateRoomBar();
    };
  }

  function applyServerState(s) {
    state.tab = s.tab || state.tab;
    state.items = s.items || state.items;
    state.auto_exclude = Boolean(s.auto_exclude);
    state.ladder = s.ladder || state.ladder;
    state.teams_players = s.teams_players || state.teams_players;
    state.team_count = s.team_count || state.team_count;
    state.teams_result = s.teams_result || null;
    state.poll = s.poll || state.poll;
    state.history = s.history || [];
    state.participants = s.participants || [];
    updateRoomBar();
    renderAll();
  }

  btnCreateRoom.addEventListener('click', async () => {
    try {
      const res = await fetch('./api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tab: state.tab,
          items: state.items,
          auto_exclude: state.auto_exclude,
          ladder: state.ladder,
          teams_players: state.teams_players,
          team_count: state.team_count,
          poll: state.poll,
        }),
      });
      if (!res.ok) throw new Error('방 생성 실패');
      const data = await res.json();
      connectRoom(data.code);
      const invite = `${window.location.origin}${getBasePath()}?room=${data.code}`;
      copyText(invite, `방 #${data.code} 생성 완료 · 초대 링크 복사됨`);
    } catch (_e) {
      showToast('방 생성 중 오류가 발생했습니다.');
    }
  });

  btnCopyInvite.addEventListener('click', () => {
    if (!roomCode) return;
    const invite = `${window.location.origin}${getBasePath()}?room=${roomCode}`;
    copyText(invite, `초대 링크(${roomCode})를 복사했습니다.`);
  });

  btnLeaveRoom.addEventListener('click', () => {
    if (ws) ws.close();
    ws = null;
    roomCode = null;
    window.history.replaceState({}, '', getBasePath());
    updateRoomBar();
    showToast('로컬 모드로 전환했습니다.');
  });

  // Join modal
  function openJoinModal() {
    joinModalError.hidden = true;
    joinCodeInput.value = '';
    joinNickInput.value = myNick === '게스트' ? '' : myNick;
    joinModal.hidden = false;
    setTimeout(() => joinCodeInput.focus(), 20);
  }
  function closeJoinModal() { joinModal.hidden = true; }
  btnOpenJoin.addEventListener('click', openJoinModal);
  joinModalClose.addEventListener('click', closeJoinModal);
  joinModalCancel.addEventListener('click', closeJoinModal);
  joinModal.addEventListener('click', (e) => { if (e.target === joinModal) closeJoinModal(); });

  joinModalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = joinCodeInput.value.trim().toUpperCase();
    const nick = joinNickInput.value.trim() || '게스트';
    if (code.length !== 6) {
      joinModalError.textContent = '6자리 방 코드를 입력해 주세요.';
      joinModalError.hidden = false;
      return;
    }
    try {
      const r = await fetch(`./api/rooms/${encodeURIComponent(code)}`);
      if (!r.ok) {
        joinModalError.textContent = '방을 찾을 수 없습니다.';
        joinModalError.hidden = false;
        return;
      }
      myNick = nick;
      try { localStorage.setItem(NICK_KEY, nick); } catch (_err) {}
      closeJoinModal();
      connectRoom(code);
    } catch (_err) {
      joinModalError.textContent = '연결 중 오류가 발생했습니다.';
      joinModalError.hidden = false;
    }
  });

  // Tabs
  function setTab(tab, broadcast = true) {
    if (!panels[tab]) return;
    state.tab = tab;
    tabBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
    Object.entries(panels).forEach(([k, el]) => { el.hidden = k !== tab; });
    if (tab === 'wheel') drawWheel();
    if (tab === 'ladder') drawLadder();
    if (broadcast) sendWs({ type: 'set_tab', tab });
  }
  tabBtns.forEach((btn) => btn.addEventListener('click', () => setTab(btn.dataset.tab, true)));

  // =========================================================================
  // TAB 1: Weighted Roulette Wheel
  // =========================================================================
  function getActiveWheelItems() {
    return state.items.filter((i) => !i.excluded && i.weight > 0);
  }

  function sliceIndexAtAngle(angle, active) {
    const total = active.reduce((s, i) => s + i.weight, 0);
    if (!total) return -1;
    const norm = (((-angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let cum = 0;
    for (let i = 0; i < active.length; i++) {
      cum += (Math.PI * 2) * (active[i].weight / total);
      if (norm < cum) return i;
    }
    return active.length - 1;
  }

  function drawWheel() {
    const size = wheelCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const r = cx - 10;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    wheelCtx.clearRect(0, 0, size, size);

    const active = getActiveWheelItems();
    if (active.length === 0) {
      wheelCtx.fillStyle = isDark ? '#1c212e' : '#ebebf0';
      wheelCtx.beginPath();
      wheelCtx.arc(cx, cy, r, 0, Math.PI * 2);
      wheelCtx.fill();
      wheelCtx.fillStyle = isDark ? '#8b8e98' : '#6e6e73';
      wheelCtx.font = '600 16px Pretendard, sans-serif';
      wheelCtx.textAlign = 'center';
      wheelCtx.textBaseline = 'middle';
      wheelCtx.fillText('활성 항목이 없습니다', cx, cy);
      return;
    }

    const total = active.reduce((s, i) => s + i.weight, 0);
    let start = wheelAngle - Math.PI / 2;
    active.forEach((item, idx) => {
      const span = (Math.PI * 2) * (item.weight / total);
      const end = start + span;
      wheelCtx.beginPath();
      wheelCtx.moveTo(cx, cy);
      wheelCtx.arc(cx, cy, r, start, end);
      wheelCtx.closePath();
      wheelCtx.fillStyle = SLICE_COLORS[idx % SLICE_COLORS.length];
      wheelCtx.fill();
      wheelCtx.lineWidth = 2;
      wheelCtx.strokeStyle = isDark ? '#10131b' : '#ffffff';
      wheelCtx.stroke();

      // Label
      wheelCtx.save();
      wheelCtx.translate(cx, cy);
      wheelCtx.rotate(start + span / 2);
      wheelCtx.textAlign = 'right';
      wheelCtx.textBaseline = 'middle';
      wheelCtx.fillStyle = '#ffffff';
      wheelCtx.font = '700 14px Pretendard, sans-serif';
      const txt = item.label.length > 9 ? `${item.label.slice(0, 8)}…` : item.label;
      wheelCtx.fillText(txt, r - 18, 0);
      wheelCtx.restore();

      start = end;
    });

    // Center hub
    wheelCtx.beginPath();
    wheelCtx.arc(cx, cy, 22, 0, Math.PI * 2);
    wheelCtx.fillStyle = isDark ? '#141821' : '#ffffff';
    wheelCtx.fill();
    wheelCtx.lineWidth = 3;
    wheelCtx.strokeStyle = isDark ? '#2b3245' : '#e5e7eb';
    wheelCtx.stroke();
  }

  function animateWheelTo(spin, doneCb) {
    if (isSpinning) return;
    const active = getActiveWheelItems();
    isSpinning = true;
    btnSpin.disabled = true;
    wheelWinner.hidden = true;

    const startAngle = wheelAngle % (Math.PI * 2);
    const targetAngle = spin.target_angle;
    const duration = spin.duration_ms || 4200;
    const startTs = performance.now();
    let lastSlice = sliceIndexAtAngle(startAngle, active);

    function frame(now) {
      const t = Math.min(1, (now - startTs) / duration);
      const eased = 1 - Math.pow(1 - t, 3.2);
      wheelAngle = startAngle + (targetAngle - startAngle) * eased;
      drawWheel();

      const curSlice = sliceIndexAtAngle(wheelAngle, active);
      if (curSlice !== lastSlice) {
        lastSlice = curSlice;
        playTick();
      }

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        isSpinning = false;
        btnSpin.disabled = false;
        wheelWinner.textContent = `당첨: ${spin.winner_label}`;
        wheelWinner.hidden = false;
        if (doneCb) doneCb();
      }
    }
    requestAnimationFrame(frame);
  }

  function spinLocal() {
    const active = getActiveWheelItems();
    if (active.length === 0) {
      showToast('추첨할 활성 항목이 없습니다.');
      return;
    }
    const total = active.reduce((s, i) => s + i.weight, 0);
    let r = Math.random() * total;
    let winnerIdx = 0;
    for (let i = 0; i < active.length; i++) {
      r -= active[i].weight;
      if (r <= 0) { winnerIdx = i; break; }
    }
    let start = 0;
    for (let i = 0; i < winnerIdx; i++) start += (Math.PI * 2) * (active[i].weight / total);
    const span = (Math.PI * 2) * (active[winnerIdx].weight / total);
    const targetAngle = (5 + Math.floor(Math.random() * 3)) * Math.PI * 2 + (Math.PI * 2 - (start + span * (0.2 + 0.6 * Math.random())));
    const winner = active[winnerIdx];
    animateWheelTo(
      { winner_id: winner.id, winner_label: winner.label, target_angle: targetAngle, duration_ms: 4200 },
      () => {
        if (state.auto_exclude) {
          winner.excluded = true;
          renderWheelItems();
          drawWheel();
        }
        pushLocalHistory('룰렛', `${winner.label} 당첨`);
      }
    );
  }

  btnSpin.addEventListener('click', () => {
    if (isSpinning) return;
    if (!sendWs({ type: 'wheel_spin' })) spinLocal();
  });

  function syncWheelItems() {
    renderWheelItems();
    drawWheel();
    sendWs({ type: 'wheel_update', items: state.items, auto_exclude: state.auto_exclude });
  }

  function renderWheelItems() {
    wheelItemsList.innerHTML = '';
    chkAutoExclude.checked = Boolean(state.auto_exclude);
    state.items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = `item-row${item.excluded ? ' is-excluded' : ''}`;
      const wrap = document.createElement('div');
      wrap.className = 'item-name-wrap';
      const sw = document.createElement('span');
      sw.className = 'color-swatch';
      sw.style.backgroundColor = SLICE_COLORS[idx % SLICE_COLORS.length];
      const lbl = document.createElement('span');
      lbl.className = 'item-label';
      lbl.textContent = item.label;
      wrap.append(sw, lbl);

      const ctrls = document.createElement('div');
      ctrls.className = 'item-controls';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'mini-btn';
      minus.textContent = '−';
      minus.addEventListener('click', () => {
        item.weight = Math.max(1, item.weight - 1);
        syncWheelItems();
      });
      const wv = document.createElement('span');
      wv.className = 'weight-val';
      wv.textContent = String(item.weight);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'mini-btn';
      plus.textContent = '+';
      plus.addEventListener('click', () => {
        item.weight = Math.min(5, item.weight + 1);
        syncWheelItems();
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'mini-btn';
      del.textContent = '×';
      del.addEventListener('click', () => {
        if (state.items.length <= 1) return;
        state.items.splice(idx, 1);
        syncWheelItems();
      });
      ctrls.append(minus, wv, plus, del);
      row.append(wrap, ctrls);
      wheelItemsList.appendChild(row);
    });
  }

  function addWheelItem() {
    const val = wheelAddInput.value.trim();
    if (!val) return;
    if (state.items.length >= 24) {
      showToast('최대 24개까지 추가할 수 있습니다.');
      return;
    }
    state.items.push({ id: `i${Date.now()}`, label: val.slice(0, 40), weight: 1, excluded: false });
    wheelAddInput.value = '';
    syncWheelItems();
  }
  btnWheelAdd.addEventListener('click', addWheelItem);
  wheelAddInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addWheelItem(); } });
  chkAutoExclude.addEventListener('change', () => {
    state.auto_exclude = chkAutoExclude.checked;
    sendWs({ type: 'wheel_update', items: state.items, auto_exclude: state.auto_exclude });
  });
  btnWheelReset.addEventListener('click', () => {
    if (!sendWs({ type: 'wheel_reset_excluded' })) {
      state.items.forEach((i) => { i.excluded = false; });
      renderWheelItems();
      drawWheel();
    }
  });
  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const list = WHEEL_PRESETS[btn.dataset.preset];
      if (!list) return;
      state.items = list.map((label, i) => ({ id: `p${i}-${Date.now()}`, label, weight: 1, excluded: false }));
      wheelWinner.hidden = true;
      syncWheelItems();
    });
  });

  // =========================================================================
  // TAB 2: Ghost Leg Ladder
  // =========================================================================
  async function generateNewLadder() {
    const players = ladderPlayersInput.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12);
    const outcomes = ladderOutcomesInput.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12);
    if (players.length < 2) {
      showToast('최소 2명의 참가자를 입력하세요.');
      return;
    }
    if (sendWs({ type: 'ladder_generate', players, outcomes, rows: 12 })) return;
    try {
      const res = await fetch('./api/ladder/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ players, outcomes, rows: 12 }),
      });
      if (!res.ok) return;
      state.ladder = await res.json();
      renderLadder();
    } catch (_e) {}
  }

  function traceLadderPath(ladder, startCol) {
    const path = [{ col: startCol, row: -1 }];
    let col = startCol;
    for (let r = 0; r < ladder.rows; r++) {
      path.push({ col, row: r });
      if (ladder.rungs[r].includes(col)) {
        col += 1;
        path.push({ col, row: r });
      } else if (ladder.rungs[r].includes(col - 1)) {
        col -= 1;
        path.push({ col, row: r });
      }
    }
    path.push({ col, row: ladder.rows });
    return path;
  }

  function drawLadder() {
    const lad = state.ladder;
    if (!lad) return;
    const w = ladderCanvas.width;
    const h = ladderCanvas.height;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    ladderCtx.clearRect(0, 0, w, h);

    const n = lad.players.length;
    const stepX = w / n;
    const xOf = (c) => stepX * (c + 0.5);
    const yTop = 14;
    const yBot = h - 14;
    const rowH = (yBot - yTop) / (lad.rows + 1);
    const yOf = (r) => r < 0 ? yTop : r >= lad.rows ? yBot : yTop + rowH * (r + 1);

    // Base tracks
    ladderCtx.strokeStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.18)';
    ladderCtx.lineWidth = 3;
    ladderCtx.lineCap = 'round';
    for (let c = 0; c < n; c++) {
      ladderCtx.beginPath();
      ladderCtx.moveTo(xOf(c), yTop);
      ladderCtx.lineTo(xOf(c), yBot);
      ladderCtx.stroke();
    }
    for (let r = 0; r < lad.rows; r++) {
      lad.rungs[r].forEach((c) => {
        ladderCtx.beginPath();
        ladderCtx.moveTo(xOf(c), yOf(r));
        ladderCtx.lineTo(xOf(c + 1), yOf(r));
        ladderCtx.stroke();
      });
    }

    // Highlighted revealed paths
    (lad.revealed || []).forEach((startCol) => {
      const pts = traceLadderPath(lad, startCol);
      ladderCtx.strokeStyle = SLICE_COLORS[startCol % SLICE_COLORS.length];
      ladderCtx.lineWidth = 5;
      ladderCtx.lineJoin = 'round';
      ladderCtx.beginPath();
      pts.forEach((pt, idx) => {
        const px = xOf(pt.col);
        const py = yOf(pt.row);
        if (idx === 0) ladderCtx.moveTo(px, py);
        else ladderCtx.lineTo(px, py);
      });
      ladderCtx.stroke();
    });
  }

  function renderLadder() {
    const lad = state.ladder;
    if (!lad) return;
    const n = lad.players.length;
    const revealed = new Set(lad.revealed || []);
    const revealedOutcomes = new Set((lad.revealed || []).map((c) => lad.mapping[c]));

    ladderTopBtns.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
    ladderBottomLabels.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
    ladderTopBtns.innerHTML = '';
    ladderBottomLabels.innerHTML = '';

    lad.players.forEach((name, col) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ladder-player-btn${revealed.has(col) ? ' is-revealed' : ''}`;
      btn.textContent = name;
      btn.addEventListener('click', () => {
        if (sendWs({ type: 'ladder_reveal', col })) return;
        if (!lad.revealed.includes(col)) {
          lad.revealed.push(col);
          const outName = lad.outcomes[lad.mapping[col]];
          pushLocalHistory('사다리', `${name} → ${outName}`);
          renderLadder();
        }
      });
      ladderTopBtns.appendChild(btn);
    });

    lad.outcomes.forEach((out, col) => {
      const box = document.createElement('div');
      box.className = `ladder-outcome-box${revealedOutcomes.has(col) ? ' is-revealed' : ''}`;
      box.textContent = out;
      ladderBottomLabels.appendChild(box);
    });

    drawLadder();
  }

  btnLadderNew.addEventListener('click', generateNewLadder);
  btnLadderAll.addEventListener('click', () => {
    if (!state.ladder) return;
    if (sendWs({ type: 'ladder_reveal', col: 'all' })) return;
    state.ladder.revealed = state.ladder.players.map((_, i) => i);
    renderLadder();
  });

  // =========================================================================
  // TAB 3: Custom Team Balancer
  // =========================================================================
  function renderTeamsPlayers() {
    teamCountBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.teamCount) === state.team_count));
    teamsPlayersList.innerHTML = '';
    state.teams_players.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'item-row';
      const lbl = document.createElement('span');
      lbl.className = 'item-label';
      lbl.textContent = p.name;

      const ctrls = document.createElement('div');
      ctrls.className = 'item-controls';
      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'mini-btn';
      minus.textContent = '−';
      minus.addEventListener('click', () => {
        p.score = Math.max(1, p.score - 1);
        renderTeamsPlayers();
        sendWs({ type: 'teams_update', players: state.teams_players, team_count: state.team_count });
      });
      const sv = document.createElement('span');
      sv.className = 'weight-val';
      sv.textContent = String(p.score);
      const plus = document.createElement('button');
      plus.type = 'button';
      plus.className = 'mini-btn';
      plus.textContent = '+';
      plus.addEventListener('click', () => {
        p.score = Math.min(10, p.score + 1);
        renderTeamsPlayers();
        sendWs({ type: 'teams_update', players: state.teams_players, team_count: state.team_count });
      });
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'mini-btn';
      del.textContent = '×';
      del.addEventListener('click', () => {
        if (state.teams_players.length <= 2) return;
        state.teams_players.splice(idx, 1);
        renderTeamsPlayers();
        sendWs({ type: 'teams_update', players: state.teams_players, team_count: state.team_count });
      });
      ctrls.append(minus, sv, plus, del);
      row.append(lbl, ctrls);
      teamsPlayersList.appendChild(row);
    });
  }

  function renderTeamsResult() {
    teamsResultCards.innerHTML = '';
    const res = state.teams_result;
    if (!res || !Array.isArray(res.teams)) {
      teamsSpreadMeta.textContent = '매칭 버튼을 눌러 팀을 구성하세요.';
      btnCopyTeams.hidden = true;
      return;
    }
    teamsSpreadMeta.textContent = `${res.mode === 'balanced' ? '최적 밸런스 매칭' : '랜덤 셔플'} · 팀 합계 편차 ${res.spread}점`;
    btnCopyTeams.hidden = false;
    res.teams.forEach((team) => {
      const card = document.createElement('div');
      card.className = 'team-card';
      const head = document.createElement('div');
      head.className = 'team-card-head';
      head.innerHTML = `<span class="team-name"></span><span class="team-total"></span>`;
      head.querySelector('.team-name').textContent = team.name;
      head.querySelector('.team-total').textContent = `${team.total}점`;
      card.appendChild(head);
      team.members.forEach((m) => {
        const mr = document.createElement('div');
        mr.className = 'team-member-row';
        mr.innerHTML = `<span></span><span class="team-member-score"></span>`;
        mr.children[0].textContent = m.name;
        mr.children[1].textContent = `${m.score}점`;
        card.appendChild(mr);
      });
      teamsResultCards.appendChild(card);
    });
  }

  async function solveTeamsAction(mode) {
    if (sendWs({ type: 'teams_solve', players: state.teams_players, team_count: state.team_count, mode })) return;
    try {
      const res = await fetch('./api/teams/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ players: state.teams_players, team_count: state.team_count, mode }),
      });
      if (!res.ok) return;
      state.teams_result = await res.json();
      renderTeamsResult();
      const summary = state.teams_result.teams.map((t) => `${t.name}(${t.total})`).join(' vs ');
      pushLocalHistory('팀밸런스', `${summary} · 편차 ${state.teams_result.spread}`);
    } catch (_e) {}
  }

  btnTeamAdd.addEventListener('click', () => {
    const name = teamPlayerName.value.trim();
    if (!name) return;
    if (state.teams_players.length >= 20) return showToast('최대 20명까지 가능합니다.');
    state.teams_players.push({ name: name.slice(0, 24), score: Number(teamPlayerTier.value) || 5 });
    teamPlayerName.value = '';
    renderTeamsPlayers();
    sendWs({ type: 'teams_update', players: state.teams_players, team_count: state.team_count });
  });
  teamPlayerName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); btnTeamAdd.click(); } });
  teamCountBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.team_count = Number(btn.dataset.teamCount) || 2;
      renderTeamsPlayers();
      sendWs({ type: 'teams_update', players: state.teams_players, team_count: state.team_count });
    });
  });
  btnTeamsLolPreset.addEventListener('click', () => {
    state.teams_players = JSON.parse(JSON.stringify(LOL_SAMPLE_PLAYERS));
    state.team_count = 2;
    renderTeamsPlayers();
    sendWs({ type: 'teams_update', players: state.teams_players, team_count: state.team_count });
    showToast('LoL 5v5 샘플 10명을 불러왔습니다.');
  });
  btnSolveBalanced.addEventListener('click', () => solveTeamsAction('balanced'));
  btnSolveRandom.addEventListener('click', () => solveTeamsAction('random'));
  btnCopyTeams.addEventListener('click', () => {
    if (!state.teams_result) return;
    const lines = state.teams_result.teams.map(
      (t) => `[${t.name} · ${t.total}점] ${t.members.map((m) => `${m.name}(${m.score})`).join(', ')}`
    );
    lines.push(`편차: ${state.teams_result.spread}점`);
    copyText(lines.join('\n'), '팀 구성 결과를 복사했습니다.');
  });

  // =========================================================================
  // TAB 4: Live Poll
  // =========================================================================
  function renderPoll() {
    const poll = state.poll;
    pollQuestionText.textContent = poll.question;
    const total = poll.options.reduce((s, o) => s + o.votes.length, 0);
    pollTotalMeta.textContent = `총 ${total}표`;
    pollOptionsList.innerHTML = '';

    poll.options.forEach((opt) => {
      const count = opt.votes.length;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      const voted = opt.votes.includes(clientId);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `poll-opt-btn${voted ? ' is-voted' : ''}`;
      const bar = document.createElement('div');
      bar.className = 'poll-opt-bar';
      bar.style.width = `${pct}%`;
      const lbl = document.createElement('span');
      lbl.className = 'poll-opt-label';
      lbl.textContent = `${voted ? '✓ ' : ''}${opt.label}`;
      const meta = document.createElement('span');
      meta.className = 'poll-opt-meta';
      meta.textContent = `${count}표 · ${pct}%`;
      btn.append(bar, lbl, meta);

      btn.addEventListener('click', () => {
        if (sendWs({ type: 'poll_vote', option_id: opt.id })) return;
        poll.options.forEach((o) => {
          if (o.id !== opt.id) o.votes = o.votes.filter((v) => v !== clientId);
        });
        if (opt.votes.includes(clientId)) opt.votes = opt.votes.filter((v) => v !== clientId);
        else opt.votes.push(clientId);
        renderPoll();
      });
      pollOptionsList.appendChild(btn);
    });
  }

  btnPollEditToggle.addEventListener('click', () => {
    const opening = pollEditor.hidden;
    if (opening) {
      pollQuestionInput.value = state.poll.question;
      pollOptionsInput.value = state.poll.options.map((o) => o.label).join('\n');
    }
    pollEditor.hidden = !opening;
  });

  btnPollApply.addEventListener('click', () => {
    const q = pollQuestionInput.value.trim() || '오늘 뭐 할까요?';
    const opts = pollOptionsInput.value.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 10);
    if (opts.length < 2) return showToast('선택지를 최소 2개 이상 입력하세요.');
    const nextPoll = {
      question: q,
      options: opts.map((label, i) => ({ id: `o${i + 1}-${Date.now()}`, label, votes: [] })),
    };
    state.poll = nextPoll;
    pollEditor.hidden = true;
    renderPoll();
    sendWs({ type: 'poll_update', poll: nextPoll });
  });

  function renderHistory() {
    historyList.innerHTML = '';
    if (!state.history || state.history.length === 0) {
      historyEmpty.hidden = false;
      return;
    }
    historyEmpty.hidden = true;
    state.history.slice(0, 5).forEach((entry) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'history-chip';
      chip.textContent = `[${entry.time}] ${entry.kind}: ${entry.summary}`;
      chip.addEventListener('click', () => copyText(`${entry.kind}: ${entry.summary}`, '결과를 복사했습니다.'));
      historyList.appendChild(chip);
    });
  }

  function renderAll() {
    setTab(state.tab, false);
    renderWheelItems();
    drawWheel();
    renderLadder();
    renderTeamsPlayers();
    renderTeamsResult();
    renderPoll();
    renderHistory();
  }

  // Boot
  renderAll();
  generateNewLadder();

  const params = new URLSearchParams(window.location.search);
  const autoRoom = params.get('room');
  if (autoRoom && /^[A-Za-z0-9]{6}$/.test(autoRoom)) {
    connectRoom(autoRoom);
  }
})();
