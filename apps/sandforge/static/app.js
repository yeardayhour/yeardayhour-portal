(() => {
  'use strict';

  const W = 220;
  const H = 140;
  const N = W * H;

  // Element IDs
  const EMPTY = 0, SAND = 1, WATER = 2, FIRE = 3, LAVA = 4, WOOD = 5, PLANT = 6,
        GUNPOWDER = 7, OIL = 8, ACID = 9, ICE = 10, LIGHTNING = 11, STONE = 12,
        GLASS = 13, STEAM = 14, SMOKE = 15, SPARK = 16;

  const ELEMENTS = [
    { id: SAND, name: '모래', color: '#E6C36A' },
    { id: WATER, name: '물', color: '#2F8CFF' },
    { id: LAVA, name: '용암', color: '#FF4E1A' },
    { id: FIRE, name: '불', color: '#FF9100' },
    { id: WOOD, name: '나무', color: '#7D4E24' },
    { id: PLANT, name: '식물', color: '#2FB344' },
    { id: GUNPOWDER, name: '화약', color: '#555A64' },
    { id: OIL, name: '기름', color: '#6E5120' },
    { id: ACID, name: '산성액', color: '#9EF01A' },
    { id: ICE, name: '얼음', color: '#8DE2FF' },
    { id: LIGHTNING, name: '번개', color: '#FFF066' },
    { id: STONE, name: '돌', color: '#868E96' },
    { id: GLASS, name: '유리', color: '#B5E8FF' },
    { id: EMPTY, name: '지우개', color: '#1A1F2B' },
  ];

  const COLORS = {
    [EMPTY]: [11, 14, 20],
    [SAND]: [230, 195, 106],
    [WATER]: [47, 140, 255],
    [FIRE]: [255, 145, 0],
    [LAVA]: [255, 78, 26],
    [WOOD]: [125, 78, 36],
    [PLANT]: [47, 179, 68],
    [GUNPOWDER]: [85, 90, 100],
    [OIL]: [96, 70, 28],
    [ACID]: [158, 240, 26],
    [ICE]: [141, 226, 255],
    [LIGHTNING]: [255, 245, 130],
    [STONE]: [134, 142, 150],
    [GLASS]: [185, 232, 255],
    [STEAM]: [210, 222, 235],
    [SMOKE]: [90, 96, 108],
    [SPARK]: [255, 230, 100],
  };

  // Buffers
  const grid = new Uint8Array(N);
  const life = new Uint8Array(N);
  const tint = new Int8Array(N);
  const updated = new Uint8Array(N);
  const faucets = []; // { x, y, el }

  // DOM
  const themeBtn = document.getElementById('theme-toggle-btn');
  const themeLabel = document.getElementById('theme-label');
  const canvas = document.getElementById('sand-canvas');
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(W, H);
  const px = imgData.data;

  const paletteEl = document.getElementById('element-palette');
  const btnPause = document.getElementById('btn-pause');
  const btnStep = document.getElementById('btn-step');
  const btnSpeed = document.getElementById('btn-speed');
  const btnFaucet = document.getElementById('btn-faucet');
  const btnSnapshot = document.getElementById('btn-snapshot');
  const btnClear = document.getElementById('btn-clear');
  const brushSlider = document.getElementById('brush-size');
  const brushVal = document.getElementById('brush-val');
  const statFps = document.getElementById('stat-fps');
  const statParticles = document.getElementById('stat-particles');
  const statReactions = document.getElementById('stat-reactions');
  const toastEl = document.getElementById('toast-banner');

  let selectedEl = SAND;
  let brush = 5;
  let paused = false;
  let speed = 1;
  let faucetMode = false;
  let reactionCount = 0;
  let toastTimer = null;

  function showToast(m) {
    toastEl.textContent = m; toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function syncThemeUI(t) {
    document.documentElement.setAttribute('data-theme', t);
    themeBtn.setAttribute('aria-checked', t === 'dark' ? 'true' : 'false');
    themeLabel.textContent = t === 'dark' ? '다크' : '라이트';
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

  // Palette UI
  ELEMENTS.forEach((el) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `el-btn${el.id === selectedEl ? ' is-selected' : ''}`;
    btn.innerHTML = `<span class="el-swatch" style="background:${el.color}"></span><span>${el.name}</span>`;
    btn.addEventListener('click', () => {
      selectedEl = el.id;
      paletteEl.querySelectorAll('.el-btn').forEach((b) => b.classList.remove('is-selected'));
      btn.classList.add('is-selected');
    });
    paletteEl.appendChild(btn);
  });

  function idx(x, y) { return y * W + x; }
  function inb(x, y) { return x >= 0 && x < W && y >= 0 && y < H; }
  function setCell(x, y, el, lv = 0) {
    if (!inb(x, y)) return;
    const i = idx(x, y);
    grid[i] = el;
    life[i] = lv;
    tint[i] = Math.floor((Math.random() - 0.5) * 26);
  }
  function swap(i, j) {
    const g = grid[i]; grid[i] = grid[j]; grid[j] = g;
    const l = life[i]; life[i] = life[j]; life[j] = l;
    const t = tint[i]; tint[i] = tint[j]; tint[j] = t;
    updated[i] = 1; updated[j] = 1;
  }

  function explode(cx, cy, radius) {
    reactionCount += 3;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy <= radius * radius) {
          const x = cx + dx, y = cy + dy;
          if (!inb(x, y)) continue;
          const i = idx(x, y);
          if (grid[i] === GLASS && Math.random() < 0.35) continue;
          if (Math.random() < 0.55) setCell(x, y, Math.random() < 0.5 ? FIRE : SPARK, 18 + Math.floor(Math.random() * 20));
          else if (grid[i] !== STONE) setCell(x, y, SMOKE, 26);
        }
      }
    }
  }

  function drawCircle(cx, cy, r, el) {
    if (el === LIGHTNING) {
      let x = cx, y = Math.max(0, cy - 18);
      for (let step = 0; step < 48 && y < H; step++) {
        setCell(x, y, LIGHTNING, 6);
        if (inb(x, y + 1) && grid[idx(x, y + 1)] === SAND) { setCell(x, y + 1, GLASS, 0); reactionCount++; }
        if (inb(x, y + 1) && grid[idx(x, y + 1)] === WATER) {
          for (let dx = -3; dx <= 3; dx++) setCell(x + dx, y + 1, SPARK, 8);
          reactionCount++;
        }
        x = Math.max(1, Math.min(W - 2, x + Math.floor((Math.random() - 0.5) * 4)));
        y += 1;
      }
      return;
    }
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy <= r * r) {
          const x = cx + dx, y = cy + dy;
          if (!inb(x, y)) continue;
          if (el === EMPTY || el === STONE || el === GLASS || el === WOOD || el === ICE || grid[idx(x, y)] === EMPTY) {
            setCell(x, y, el, el === FIRE ? 22 + Math.floor(Math.random() * 18) : 0);
          }
        }
      }
    }
  }

  function stepSim() {
    updated.fill(0);
    // Run faucets
    for (const f of faucets) {
      if (Math.random() < 0.75) drawCircle(f.x, f.y, 1, f.el);
    }

    for (let y = H - 1; y >= 0; y--) {
      const leftFirst = Math.random() < 0.5;
      for (let xi = 0; xi < W; xi++) {
        const x = leftFirst ? xi : (W - 1 - xi);
        const i = idx(x, y);
        const el = grid[i];
        if (el === EMPTY || updated[i]) continue;

        const dir = Math.random() < 0.5 ? -1 : 1;

        if (el === SAND || el === GUNPOWDER) {
          if (y < H - 1) {
            const below = idx(x, y + 1);
            const bEl = grid[below];
            if (bEl === EMPTY || bEl === WATER || bEl === OIL || bEl === ACID) { swap(i, below); continue; }
            const d1 = x + dir, d2 = x - dir;
            if (inb(d1, y + 1) && (grid[idx(d1, y + 1)] === EMPTY || grid[idx(d1, y + 1)] === WATER || grid[idx(d1, y + 1)] === OIL)) { swap(i, idx(d1, y + 1)); continue; }
            if (inb(d2, y + 1) && (grid[idx(d2, y + 1)] === EMPTY || grid[idx(d2, y + 1)] === WATER || grid[idx(d2, y + 1)] === OIL)) { swap(i, idx(d2, y + 1)); continue; }
          }
        } else if (el === WATER || el === OIL || el === ACID) {
          // Reactions
          if (el === ACID) {
            for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
              const nx = x + dx, ny = y + dy;
              if (!inb(nx, ny)) continue;
              const nEl = grid[idx(nx, ny)];
              if ((nEl === STONE || nEl === WOOD || nEl === SAND || nEl === PLANT || nEl === GUNPOWDER) && Math.random() < 0.14) {
                setCell(nx, ny, SMOKE, 20);
                if (Math.random() < 0.45) { setCell(x, y, EMPTY); reactionCount++; break; }
                reactionCount++;
              }
            }
            if (grid[i] !== ACID) continue;
          }
          if (y < H - 1) {
            const below = idx(x, y + 1);
            const bEl = grid[below];
            if (bEl === EMPTY || (el === WATER && bEl === OIL) || (el === ACID && bEl === OIL)) { swap(i, below); continue; }
            if (inb(x + dir, y + 1) && grid[idx(x + dir, y + 1)] === EMPTY) { swap(i, idx(x + dir, y + 1)); continue; }
            if (inb(x - dir, y + 1) && grid[idx(x - dir, y + 1)] === EMPTY) { swap(i, idx(x - dir, y + 1)); continue; }
          }
          const side = inb(x + dir, y) ? idx(x + dir, y) : -1;
          const side2 = inb(x - dir, y) ? idx(x - dir, y) : -1;
          if (side >= 0 && (grid[side] === EMPTY || (el === WATER && grid[side] === OIL))) swap(i, side);
          else if (side2 >= 0 && (grid[side2] === EMPTY || (el === WATER && grid[side2] === OIL))) swap(i, side2);
        } else if (el === LAVA) {
          for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!inb(nx, ny)) continue;
            const nIdx = idx(nx, ny);
            const nEl = grid[nIdx];
            if (nEl === WATER) { setCell(x, y, STONE); setCell(nx, ny, STEAM, 35); reactionCount++; break; }
            if (nEl === SAND && Math.random() < 0.08) { setCell(nx, ny, GLASS); reactionCount++; }
            if (nEl === ICE && Math.random() < 0.25) { setCell(nx, ny, WATER); reactionCount++; }
            if ((nEl === WOOD || nEl === PLANT || nEl === OIL) && Math.random() < 0.12) { setCell(nx, ny, FIRE, 28); reactionCount++; }
            if (nEl === GUNPOWDER) { explode(nx, ny, 7); break; }
          }
          if (grid[i] !== LAVA) continue;
          if (Math.random() < 0.35 && y < H - 1) {
            if (grid[idx(x, y + 1)] === EMPTY) swap(i, idx(x, y + 1));
            else if (inb(x + dir, y + 1) && grid[idx(x + dir, y + 1)] === EMPTY) swap(i, idx(x + dir, y + 1));
            else if (inb(x + dir, y) && grid[idx(x + dir, y)] === EMPTY) swap(i, idx(x + dir, y));
          }
        } else if (el === FIRE || el === SPARK) {
          if (life[i] > 0) life[i]--;
          if (life[i] === 0) { setCell(x, y, el === FIRE && Math.random() < 0.35 ? SMOKE : EMPTY, 18); continue; }
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
            const nx = x + dx, ny = y + dy;
            if (!inb(nx, ny)) continue;
            const nEl = grid[idx(nx, ny)];
            if (nEl === WATER) { setCell(x, y, STEAM, 22); reactionCount++; break; }
            if (nEl === GUNPOWDER) { explode(nx, ny, 8); break; }
            if (nEl === OIL && Math.random() < 0.35) { setCell(nx, ny, FIRE, 34); reactionCount++; }
            if ((nEl === WOOD || nEl === PLANT) && Math.random() < 0.06) { setCell(nx, ny, FIRE, 30); reactionCount++; }
          }
          if (grid[i] === FIRE && y > 0 && grid[idx(x, y - 1)] === EMPTY && Math.random() < 0.65) {
            swap(i, idx(x + (Math.random() < 0.35 ? dir : 0), y - 1));
          }
        } else if (el === STEAM || el === SMOKE) {
          if (life[i] > 0) life[i]--;
          if (life[i] === 0) { setCell(x, y, EMPTY); continue; }
          if (y > 0) {
            const tx = Math.max(0, Math.min(W - 1, x + (Math.random() < 0.45 ? dir : 0)));
            if (grid[idx(tx, y - 1)] === EMPTY) swap(i, idx(tx, y - 1));
          }
        } else if (el === PLANT) {
          for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!inb(nx, ny)) continue;
            if (grid[idx(nx, ny)] === WATER && Math.random() < 0.08) {
              setCell(nx, ny, PLANT); reactionCount++;
              if (inb(x + Math.floor((Math.random() - 0.5) * 3), y - 1) && grid[idx(Math.max(0, Math.min(W - 1, x)), y - 1)] === EMPTY && Math.random() < 0.55) {
                setCell(x, y - 1, PLANT);
              }
            }
          }
        } else if (el === ICE) {
          for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (!inb(nx, ny)) continue;
            const nEl = grid[idx(nx, ny)];
            if (nEl === FIRE || nEl === LAVA) { setCell(x, y, WATER); reactionCount++; break; }
            if (nEl === WATER && Math.random() < 0.008) { setCell(nx, ny, ICE); reactionCount++; }
          }
        } else if (el === LIGHTNING) {
          if (life[i] > 0) life[i]--;
          else setCell(x, y, EMPTY);
        }
      }
    }
  }

  function render() {
    let particles = 0;
    for (let i = 0; i < N; i++) {
      const el = grid[i];
      if (el !== EMPTY) particles++;
      const c = COLORS[el];
      const t = el === EMPTY ? 0 : tint[i];
      const o = i * 4;
      px[o] = Math.max(0, Math.min(255, c[0] + t));
      px[o + 1] = Math.max(0, Math.min(255, c[1] + t));
      px[o + 2] = Math.max(0, Math.min(255, c[2] + t));
      px[o + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
    statParticles.textContent = `${particles.toLocaleString()} 입자`;
    statReactions.textContent = `반응 ${reactionCount.toLocaleString()}`;
  }

  // World Presets
  function clearWorld() { grid.fill(EMPTY); life.fill(0); faucets.length = 0; reactionCount = 0; }
  function fillRect(x0, y0, x1, y1, el) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setCell(x, y, el);
  }
  function loadWorld(name) {
    clearWorld();
    if (name === 'volcano') {
      fillRect(0, 128, W - 1, H - 1, STONE);
      for (let y = 60; y < 128; y++) {
        const half = Math.floor((y - 52) * 0.65);
        fillRect(70 - half, y, 70 + half, y, STONE);
      }
      fillRect(62, 54, 78, 66, EMPTY);
      fillRect(64, 58, 76, 66, LAVA);
      fillRect(105, 118, 175, 127, SAND);
      faucets.push({ x: 70, y: 54, el: LAVA });
      faucets.push({ x: 165, y: 12, el: WATER });
    } else if (name === 'acidlab') {
      fillRect(50, 48, 54, 120, GLASS);
      fillRect(166, 48, 170, 120, GLASS);
      fillRect(50, 120, 170, 124, GLASS);
      fillRect(75, 92, 145, 97, STONE);
      fillRect(85, 106, 135, 112, WOOD);
      fillRect(80, 114, 140, 119, SAND);
      faucets.push({ x: 110, y: 16, el: ACID });
    } else if (name === 'fuse') {
      fillRect(20, 112, 195, 118, STONE);
      fillRect(28, 109, 135, 111, GUNPOWDER);
      fillRect(130, 82, 176, 111, GUNPOWDER);
      fillRect(126, 76, 180, 81, WOOD);
      fillRect(28, 106, 30, 108, FIRE);
    } else if (name === 'terrarium') {
      fillRect(30, 120, 190, 126, STONE);
      fillRect(30, 85, 34, 126, GLASS);
      fillRect(186, 85, 190, 126, GLASS);
      fillRect(35, 112, 185, 119, SAND);
      fillRect(70, 102, 74, 111, PLANT);
      fillRect(110, 100, 114, 111, PLANT);
      fillRect(150, 104, 154, 111, PLANT);
      faucets.push({ x: 110, y: 14, el: WATER });
    }
    render();
  }

  // Pointer Painting
  let painting = false;
  function paintAt(e) {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * W);
    const y = Math.floor(((e.clientY - r.top) / r.height) * H);
    if (faucetMode && selectedEl !== EMPTY) {
      faucets.push({ x, y, el: selectedEl });
      showToast('수도꼭지를 설치했습니다.');
      painting = false;
      return;
    }
    drawCircle(x, y, brush, selectedEl);
  }
  canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); painting = true; paintAt(e); });
  canvas.addEventListener('pointermove', (e) => { if (painting) { e.preventDefault(); paintAt(e); } });
  window.addEventListener('pointerup', () => { painting = false; });

  // Controls
  brushSlider.addEventListener('input', () => { brush = Number(brushSlider.value); brushVal.textContent = String(brush); });
  btnPause.addEventListener('click', () => { paused = !paused; btnPause.textContent = paused ? '계속 재생' : '일시정지'; });
  btnStep.addEventListener('click', () => { paused = true; btnPause.textContent = '계속 재생'; stepSim(); render(); });
  btnSpeed.addEventListener('click', () => { speed = speed === 1 ? 2 : 1; btnSpeed.textContent = `속도 ${speed}x`; });
  btnFaucet.addEventListener('click', () => {
    faucetMode = !faucetMode;
    btnFaucet.classList.toggle('is-active', faucetMode);
    btnFaucet.setAttribute('aria-pressed', faucetMode ? 'true' : 'false');
  });
  btnSnapshot.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `sandforge-${Date.now()}.png`;
    a.click();
    showToast('PNG 스냅샷을 저장했습니다.');
  });
  btnClear.addEventListener('click', () => { clearWorld(); render(); });
  document.querySelectorAll('.world-btn').forEach((b) => b.addEventListener('click', () => loadWorld(b.dataset.world)));

  // Main Loop
  let frames = 0, lastFpsAt = performance.now();
  function loop(now) {
    if (!paused) {
      for (let s = 0; s < speed; s++) stepSim();
    }
    render();
    frames++;
    if (now - lastFpsAt >= 500) {
      statFps.textContent = `${Math.round((frames * 1000) / (now - lastFpsAt))} FPS`;
      frames = 0; lastFpsAt = now;
    }
    requestAnimationFrame(loop);
  }
  loadWorld('volcano');
  requestAnimationFrame(loop);
})();
