(() => {
  'use strict';

  const META = {
    reaction: { title: '반응 속도 테스트', desc: '화면이 초록색으로 바뀌는 순간 클릭하세요. (5라운드 평균)', unit: 'ms', lower: true },
    aim: { title: '에임 트레이너', desc: '나타나는 과녁 25개를 빠르고 정확하게 클릭하세요.', unit: 'ms', lower: true },
    sequence: { title: '순서 기억력', desc: '반짝이는 3×3 타일 순서를 그대로 따라 누르세요.', unit: '단계', lower: false },
    number: { title: '숫자 기억력', desc: '잠깐 표시되는 숫자를 외워 정확히 입력하세요.', unit: '자리', lower: false },
    chimp: { title: '침팬지 테스트', desc: '1을 누르면 나머지가 숨겨집니다. 순서대로 모두 찾으세요.', unit: '개', lower: false },
  };
  const PB_KEY = 'reflexlab-pbs';

  const themeBtn = document.getElementById('theme-toggle-btn');
  const themeLabel = document.getElementById('theme-label');
  const modeBtns = document.querySelectorAll('[data-mode]');
  const arenaTitle = document.getElementById('arena-title');
  const arenaDesc = document.getElementById('arena-desc');
  const arenaStatus = document.getElementById('arena-status');
  const arenaStage = document.getElementById('arena-stage');
  const submitBar = document.getElementById('submit-bar');
  const submitSummary = document.getElementById('submit-summary');
  const submitNick = document.getElementById('submit-nick');
  const btnSubmitScore = document.getElementById('btn-submit-score');
  const btnShare = document.getElementById('btn-share-profile');
  const radarCanvas = document.getElementById('radar-canvas');
  const radarCtx = radarCanvas.getContext('2d');
  const overallTierEl = document.getElementById('overall-tier');
  const pbListEl = document.getElementById('pb-list');
  const lbModeLabel = document.getElementById('lb-mode-label');
  const lbListEl = document.getElementById('leaderboard-list');
  const toastEl = document.getElementById('toast-banner');

  let mode = 'reaction';
  let pendingScore = null;
  let lbData = { reaction: [], aim: [], sequence: [], number: [], chimp: [] };
  let pbs = loadPbs();
  let toastTimer = null;
  let runTimer = null;
  let audioCtx = null;

  function loadPbs() { try { return JSON.parse(localStorage.getItem(PB_KEY) || '{}'); } catch (_e) { return {}; } }
  function savePbs() { try { localStorage.setItem(PB_KEY, JSON.stringify(pbs)); } catch (_e) {} }
  function showToast(m) { toastEl.textContent = m; toastEl.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2400); }

  function playTone(freq, dur = 0.14) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator(); const g = audioCtx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      g.gain.setValueAtTime(0.08, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + dur + 0.02);
    } catch (_e) {}
  }

  function syncThemeUI(t) {
    document.documentElement.setAttribute('data-theme', t);
    themeBtn.setAttribute('aria-checked', t === 'dark' ? 'true' : 'false');
    themeLabel.textContent = t === 'dark' ? '다크' : '라이트';
    drawRadar();
  }
  syncThemeUI(document.documentElement.getAttribute('data-theme') || 'light');
  themeBtn.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('portal-theme', next); } catch (_e) {}
    syncThemeUI(next);
  });
  window.addEventListener('storage', (e) => {
    if (e.key === 'portal-theme' && (e.newValue === 'light' || e.newValue === 'dark')) syncThemeUI(e.newValue);
  });

  function scoreToNorm(m, v) {
    if (v == null) return 0;
    if (m === 'reaction') return Math.max(0.08, Math.min(1, (450 - v) / 290));
    if (m === 'aim') return Math.max(0.08, Math.min(1, (900 - v) / 600));
    if (m === 'sequence') return Math.max(0.08, Math.min(1, v / 14));
    if (m === 'number') return Math.max(0.08, Math.min(1, (v - 2) / 10));
    if (m === 'chimp') return Math.max(0.08, Math.min(1, (v - 3) / 11));
    return 0;
  }

  function getTier(avgNorm) {
    if (avgNorm <= 0) return '측정 대기';
    if (avgNorm >= 0.88) return '챌린저';
    if (avgNorm >= 0.74) return '다이아몬드';
    if (avgNorm >= 0.60) return '플래티넘';
    if (avgNorm >= 0.46) return '골드';
    if (avgNorm >= 0.30) return '실버';
    return '브론즈';
  }

  function recordResult(m, val) {
    const prev = pbs[m];
    const isBetter = prev == null || (META[m].lower ? val < prev : val > prev);
    if (isBetter) { pbs[m] = val; savePbs(); }
    pendingScore = { mode: m, value: val };
    submitSummary.textContent = `이번 기록: ${val}${META[m].unit}${isBetter ? ' (신기록!)' : ''}`;
    submitBar.hidden = false;
    updateStatus();
    renderProfile();
  }

  function updateStatus() {
    const pb = pbs[mode];
    arenaStatus.textContent = pb != null ? `최고 기록: ${pb}${META[mode].unit}` : '최고 기록: —';
  }

  function clearArena() {
    clearTimeout(runTimer);
    arenaStage.className = 'arena-stage';
    arenaStage.onclick = null;
    arenaStage.innerHTML = '';
  }

  // ===== Test 1: Reaction =====
  function setupReaction() {
    clearArena();
    let rounds = [];
    let phase = 'idle'; // idle, wait, go, early
    let goAt = 0;

    function showPrompt(title, sub, cls = '') {
      arenaStage.className = `arena-stage ${cls}`;
      arenaStage.innerHTML = `<div class="arena-big-title">${title}</div><p class="arena-sub">${sub}</p>`;
    }

    showPrompt('클릭하여 시작', '초록색으로 변하면 즉시 클릭하세요 (총 5회)');
    arenaStage.onclick = () => {
      if (phase === 'idle' || phase === 'done') {
        rounds = [];
        nextRound();
      } else if (phase === 'wait') {
        clearTimeout(runTimer);
        phase = 'early';
        showPrompt('너무 빨랐습니다!', '클릭해서 다시 시도하세요');
      } else if (phase === 'early') {
        nextRound();
      } else if (phase === 'go') {
        const dt = Math.round((performance.now() - goAt) * 10) / 10;
        rounds.push(dt);
        if (rounds.length >= 5) {
          const avg = Math.round((rounds.reduce((a, b) => a + b, 0) / rounds.length) * 10) / 10;
          phase = 'done';
          showPrompt(`${avg} ms`, `5회 기록: ${rounds.join(' · ')} ms · 다시 하려면 클릭`);
          recordResult('reaction', avg);
        } else {
          phase = 'early';
          showPrompt(`${dt} ms`, `${rounds.length}/5 완료 · 다음 라운드는 클릭`);
        }
      }
    };

    function nextRound() {
      phase = 'wait';
      showPrompt('기다리세요...', `라운드 ${rounds.length + 1} / 5`, 'is-wait');
      const delay = 1400 + Math.random() * 2600;
      runTimer = setTimeout(() => {
        phase = 'go';
        goAt = performance.now();
        showPrompt('지금 클릭!', '', 'is-go');
      }, delay);
    }
  }

  // ===== Test 2: Aim Trainer =====
  function setupAim() {
    clearArena();
    const TOTAL = 25;
    let hits = 0, misses = 0, startAt = 0;

    arenaStage.innerHTML = `<div class="arena-big-title">에임 트레이너</div><p class="arena-sub">과녁 ${TOTAL}개를 최대한 빠르게 맞추세요</p><button type="button" class="accent-btn" id="aim-start">시작하기</button>`;
    document.getElementById('aim-start').onclick = () => {
      hits = 0; misses = 0; startAt = performance.now();
      arenaStage.innerHTML = '';
      arenaStage.onclick = (e) => { if (e.target === arenaStage) misses++; };
      spawnTarget();
    };

    function spawnTarget() {
      const prev = arenaStage.querySelector('.aim-target');
      if (prev) prev.remove();
      const t = document.createElement('button');
      t.type = 'button'; t.className = 'aim-target';
      t.style.left = `${10 + Math.random() * 80}%`;
      t.style.top = `${16 + Math.random() * 68}%`;
      t.setAttribute('aria-label', '과녁');
      t.onclick = (e) => {
        e.stopPropagation();
        playTone(680, 0.05);
        hits++;
        if (hits >= TOTAL) {
          const avg = Math.round(((performance.now() - startAt) / TOTAL) * 10) / 10;
          const acc = Math.round((hits / (hits + misses)) * 100);
          clearArena();
          arenaStage.innerHTML = `<div class="arena-big-title">${avg} ms / 과녁</div><p class="arena-sub">정확도 ${acc}%</p><button type="button" class="accent-btn" id="aim-retry">다시 하기</button>`;
          document.getElementById('aim-retry').onclick = setupAim;
          recordResult('aim', avg);
        } else {
          spawnTarget();
        }
      };
      arenaStage.appendChild(t);
    }
  }

  // ===== Test 3: Sequence Memory =====
  function setupSequence() {
    clearArena();
    let seq = [], userIdx = 0, locked = true;
    const freqs = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0];

    const info = document.createElement('p');
    info.className = 'arena-sub';
    info.textContent = '시작 버튼을 누르면 순서가 반짝입니다.';
    const grid = document.createElement('div');
    grid.className = 'seq-grid';
    const pads = [];
    for (let i = 0; i < 9; i++) {
      const p = document.createElement('button');
      p.type = 'button'; p.className = 'seq-pad';
      p.onclick = () => {
        if (locked) return;
        flashPad(i, 180);
        if (i === seq[userIdx]) {
          userIdx++;
          if (userIdx >= seq.length) {
            locked = true;
            runTimer = setTimeout(nextLevel, 520);
          }
        } else {
          const score = Math.max(1, seq.length - 1);
          clearArena();
          arenaStage.innerHTML = `<div class="arena-big-title">${score} 단계</div><p class="arena-sub">순서가 틀렸습니다.</p><button type="button" class="accent-btn" id="seq-retry">다시 하기</button>`;
          document.getElementById('seq-retry').onclick = setupSequence;
          recordResult('sequence', score);
        }
      };
      pads.push(p); grid.appendChild(p);
    }
    const startBtn = document.createElement('button');
    startBtn.type = 'button'; startBtn.className = 'accent-btn'; startBtn.textContent = '시작하기';
    startBtn.onclick = () => { startBtn.hidden = true; seq = []; nextLevel(); };
    arenaStage.append(info, grid, startBtn);

    function flashPad(i, ms) {
      playTone(freqs[i], 0.16);
      pads[i].classList.add('is-lit');
      setTimeout(() => pads[i].classList.remove('is-lit'), ms);
    }
    function nextLevel() {
      seq.push(Math.floor(Math.random() * 9));
      userIdx = 0; locked = true;
      info.textContent = `레벨 ${seq.length} · 잘 보세요...`;
      seq.forEach((padIdx, step) => {
        runTimer = setTimeout(() => {
          flashPad(padIdx, 300);
          if (step === seq.length - 1) {
            setTimeout(() => { locked = false; info.textContent = `레벨 ${seq.length} · 따라 누르세요`; }, 400);
          }
        }, 480 * (step + 1));
      });
    }
  }

  // ===== Test 4: Number Memory =====
  function setupNumber() {
    clearArena();
    let level = 3;
    let target = '';

    function showLevel() {
      clearArena();
      target = Array.from({ length: level }, (_, i) => (i === 0 ? 1 + Math.floor(Math.random() * 9) : Math.floor(Math.random() * 10))).join('');
      arenaStage.innerHTML = `<div class="arena-big-title">${target}</div><p class="arena-sub">${level}자리 숫자를 기억하세요</p>`;
      runTimer = setTimeout(() => {
        arenaStage.innerHTML = `<p class="arena-sub">방금 본 ${level}자리 숫자를 입력하세요</p><form id="num-form" style="display:flex;flex-direction:column;align-items:center;gap:12px;"><input id="num-in" class="num-input" inputmode="numeric" autocomplete="off" autofocus><button type="submit" class="accent-btn">확인</button></form>`;
        const input = document.getElementById('num-in');
        input.focus();
        document.getElementById('num-form').onsubmit = (e) => {
          e.preventDefault();
          if (input.value.trim() === target) {
            level++;
            showLevel();
          } else {
            const best = Math.max(3, level - 1);
            clearArena();
            arenaStage.innerHTML = `<div class="arena-big-title">${best} 자리</div><p class="arena-sub">정답: ${target} / 입력: ${input.value.trim() || '없음'}</p><button type="button" class="accent-btn" id="num-retry">다시 하기</button>`;
            document.getElementById('num-retry').onclick = setupNumber;
            recordResult('number', best);
          }
        };
      }, 900 + level * 260);
    }

    arenaStage.innerHTML = `<div class="arena-big-title">숫자 기억력</div><p class="arena-sub">3자리부터 점점 길어지는 숫자를 외우세요</p><button type="button" class="accent-btn" id="num-start">시작하기</button>`;
    document.getElementById('num-start').onclick = showLevel;
  }

  // ===== Test 5: Chimp Test =====
  function setupChimp() {
    clearArena();
    let count = 4, strikes = 0, nextExpected = 1, hide = false;

    function startRound() {
      clearArena();
      nextExpected = 1; hide = false;
      const cells = Array(32).fill(0);
      const idxs = Array.from({ length: 32 }, (_, i) => i).sort(() => Math.random() - 0.5).slice(0, count);
      idxs.forEach((pos, k) => { cells[pos] = k + 1; });

      const info = document.createElement('p');
      info.className = 'arena-sub';
      info.textContent = `숫자 ${count}개 · 기회 ${3 - strikes}/3`;
      const grid = document.createElement('div');
      grid.className = 'chimp-grid';

      cells.forEach((num) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `chimp-cell${num > 0 ? ' is-active' : ''}`;
        btn.textContent = num > 0 ? String(num) : '';
        if (num > 0) {
          btn.onclick = () => {
            if (num === nextExpected) {
              btn.className = 'chimp-cell'; btn.textContent = ''; btn.disabled = true;
              if (num === 1) {
                hide = true;
                grid.querySelectorAll('.chimp-cell.is-active').forEach((el) => el.classList.add('is-hidden'));
              }
              nextExpected++;
              if (nextExpected > count) { count++; startRound(); }
            } else {
              strikes++;
              if (strikes >= 3) {
                clearArena();
                arenaStage.innerHTML = `<div class="arena-big-title">${count} 개</div><p class="arena-sub">도전 종료!</p><button type="button" class="accent-btn" id="chimp-retry">다시 하기</button>`;
                document.getElementById('chimp-retry').onclick = setupChimp;
                recordResult('chimp', Math.max(4, count));
              } else {
                startRound();
              }
            }
          };
        } else { btn.disabled = true; }
        grid.appendChild(btn);
      });
      arenaStage.append(info, grid);
    }

    arenaStage.innerHTML = `<div class="arena-big-title">침팬지 테스트</div><p class="arena-sub">1을 누르는 순간 나머지 숫자가 가려집니다</p><button type="button" class="accent-btn" id="chimp-start">시작하기</button>`;
    document.getElementById('chimp-start').onclick = startRound;
  }

  // Radar & Leaderboard
  function drawRadar() {
    const w = radarCanvas.width, h = radarCanvas.height;
    const cx = w / 2, cy = h / 2 + 6, r = 96;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    radarCtx.clearRect(0, 0, w, h);

    const keys = ['reaction', 'aim', 'sequence', 'number', 'chimp'];
    const labels = ['반응속도', '에임', '순서기억', '숫자기억', '침팬지'];
    const n = keys.length;

    // Web rings
    radarCtx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)';
    radarCtx.lineWidth = 1;
    for (let ring = 1; ring <= 4; ring++) {
      radarCtx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
        const rr = (r * ring) / 4;
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (i === 0) radarCtx.moveTo(x, y); else radarCtx.lineTo(x, y);
      }
      radarCtx.closePath(); radarCtx.stroke();
    }

    // Labels & spokes
    radarCtx.font = '600 12px Pretendard, sans-serif';
    radarCtx.fillStyle = isDark ? '#b4b6be' : '#515154';
    radarCtx.textAlign = 'center'; radarCtx.textBaseline = 'middle';
    keys.forEach((k, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      radarCtx.beginPath(); radarCtx.moveTo(cx, cy);
      radarCtx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); radarCtx.stroke();
      radarCtx.fillText(labels[i], cx + Math.cos(a) * (r + 22), cy + Math.sin(a) * (r + 22));
    });

    // Data polygon
    const norms = keys.map((k) => scoreToNorm(k, pbs[k]));
    radarCtx.beginPath();
    norms.forEach((v, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n;
      const x = cx + Math.cos(a) * (r * v), y = cy + Math.sin(a) * (r * v);
      if (i === 0) radarCtx.moveTo(x, y); else radarCtx.lineTo(x, y);
    });
    radarCtx.closePath();
    radarCtx.fillStyle = isDark ? 'rgba(34, 211, 238, 0.24)' : 'rgba(6, 182, 212, 0.22)';
    radarCtx.strokeStyle = isDark ? '#22d3ee' : '#0891b2';
    radarCtx.lineWidth = 2;
    radarCtx.fill(); radarCtx.stroke();
  }

  function renderProfile() {
    const keys = ['reaction', 'aim', 'sequence', 'number', 'chimp'];
    const measured = keys.filter((k) => pbs[k] != null);
    const avgNorm = measured.length ? measured.reduce((s, k) => s + scoreToNorm(k, pbs[k]), 0) / measured.length : 0;
    overallTierEl.textContent = getTier(avgNorm);
    pbListEl.innerHTML = keys.map((k) => `<div class="pb-row"><span>${META[k].title.replace(' 테스트', '')}</span><span>${pbs[k] != null ? `${pbs[k]}${META[k].unit}` : '—'}</span></div>`).join('');
    drawRadar();
  }

  function renderLeaderboard() {
    lbModeLabel.textContent = `${META[mode].title} · ${META[mode].unit}`;
    const list = lbData[mode] || [];
    if (!list.length) {
      lbListEl.innerHTML = '<p class="section-meta" style="text-align:center;padding:24px 0;">아직 등록된 기록이 없습니다. 첫 번째 랭커가 되어보세요!</p>';
      return;
    }
    lbListEl.innerHTML = '';
    list.forEach((row, idx) => {
      const el = document.createElement('div');
      el.className = 'lb-row';
      el.innerHTML = `<span class="lb-rank">${idx + 1}</span><span></span><span class="lb-val">${row.value}${META[mode].unit}</span><span class="lb-date">${row.date || ''}</span>`;
      el.children[1].textContent = row.nickname;
      lbListEl.appendChild(el);
    });
  }

  async function loadLeaderboard() {
    try {
      const res = await fetch('./api/leaderboard');
      if (!res.ok) return;
      const d = await res.json();
      if (d.modes) { lbData = d.modes; renderLeaderboard(); }
    } catch (_e) {}
  }

  btnSubmitScore.addEventListener('click', async () => {
    if (!pendingScore) return;
    const nick = submitNick.value.trim();
    if (!nick) return showToast('닉네임을 입력해 주세요.');
    try {
      const res = await fetch('./api/scores', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: pendingScore.mode, nickname: nick, value: pendingScore.value }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(d.detail || '등록에 실패했습니다.');
      try { localStorage.setItem('reflexlab-nick', nick); } catch (_e) {}
      if (d.modes) lbData = d.modes;
      submitBar.hidden = true;
      pendingScore = null;
      renderLeaderboard();
      showToast(d.rank ? `${d.rank}위로 랭킹에 등록되었습니다!` : '랭킹에 등록되었습니다.');
    } catch (_e) { showToast('서버 연결 오류가 발생했습니다.'); }
  });

  btnShare.addEventListener('click', async () => {
    const text = [
      `[ReflexLab · 내 피지컬 기록] (${overallTierEl.textContent})`,
      ...Object.keys(META).map((k) => `- ${META[k].title.replace(' 테스트', '')}: ${pbs[k] != null ? `${pbs[k]}${META[k].unit}` : '미측정'}`),
      'https://yeardayhour.duckdns.org/reflex/',
    ].join('\n');
    try { await navigator.clipboard.writeText(text); } catch (_e) {}
    showToast('카톡 공유용 기록 텍스트를 복사했습니다.');
  });

  function switchMode(next) {
    mode = next;
    submitBar.hidden = true;
    pendingScore = null;
    modeBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
    arenaTitle.textContent = META[mode].title;
    arenaDesc.textContent = META[mode].desc;
    updateStatus();
    renderLeaderboard();
    if (mode === 'reaction') setupReaction();
    else if (mode === 'aim') setupAim();
    else if (mode === 'sequence') setupSequence();
    else if (mode === 'number') setupNumber();
    else if (mode === 'chimp') setupChimp();
  }
  modeBtns.forEach((b) => b.addEventListener('click', () => switchMode(b.dataset.mode)));

  try { const n = localStorage.getItem('reflexlab-nick'); if (n) submitNick.value = n; } catch (_e) {}
  renderProfile();
  switchMode('reaction');
  loadLeaderboard();
})();
