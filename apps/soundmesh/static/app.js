(() => {
  'use strict';

  const ROWS = 12;
  const STEPS = 16;

  const SCALES = {
    citypop: { names: ['E5', 'D5', 'B4', 'A4', 'G#4', 'F#4', 'E4', 'C#4'], freqs: [659.25, 587.33, 493.88, 440.0, 415.3, 369.99, 329.63, 277.18] },
    pentatonic: { names: ['A5', 'G5', 'E5', 'D5', 'C5', 'A4', 'G4', 'E4'], freqs: [880.0, 783.99, 659.25, 587.33, 523.25, 440.0, 392.0, 329.63] },
    lofi_minor: { names: ['G5', 'F5', 'Eb5', 'D5', 'C5', 'Bb4', 'G4', 'F4'], freqs: [783.99, 698.46, 622.25, 587.33, 523.25, 466.16, 392.0, 349.23] },
    chiptune: { names: ['C6', 'A5', 'G5', 'E5', 'D5', 'C5', 'G4', 'C4'], freqs: [1046.5, 880.0, 783.99, 659.25, 587.33, 523.25, 392.0, 261.63] },
  };
  const DRUM_NAMES = ['Hi-Hat', 'Clap', 'Snare', 'Kick'];

  // DOM
  const themeBtn = document.getElementById('theme-toggle-btn');
  const themeLabel = document.getElementById('theme-label');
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

  const btnPlay = document.getElementById('btn-play');
  const btnWav = document.getElementById('btn-wav');
  const btnClear = document.getElementById('btn-clear');
  const ctrlBpm = document.getElementById('ctrl-bpm');
  const ctrlSwing = document.getElementById('ctrl-swing');
  const ctrlCutoff = document.getElementById('ctrl-cutoff');
  const ctrlEcho = document.getElementById('ctrl-echo');
  const ctrlScale = document.getElementById('ctrl-scale');
  const valBpm = document.getElementById('val-bpm');
  const valSwing = document.getElementById('val-swing');
  const valCutoff = document.getElementById('val-cutoff');
  const valEcho = document.getElementById('val-echo');
  const gridEl = document.getElementById('sequencer-grid');
  const scopeCanvas = document.getElementById('scope-canvas');
  const scopeCtx = scopeCanvas.getContext('2d');
  const toastEl = document.getElementById('toast-banner');

  // State
  let clientId = '';
  try {
    clientId = localStorage.getItem('soundmesh-cid') || `s-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    localStorage.setItem('soundmesh-cid', clientId);
  } catch (_e) { clientId = `s-${Date.now()}`; }
  let myNick = '뮤지션';
  let roomCode = null;
  let ws = null;
  let toastTimer = null;

  let state = {
    bpm: 114, swing: 14, scale: 'citypop', cutoff: 3400, echo: 0.34,
    grid: Array.from({ length: ROWS }, () => Array(STEPS).fill(false)),
    participants: [],
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2400);
  }

  function syncThemeUI(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    themeBtn.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
    themeLabel.textContent = theme === 'dark' ? '다크' : '라이트';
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

  // Procedural WebAudio Engine
  let audioCtx = null;
  let masterFilter = null;
  let delayNode = null;
  let delayFb = null;
  let delayWet = null;
  let analyser = null;
  let noiseBuffer = null;

  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      masterFilter = audioCtx.createBiquadFilter();
      masterFilter.type = 'lowpass';
      masterFilter.frequency.value = state.cutoff;

      delayNode = audioCtx.createDelay(1.0);
      delayNode.delayTime.value = (60 / state.bpm) * 0.75;
      delayFb = audioCtx.createGain();
      delayFb.gain.value = 0.35;
      delayWet = audioCtx.createGain();
      delayWet.gain.value = state.echo;

      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;

      masterFilter.connect(analyser);
      masterFilter.connect(delayNode);
      delayNode.connect(delayFb);
      delayFb.connect(delayNode);
      delayNode.connect(delayWet);
      delayWet.connect(analyser);
      analyser.connect(audioCtx.destination);

      noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.5, audioCtx.sampleRate);
      const d = noiseBuffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  }

  function createNoiseBuf(ctx) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function triggerRow(ctx, dest, nBuf, row, time, scaleKey) {
    if (row === 11) {
      // 808 Kick
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(38, time + 0.16);
      gain.gain.setValueAtTime(0.75, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.32);
      osc.connect(gain); gain.connect(dest);
      osc.start(time); osc.stop(time + 0.34);
    } else if (row === 10) {
      // Snare
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.4, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
      src.connect(bp); bp.connect(g); g.connect(dest);
      src.start(time); src.stop(time + 0.18);
    } else if (row === 9) {
      // Clap
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, time);
      g.gain.linearRampToValueAtTime(0.32, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
      src.connect(bp); bp.connect(g); g.connect(dest);
      src.start(time); src.stop(time + 0.13);
    } else if (row === 8) {
      // Hi-hat
      const src = ctx.createBufferSource();
      src.buffer = nBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 7200;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
      src.connect(hp); hp.connect(g); g.connect(dest);
      src.start(time); src.stop(time + 0.06);
    } else {
      // Warm detuned synth note
      const scale = SCALES[scaleKey] || SCALES.citypop;
      const freq = scale.freqs[row] || 440;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = scaleKey === 'chiptune' ? 'square' : 'triangle';
      osc2.type = scaleKey === 'chiptune' ? 'square' : 'sawtooth';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 1.004, time);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, time);
      g.gain.linearRampToValueAtTime(scaleKey === 'chiptune' ? 0.09 : 0.11, time + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
      osc1.connect(g); osc2.connect(g); g.connect(dest);
      osc1.start(time); osc2.start(time);
      osc1.stop(time + 0.26); osc2.stop(time + 0.26);
    }
  }

  function applyAudioParams() {
    if (!audioCtx) return;
    masterFilter.frequency.setTargetAtTime(state.cutoff, audioCtx.currentTime, 0.04);
    delayWet.gain.setTargetAtTime(state.echo, audioCtx.currentTime, 0.04);
    delayNode.delayTime.setTargetAtTime((60 / state.bpm) * 0.75, audioCtx.currentTime, 0.05);
  }

  // Sequencer Scheduler
  let isPlaying = false;
  let currentStep = 0;
  let nextNoteTime = 0;
  let schedTimer = null;
  let lastVisualStep = -1;

  function scheduleStep(step, time) {
    for (let r = 0; r < ROWS; r++) {
      if (state.grid[r][step]) {
        triggerRow(audioCtx, masterFilter, noiseBuffer, r, time, state.scale);
      }
    }
    const delayMs = Math.max(0, (time - audioCtx.currentTime) * 1000);
    setTimeout(() => {
      if (isPlaying) highlightPlayhead(step);
    }, delayMs);
  }

  function scheduler() {
    while (nextNoteTime < audioCtx.currentTime + 0.12) {
      scheduleStep(currentStep, nextNoteTime);
      const stepDur = (60.0 / state.bpm) / 4.0;
      const swingAmt = (state.swing / 100) * stepDur;
      nextNoteTime += (currentStep % 2 === 0) ? (stepDur + swingAmt) : (stepDur - swingAmt);
      currentStep = (currentStep + 1) % STEPS;
    }
    schedTimer = setTimeout(scheduler, 25);
  }

  function togglePlay() {
    ensureAudio();
    if (!isPlaying) {
      isPlaying = true;
      currentStep = 0;
      nextNoteTime = audioCtx.currentTime + 0.04;
      btnPlay.textContent = '■ 정지';
      scheduler();
    } else {
      isPlaying = false;
      clearTimeout(schedTimer);
      highlightPlayhead(-1);
      btnPlay.textContent = '▶ 재생';
    }
  }
  btnPlay.addEventListener('click', togglePlay);
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  });

  // Oscilloscope draw loop
  const scopeBuf = new Uint8Array(512);
  function drawScope() {
    requestAnimationFrame(drawScope);
    const w = scopeCanvas.width;
    const h = scopeCanvas.height;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    scopeCtx.fillStyle = isDark ? '#10141c' : '#f9f9fb';
    scopeCtx.fillRect(0, 0, w, h);
    scopeCtx.strokeStyle = isDark ? '#f472b6' : '#ec4899';
    scopeCtx.lineWidth = 2;
    scopeCtx.beginPath();
    if (analyser && isPlaying) {
      analyser.getByteTimeDomainData(scopeBuf);
      for (let i = 0; i < scopeBuf.length; i++) {
        const x = (i / (scopeBuf.length - 1)) * w;
        const y = (scopeBuf[i] / 255) * h;
        if (i === 0) scopeCtx.moveTo(x, y); else scopeCtx.lineTo(x, y);
      }
    } else {
      scopeCtx.moveTo(0, h / 2);
      scopeCtx.lineTo(w, h / 2);
    }
    scopeCtx.stroke();
  }
  requestAnimationFrame(drawScope);

  // Offline 4-bar WAV Export
  function encodeWav(buffer) {
    const numCh = buffer.numberOfChannels;
    const len = buffer.length * numCh * 2;
    const ab = new ArrayBuffer(44 + len);
    const view = new DataView(ab);
    const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF'); view.setUint32(4, 36 + len, true); writeStr(8, 'WAVE');
    writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, numCh, true); view.setUint32(24, buffer.sampleRate, true);
    view.setUint32(28, buffer.sampleRate * numCh * 2, true); view.setUint16(32, numCh * 2, true);
    view.setUint16(34, 16, true); writeStr(36, 'data'); view.setUint32(40, len, true);
    let offset = 44;
    for (let i = 0; i < buffer.length; i++) {
      for (let ch = 0; ch < numCh; ch++) {
        const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  btnWav.addEventListener('click', async () => {
    try {
      btnWav.disabled = true;
      btnWav.textContent = '렌더링 중...';
      const stepDur = (60 / state.bpm) / 4;
      const totalDur = stepDur * STEPS * 4 + 0.6;
      const sr = 44100;
      const off = new OfflineAudioContext(2, Math.ceil(totalDur * sr), sr);
      const flt = off.createBiquadFilter();
      flt.type = 'lowpass'; flt.frequency.value = state.cutoff;
      const dly = off.createDelay(1.0); dly.delayTime.value = (60 / state.bpm) * 0.75;
      const fb = off.createGain(); fb.gain.value = 0.35;
      const wet = off.createGain(); wet.gain.value = state.echo;
      flt.connect(off.destination);
      flt.connect(dly); dly.connect(fb); fb.connect(dly); dly.connect(wet); wet.connect(off.destination);
      const nBuf = createNoiseBuf(off);
      let t = 0.05;
      for (let bar = 0; bar < 4; bar++) {
        for (let s = 0; s < STEPS; s++) {
          for (let r = 0; r < ROWS; r++) {
            if (state.grid[r][s]) triggerRow(off, flt, nBuf, r, t, state.scale);
          }
          const sw = (state.swing / 100) * stepDur;
          t += (s % 2 === 0) ? (stepDur + sw) : (stepDur - sw);
        }
      }
      const rendered = await off.startRendering();
      const blob = encodeWav(rendered);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `soundmesh-${state.scale}-${state.bpm}bpm.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast('4마디 WAV 파일을 저장했습니다.');
    } catch (_e) {
      showToast('WAV 렌더링 중 오류가 발생했습니다.');
    } finally {
      btnWav.disabled = false;
      btnWav.textContent = '4마디 WAV 저장';
    }
  });

  // Sequencer UI Grid
  const cellNodes = Array.from({ length: ROWS }, () => Array(STEPS));
  const rowLabelNodes = [];
  let isPainting = false;
  let paintValue = true;

  function buildGrid() {
    gridEl.innerHTML = '';
    const scale = SCALES[state.scale] || SCALES.citypop;
    for (let r = 0; r < ROWS; r++) {
      const row = document.createElement('div');
      row.className = 'seq-row';
      const lbl = document.createElement('div');
      lbl.className = `seq-label${r >= 8 ? ' is-drum' : ''}`;
      lbl.textContent = r < 8 ? scale.names[r] : DRUM_NAMES[r - 8];
      row.appendChild(lbl);
      rowLabelNodes[r] = lbl;

      for (let s = 0; s < STEPS; s++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `seq-cell${s % 4 === 0 ? ' is-beat' : ''}${r >= 8 ? ' is-drum' : ''}`;
        cell.setAttribute('aria-label', `${lbl.textContent} step ${s + 1}`);
        cell.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          ensureAudio();
          isPainting = true;
          paintValue = !state.grid[r][s];
          setCell(r, s, paintValue);
          if (paintValue) triggerRow(audioCtx, masterFilter, noiseBuffer, r, audioCtx.currentTime, state.scale);
        });
        cell.addEventListener('pointerenter', () => {
          if (isPainting && state.grid[r][s] !== paintValue) setCell(r, s, paintValue);
        });
        cellNodes[r][s] = cell;
        row.appendChild(cell);
      }
      gridEl.appendChild(row);
    }
  }
  window.addEventListener('pointerup', () => { isPainting = false; });

  function setCell(r, s, val) {
    state.grid[r][s] = val;
    cellNodes[r][s].classList.toggle('is-on', val);
    sendWs({ type: 'toggle_cell', row: r, step: s, value: val });
  }

  function highlightPlayhead(step) {
    if (lastVisualStep >= 0) {
      for (let r = 0; r < ROWS; r++) cellNodes[r][lastVisualStep].classList.remove('is-playhead');
    }
    if (step >= 0) {
      for (let r = 0; r < ROWS; r++) cellNodes[r][step].classList.add('is-playhead');
    }
    lastVisualStep = step;
  }

  function renderState() {
    ctrlBpm.value = state.bpm; valBpm.textContent = String(state.bpm);
    ctrlSwing.value = state.swing; valSwing.textContent = `${state.swing}%`;
    ctrlCutoff.value = state.cutoff; valCutoff.textContent = `${state.cutoff}Hz`;
    ctrlEcho.value = Math.round(state.echo * 100); valEcho.textContent = `${Math.round(state.echo * 100)}%`;
    ctrlScale.value = state.scale;
    const scale = SCALES[state.scale] || SCALES.citypop;
    for (let r = 0; r < 8; r++) rowLabelNodes[r].textContent = scale.names[r];
    for (let r = 0; r < ROWS; r++) {
      for (let s = 0; s < STEPS; s++) cellNodes[r][s].classList.toggle('is-on', Boolean(state.grid[r][s]));
    }
    applyAudioParams();
  }

  // Controls
  function pushParams() {
    state.bpm = Number(ctrlBpm.value);
    state.swing = Number(ctrlSwing.value);
    state.cutoff = Number(ctrlCutoff.value);
    state.echo = Number(ctrlEcho.value) / 100;
    state.scale = ctrlScale.value;
    renderState();
    sendWs({ type: 'set_params', bpm: state.bpm, swing: state.swing, cutoff: state.cutoff, echo: state.echo, scale: state.scale });
  }
  [ctrlBpm, ctrlSwing, ctrlCutoff, ctrlEcho, ctrlScale].forEach((el) => el.addEventListener('input', pushParams));

  btnClear.addEventListener('click', () => {
    state.grid = Array.from({ length: ROWS }, () => Array(STEPS).fill(false));
    renderState();
    sendWs({ type: 'clear' });
  });

  async function applyEuclidean(style) {
    if (sendWs({ type: 'euclidean', style })) return;
    try {
      const res = await fetch(`./api/euclidean/${style}`);
      if (!res.ok) return;
      const pat = await res.json();
      Object.assign(state, pat);
      renderState();
    } catch (_e) {}
  }
  document.querySelectorAll('.preset-btn').forEach((b) => b.addEventListener('click', () => applyEuclidean(b.dataset.style)));

  // Room Sync (WebSocket)
  function getBasePath() { const p = window.location.pathname; return p.endsWith('/') ? p : `${p}/`; }
  function sendWs(msg) {
    if (ws && ws.readyState === WebSocket.OPEN) { ws.send(JSON.stringify(msg)); return true; }
    return false;
  }
  function updateRoomBar() {
    if (roomCode && ws && ws.readyState === WebSocket.OPEN) {
      roomDot.className = 'live-dot is-online';
      roomStatusText.textContent = `합주 방 #${roomCode} · ${state.participants.length || 1}명`;
      btnCreateRoom.hidden = true; btnOpenJoin.hidden = true;
      btnCopyInvite.hidden = false; btnLeaveRoom.hidden = false;
    } else {
      roomDot.className = 'live-dot is-local';
      roomStatusText.textContent = '로컬 스튜디오';
      btnCreateRoom.hidden = false; btnOpenJoin.hidden = false;
      btnCopyInvite.hidden = true; btnLeaveRoom.hidden = true;
    }
  }
  function connectRoom(code) {
    if (ws) ws.close();
    const clean = code.trim().toUpperCase();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${proto}//${window.location.host}${getBasePath()}ws/${clean}`);
    socket.onopen = () => {
      roomCode = clean; ws = socket;
      window.history.replaceState({}, '', `${getBasePath()}?room=${clean}`);
      socket.send(JSON.stringify({ type: 'join', nickname: myNick, client_id: clientId }));
      updateRoomBar();
      showToast(`합주 방 #${clean}에 입장했습니다.`);
    };
    socket.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.type === 'state' && m.state) {
        Object.assign(state, m.state);
        renderState();
        updateRoomBar();
      } else if (m.type === 'cell') {
        state.grid[m.row][m.step] = m.value;
        cellNodes[m.row][m.step].classList.toggle('is-on', m.value);
      }
    };
    socket.onclose = (ev) => {
      if (ws === socket) ws = null;
      if (ev.code === 4404) { roomCode = null; showToast('방을 찾을 수 없습니다.'); }
      updateRoomBar();
    };
  }
  btnCreateRoom.addEventListener('click', async () => {
    const res = await fetch('./api/rooms', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bpm: state.bpm, swing: state.swing, scale: state.scale, cutoff: state.cutoff, echo: state.echo, grid: state.grid }),
    });
    if (!res.ok) return;
    const d = await res.json();
    connectRoom(d.code);
    const link = `${window.location.origin}${getBasePath()}?room=${d.code}`;
    try { await navigator.clipboard.writeText(link); } catch (_e) {}
    showToast(`합주 방 #${d.code} 생성 · 초대 링크 복사됨`);
  });
  btnCopyInvite.addEventListener('click', async () => {
    const link = `${window.location.origin}${getBasePath()}?room=${roomCode}`;
    try { await navigator.clipboard.writeText(link); } catch (_e) {}
    showToast(`초대 링크(${roomCode})가 복사되었습니다.`);
  });
  btnLeaveRoom.addEventListener('click', () => {
    if (ws) ws.close(); ws = null; roomCode = null;
    window.history.replaceState({}, '', getBasePath());
    updateRoomBar();
  });
  btnOpenJoin.addEventListener('click', () => { joinModalError.hidden = true; joinModal.hidden = false; setTimeout(() => joinCodeInput.focus(), 20); });
  joinModalClose.addEventListener('click', () => { joinModal.hidden = true; });
  joinModalCancel.addEventListener('click', () => { joinModal.hidden = true; });
  joinModalForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = joinCodeInput.value.trim().toUpperCase();
    const r = await fetch(`./api/rooms/${encodeURIComponent(code)}`);
    if (!r.ok) { joinModalError.textContent = '방을 찾을 수 없습니다.'; joinModalError.hidden = false; return; }
    myNick = joinNickInput.value.trim() || '뮤지션';
    joinModal.hidden = true;
    connectRoom(code);
  });

  // Boot
  buildGrid();
  applyEuclidean('citypop');
  const autoRoom = new URLSearchParams(window.location.search).get('room');
  if (autoRoom && /^[A-Za-z0-9]{6}$/.test(autoRoom)) connectRoom(autoRoom);
})();
