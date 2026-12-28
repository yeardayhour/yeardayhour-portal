(() => {
  'use strict';

  const CODE_MULTILINE = `from numpy import*
d = gradient
p = argmin(
    [*(
        b"+0GZe1hI-YUmra./_J&UyWxx=xq3f"
        b"+2_e|#p&fw&0 &SsG-R.b%]Ho@9P"
    )] ** c_[11:21]
    @ fft.irfftn(X*d(d(X))).T[:,:3].flat[:57]
)`;

  const CODE_COMPACT =
    'from numpy import*;d=gradient;p=argmin([*b"+0GZe1hI-YUmra./_J&UyWxx=xq3f+2_e|#p&fw&0 &SsG-R.b%]Ho@9P"]**c_[11:21]@fft.irfftn(X*d(d(X))).T[:,:3].flat[:57])';

  const MODE_DESCRIPTIONS = {
    enhanced: '가중치 추가 0B · 20×20 무게중심 정렬 + 9-view TTA 앙상블 적용 중',
    original: '원본 154B 1회 추론 · 20×20 무게중심 정렬 적용 (TTA 미적용)',
    raw: '원본 154B 무보정 · 280×280을 그대로 28×28로 축소 (위치·크기 민감)',
  };

  const SESSION_KEY = 'mnist154-session-stats';

  // DOM References
  const themeBtn = document.getElementById('theme-toggle-btn');
  const themeLabel = document.getElementById('theme-label');
  const modeBtns = document.querySelectorAll('[data-mode]');
  const modeDescription = document.getElementById('mode-description');
  const matrixModeLabel = document.getElementById('matrix-mode-label');

  const drawWrap = document.getElementById('draw-wrap');
  const drawCanvas = document.getElementById('draw-canvas');
  const drawCtx = drawCanvas.getContext('2d', { willReadFrequently: true });
  const guideBox = document.getElementById('guide-box');
  const cursorDot = document.getElementById('cursor-dot');
  const placeholder = document.getElementById('canvas-placeholder');

  const previewCanvas = document.getElementById('preview-canvas');
  const previewCtx = previewCanvas.getContext('2d');
  const activePixelsText = document.getElementById('active-pixels-text');
  const comText = document.getElementById('com-text');

  const brushBtns = document.querySelectorAll('[data-brush]');
  const undoBtn = document.getElementById('undo-btn');
  const clearBtn = document.getElementById('clear-btn');
  const sampleBtns = document.querySelectorAll('.sample-btn');

  const predictionDigit = document.getElementById('prediction-digit');
  const predictionMeta = document.getElementById('prediction-meta');
  const latencyEl = document.getElementById('inference-latency');
  const compareLine = document.getElementById('compare-line');
  const feedbackYes = document.getElementById('feedback-yes');
  const feedbackNo = document.getElementById('feedback-no');
  const sessionAccText = document.getElementById('session-accuracy-text');
  const sessionResetBtn = document.getElementById('session-reset-btn');

  const scoresGrid = document.getElementById('scores-grid');
  const scoresCaption = document.getElementById('scores-caption');

  const codeViewBtns = document.querySelectorAll('[data-code-view]');
  const codeSnippet = document.getElementById('code-snippet');
  const copyCodeBtn = document.getElementById('copy-code-btn');

  const featuresCanvas = document.getElementById('features-canvas');
  const featuresCtx = featuresCanvas.getContext('2d');
  const weightsCanvas = document.getElementById('weights-canvas');
  const weightsCtx = weightsCanvas.getContext('2d');
  const toastEl = document.getElementById('toast-banner');

  // Offscreen reusable canvases for crisp multi-step downsampling
  const cropCanvas = document.createElement('canvas');
  const cropCtx = cropCanvas.getContext('2d');
  const stageCanvas = document.createElement('canvas');
  const stageCtx = stageCanvas.getContext('2d');
  const boxCanvas = document.createElement('canvas');
  boxCanvas.width = 28;
  boxCanvas.height = 28;
  const boxCtx = boxCanvas.getContext('2d', { willReadFrequently: true });

  // App State
  let currentMode = 'enhanced';
  let brushSize = 21;
  let isDrawing = false;
  let strokes = [];
  let activeStroke = null;
  let lastGrid = new Float32Array(784);
  let lastFeatures = new Array(57).fill(0);
  let weightsData = null;
  let reqSeq = 0;
  let throttleTimer = null;
  let toastTimer = null;
  let currentPredictionKey = 0;
  let votedPredictionKey = -1;
  let hasPrediction = false;

  // Session self-test stats
  let stats = loadStats();

  function loadStats() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SESSION_KEY) || '{}');
      return {
        correct: Number.isFinite(parsed.correct) ? parsed.correct : 0,
        total: Number.isFinite(parsed.total) ? parsed.total : 0,
      };
    } catch (_e) {
      return { correct: 0, total: 0 };
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(stats));
    } catch (_e) {}
  }

  function renderStats() {
    if (stats.total <= 0) {
      sessionAccText.textContent = '세션 정확도 —';
      sessionResetBtn.hidden = true;
      return;
    }
    const pct = Math.round((stats.correct / stats.total) * 100);
    sessionAccText.textContent = `세션 정확도 ${stats.correct}/${stats.total} (${pct}%)`;
    sessionResetBtn.hidden = false;
  }

  // Toast
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2400);
  }

  // Theme sync
  function syncThemeUI(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeBtn) {
      themeBtn.setAttribute('aria-checked', theme === 'dark' ? 'true' : 'false');
    }
    if (themeLabel) {
      themeLabel.textContent = theme === 'dark' ? '다크' : '라이트';
    }
    drawFeatures(lastFeatures);
    if (weightsData) drawWeights(weightsData);
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      const next = current === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('portal-theme', next);
      } catch (_e) {}
      syncThemeUI(next);
    });
  }

  window.addEventListener('storage', (e) => {
    if (e.key === 'portal-theme' && (e.newValue === 'light' || e.newValue === 'dark')) {
      syncThemeUI(e.newValue);
    }
  });

  // Score breakdown DOM setup
  const scoreRows = [];
  for (let d = 0; d < 10; d++) {
    const row = document.createElement('div');
    row.className = 'score-row';
    row.innerHTML = `
      <span class="score-digit">${d}</span>
      <div class="score-track"><div class="score-fill"></div></div>
      <span class="score-val">—</span>
    `;
    scoresGrid.appendChild(row);
    scoreRows.push({
      row,
      fill: row.querySelector('.score-fill'),
      val: row.querySelector('.score-val'),
    });
  }

  function formatScore(val, isEnhanced) {
    if (!Number.isFinite(val)) return '—';
    if (isEnhanced) return val.toFixed(3);
    const abs = Math.abs(val);
    if (abs === 0) return '0';
    if (abs >= 1e9) return val.toExponential(2);
    return val.toFixed(0);
  }

  function resetScoresUI() {
    scoreRows.forEach(({ row, fill, val }) => {
      row.classList.remove('is-winner');
      fill.style.width = '0%';
      val.textContent = '—';
    });
  }

  // Drawing Surface
  function clearDrawSurface() {
    drawCtx.fillStyle = '#ffffff';
    drawCtx.fillRect(0, 0, drawCanvas.width, drawCanvas.height);
  }

  function drawStrokePath(stroke) {
    const pts = stroke.points;
    if (!pts.length) return;
    drawCtx.save();
    drawCtx.strokeStyle = '#09090b';
    drawCtx.fillStyle = '#09090b';
    drawCtx.lineCap = 'round';
    drawCtx.lineJoin = 'round';
    drawCtx.lineWidth = stroke.width;

    if (pts.length === 1) {
      drawCtx.beginPath();
      drawCtx.arc(pts[0].x, pts[0].y, stroke.width / 2, 0, Math.PI * 2);
      drawCtx.fill();
    } else {
      drawCtx.beginPath();
      drawCtx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2;
        const my = (pts[i].y + pts[i + 1].y) / 2;
        drawCtx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      const last = pts[pts.length - 1];
      drawCtx.lineTo(last.x, last.y);
      drawCtx.stroke();
    }
    drawCtx.restore();
  }

  function redrawAllStrokes() {
    clearDrawSurface();
    for (const s of strokes) {
      drawStrokePath(s);
    }
    if (activeStroke) {
      drawStrokePath(activeStroke);
    }
    placeholder.classList.toggle('is-hidden', strokes.length > 0 || Boolean(activeStroke));
    undoBtn.disabled = strokes.length === 0;
  }

  function getCanvasPoint(e) {
    const rect = drawCanvas.getBoundingClientRect();
    const scaleX = drawCanvas.width / rect.width;
    const scaleY = drawCanvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
      cssX: e.clientX - rect.left,
      cssY: e.clientY - rect.top,
    };
  }

  function moveCursorDot(e) {
    const rect = drawWrap.getBoundingClientRect();
    cursorDot.style.left = `${e.clientX - rect.left}px`;
    cursorDot.style.top = `${e.clientY - rect.top}px`;
    cursorDot.classList.add('is-visible');
  }

  drawCanvas.addEventListener('pointerenter', moveCursorDot);
  drawCanvas.addEventListener('pointerleave', () => {
    if (!isDrawing) cursorDot.classList.remove('is-visible');
  });

  drawCanvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    drawCanvas.setPointerCapture(e.pointerId);
    isDrawing = true;
    const pt = getCanvasPoint(e);
    activeStroke = { width: brushSize, points: [{ x: pt.x, y: pt.y }] };
    moveCursorDot(e);
    redrawAllStrokes();
    updatePreviewAndSchedulePredict(false);
  });

  drawCanvas.addEventListener('pointermove', (e) => {
    moveCursorDot(e);
    if (!isDrawing || !activeStroke) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    const prev = activeStroke.points[activeStroke.points.length - 1];
    if (Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.5) return;
    activeStroke.points.push({ x: pt.x, y: pt.y });
    redrawAllStrokes();
    updatePreviewAndSchedulePredict(false);
  });

  function finishStroke(e) {
    if (!isDrawing) return;
    isDrawing = false;
    if (activeStroke) {
      strokes.push(activeStroke);
      activeStroke = null;
    }
    try {
      drawCanvas.releasePointerCapture(e.pointerId);
    } catch (_err) {}
    redrawAllStrokes();
    updatePreviewAndSchedulePredict(true);
  }

  drawCanvas.addEventListener('pointerup', finishStroke);
  drawCanvas.addEventListener('pointercancel', finishStroke);

  // Bilinear shift on 28x28 Float32Array
  function shiftGridBilinear(src, dx, dy) {
    const dst = new Float32Array(784);
    for (let y = 0; y < 28; y++) {
      const sy = y - dy;
      const y0 = Math.floor(sy);
      const y1 = y0 + 1;
      const wy = sy - y0;
      for (let x = 0; x < 28; x++) {
        const sx = x - dx;
        const x0 = Math.floor(sx);
        const x1 = x0 + 1;
        const wx = sx - x0;
        const s00 = x0 >= 0 && x0 < 28 && y0 >= 0 && y0 < 28 ? src[y0 * 28 + x0] : 0;
        const s01 = x1 >= 0 && x1 < 28 && y0 >= 0 && y0 < 28 ? src[y0 * 28 + x1] : 0;
        const s10 = x0 >= 0 && x0 < 28 && y1 >= 0 && y1 < 28 ? src[y1 * 28 + x0] : 0;
        const s11 = x1 >= 0 && x1 < 28 && y1 >= 0 && y1 < 28 ? src[y1 * 28 + x1] : 0;
        dst[y * 28 + x] =
          s00 * (1 - wx) * (1 - wy) +
          s01 * wx * (1 - wy) +
          s10 * (1 - wx) * wy +
          s11 * wx * wy;
      }
    }
    return dst;
  }

  // Multi-step high-quality downsample into target canvas context
  function multiStepDraw(srcCanvas, sx, sy, sw, sh, dstCtx, dx, dy, dw, dh) {
    let curW = Math.max(1, Math.round(sw));
    let curH = Math.max(1, Math.round(sh));

    cropCanvas.width = curW;
    cropCanvas.height = curH;
    cropCtx.fillStyle = '#ffffff';
    cropCtx.fillRect(0, 0, curW, curH);
    cropCtx.imageSmoothingEnabled = true;
    cropCtx.imageSmoothingQuality = 'high';
    cropCtx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, curW, curH);

    let source = cropCanvas;
    while (curW * 0.5 > dw && curH * 0.5 > dh) {
      const nextW = Math.max(dw, Math.floor(curW * 0.5));
      const nextH = Math.max(dh, Math.floor(curH * 0.5));
      stageCanvas.width = nextW;
      stageCanvas.height = nextH;
      stageCtx.fillStyle = '#ffffff';
      stageCtx.fillRect(0, 0, nextW, nextH);
      stageCtx.imageSmoothingEnabled = true;
      stageCtx.imageSmoothingQuality = 'high';
      stageCtx.drawImage(source, 0, 0, curW, curH, 0, 0, nextW, nextH);

      cropCanvas.width = nextW;
      cropCanvas.height = nextH;
      cropCtx.drawImage(stageCanvas, 0, 0);
      curW = nextW;
      curH = nextH;
      source = cropCanvas;
    }

    dstCtx.imageSmoothingEnabled = true;
    dstCtx.imageSmoothingQuality = 'high';
    dstCtx.drawImage(source, 0, 0, curW, curH, dx, dy, dw, dh);
  }

  // Preprocess 280x280 canvas -> 28x28 Float32Array [0, 1] (ink = high)
  function extractGrid() {
    const w = drawCanvas.width;
    const h = drawCanvas.height;
    const img = drawCtx.getImageData(0, 0, w, h).data;

    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const ink = 1 - (img[idx] * 0.299 + img[idx + 1] * 0.587 + img[idx + 2] * 0.114) / 255;
        if (ink > 0.03) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return { grid: new Float32Array(784), blank: true, active: 0, cx: null, cy: null };
    }

    boxCtx.fillStyle = '#ffffff';
    boxCtx.fillRect(0, 0, 28, 28);

    if (currentMode === 'raw') {
      multiStepDraw(drawCanvas, 0, 0, w, h, boxCtx, 0, 0, 28, 28);
    } else {
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const scale = 20 / Math.max(bw, bh);
      const nw = Math.max(1, Math.round(bw * scale));
      const nh = Math.max(1, Math.round(bh * scale));
      const ox = Math.floor((28 - nw) / 2);
      const oy = Math.floor((28 - nh) / 2);
      multiStepDraw(drawCanvas, minX, minY, bw, bh, boxCtx, ox, oy, nw, nh);
    }

    const small = boxCtx.getImageData(0, 0, 28, 28).data;
    let grid = new Float32Array(784);
    let maxVal = 0;
    for (let i = 0; i < 784; i++) {
      const idx = i * 4;
      const v = 1 - (small[idx] * 0.299 + small[idx + 1] * 0.587 + small[idx + 2] * 0.114) / 255;
      grid[i] = Math.max(0, Math.min(1, v));
      if (grid[i] > maxVal) maxVal = grid[i];
    }

    if (maxVal <= 1e-4) {
      return { grid: new Float32Array(784), blank: true, active: 0, cx: null, cy: null };
    }

    // Center of mass shift (MNIST alignment)
    if (currentMode !== 'raw') {
      let mass = 0, sumX = 0, sumY = 0;
      for (let y = 0; y < 28; y++) {
        for (let x = 0; x < 28; x++) {
          const val = grid[y * 28 + x];
          mass += val;
          sumX += x * val;
          sumY += y * val;
        }
      }
      if (mass > 1e-5) {
        const cx = sumX / mass;
        const cy = sumY / mass;
        const dx = Math.max(-4, Math.min(4, 13.5 - cx));
        const dy = Math.max(-4, Math.min(4, 13.5 - cy));
        grid = shiftGridBilinear(grid, dx, dy);
      }
    }

    // Peak normalization to match MNIST contrast
    let peak = 0;
    for (let i = 0; i < 784; i++) {
      if (grid[i] > peak) peak = grid[i];
    }
    if (peak > 1e-5) {
      for (let i = 0; i < 784; i++) {
        grid[i] = grid[i] / peak;
      }
    }

    // Telemetry after normalization
    let active = 0, mass2 = 0, sx2 = 0, sy2 = 0;
    for (let y = 0; y < 28; y++) {
      for (let x = 0; x < 28; x++) {
        const v = grid[y * 28 + x];
        if (v > 0.05) active++;
        mass2 += v;
        sx2 += x * v;
        sy2 += y * v;
      }
    }

    return {
      grid,
      blank: false,
      active,
      cx: mass2 > 1e-5 ? sx2 / mass2 : null,
      cy: mass2 > 1e-5 ? sy2 / mass2 : null,
    };
  }

  function renderPreviewMatrix(info) {
    const out = previewCtx.createImageData(28, 28);
    for (let i = 0; i < 784; i++) {
      const shade = Math.round((1 - info.grid[i]) * 255);
      const o = i * 4;
      out.data[o] = shade;
      out.data[o + 1] = shade;
      out.data[o + 2] = shade;
      out.data[o + 3] = 255;
    }
    previewCtx.putImageData(out, 0, 0);

    activePixelsText.textContent = `활성 ${info.active} / 784`;
    comText.textContent =
      info.cx !== null ? `중심 (${info.cx.toFixed(1)}, ${info.cy.toFixed(1)})` : '중심 —';
  }

  function clearPredictionUI() {
    hasPrediction = false;
    predictionDigit.textContent = '—';
    predictionDigit.classList.add('is-blank');
    predictionMeta.textContent = '숫자를 그리면 실시간으로 분석합니다';
    latencyEl.textContent = '— ms';
    compareLine.hidden = true;
    compareLine.classList.remove('is-rescued');
    feedbackYes.disabled = true;
    feedbackNo.disabled = true;
    feedbackYes.classList.remove('is-voted');
    feedbackNo.classList.remove('is-voted');
    lastFeatures = new Array(57).fill(0);
    drawFeatures(lastFeatures);
    resetScoresUI();
  }

  function applyPredictionResponse(data) {
    if (data.blank) {
      clearPredictionUI();
      return;
    }

    hasPrediction = true;
    currentPredictionKey++;
    feedbackYes.disabled = false;
    feedbackNo.disabled = false;
    feedbackYes.classList.remove('is-voted');
    feedbackNo.classList.remove('is-voted');

    const pred = data.prediction;
    const isEnhanced = data.mode === 'enhanced';
    predictionDigit.textContent = String(pred);
    predictionDigit.classList.remove('is-blank');
    latencyEl.textContent = `${data.elapsed_ms.toFixed(2)} ms`;

    if (isEnhanced && data.enhanced) {
      predictionMeta.textContent = `신뢰도 ${data.confidence.toFixed(1)}% · ${data.enhanced.consensus_votes}/${data.enhanced.total_views} 뷰 일치`;
    } else {
      predictionMeta.textContent = `신뢰도 ${data.confidence.toFixed(1)}% · 단일 추론`;
    }

    if (data.original && data.enhanced) {
      compareLine.hidden = false;
      if (data.original.prediction !== data.enhanced.prediction) {
        compareLine.classList.add('is-rescued');
        compareLine.textContent = `원본 154B: ${data.original.prediction} → TTA 보정: ${data.enhanced.prediction}`;
      } else {
        compareLine.classList.remove('is-rescued');
        compareLine.textContent = isEnhanced
          ? `원본 154B 일치 (${data.original.elapsed_ms.toFixed(2)}ms)`
          : `개선 모드(TTA) 동일 예측: ${data.enhanced.prediction} (${data.enhanced.elapsed_ms.toFixed(2)}ms)`;
      }
    } else {
      compareLine.hidden = true;
    }

    scoresCaption.textContent = isEnhanced
      ? 'TTA Z-점수 평균 · 낮을수록 정답 후보'
      : 'argmin 원본 점수 · 낮을수록 정답 후보';

    for (let d = 0; d < 10; d++) {
      const { row, fill, val } = scoreRows[d];
      const isWinner = d === pred;
      row.classList.toggle('is-winner', isWinner);
      fill.style.width = `${Math.max(0, Math.min(100, data.affinities[d] * 100)).toFixed(1)}%`;
      val.textContent = formatScore(data.scores[d], isEnhanced);
    }

    lastFeatures = Array.isArray(data.features) ? data.features : new Array(57).fill(0);
    drawFeatures(lastFeatures);
  }

  async function runPredict(grid) {
    const seq = ++reqSeq;
    try {
      const res = await fetch('./api/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          grid: Array.from(grid),
          mode: currentMode,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (seq !== reqSeq) return;
      applyPredictionResponse(data);
    } catch (_err) {
      if (seq === reqSeq) {
        predictionMeta.textContent = '추론 서버 연결 확인 중...';
      }
    }
  }

  function updatePreviewAndSchedulePredict(immediate) {
    const info = extractGrid();
    lastGrid = info.grid;
    renderPreviewMatrix(info);

    if (info.blank) {
      reqSeq++;
      clearTimeout(throttleTimer);
      throttleTimer = null;
      clearPredictionUI();
      return;
    }

    if (immediate) {
      clearTimeout(throttleTimer);
      throttleTimer = null;
      runPredict(info.grid);
      return;
    }

    if (!throttleTimer) {
      throttleTimer = setTimeout(() => {
        throttleTimer = null;
        runPredict(lastGrid);
      }, 90);
    }
  }

  // Visualizers: 57 Features Sparkline
  function drawFeatures(features) {
    const w = featuresCanvas.width;
    const h = featuresCanvas.height;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const bg = isDark ? '#10141c' : '#f9f9fb';
    const midColor = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)';
    const posColor = isDark ? '#a78bfa' : '#6d28d9';
    const negColor = isDark ? '#0a84ff' : '#0071e3';

    featuresCtx.fillStyle = bg;
    featuresCtx.fillRect(0, 0, w, h);

    const midY = h / 2;
    featuresCtx.strokeStyle = midColor;
    featuresCtx.lineWidth = 1;
    featuresCtx.beginPath();
    featuresCtx.moveTo(0, midY);
    featuresCtx.lineTo(w, midY);
    featuresCtx.stroke();

    if (!Array.isArray(features) || features.length === 0) return;
    let maxAbs = 0;
    for (const v of features) {
      const a = Math.abs(v);
      if (a > maxAbs) maxAbs = a;
    }
    if (maxAbs <= 1e-12) return;

    const padX = 12;
    const step = (w - padX * 2) / features.length;
    const barW = Math.max(4, step - 4);
    const maxH = h / 2 - 14;

    for (let i = 0; i < features.length; i++) {
      const norm = features[i] / maxAbs;
      const barH = Math.max(2, Math.abs(norm) * maxH);
      const x = padX + i * step + (step - barW) / 2;
      featuresCtx.fillStyle = norm >= 0 ? posColor : negColor;
      if (norm >= 0) {
        featuresCtx.fillRect(x, midY - barH, barW, barH);
      } else {
        featuresCtx.fillRect(x, midY, barW, barH);
      }
    }
  }

  // Visualizers: 10x57 int64 Overflow Weight Heatmap
  function drawWeights(matrix) {
    const w = weightsCanvas.width;
    const h = weightsCanvas.height;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const bg = isDark ? '#10141c' : '#f9f9fb';
    weightsCtx.fillStyle = bg;
    weightsCtx.fillRect(0, 0, w, h);

    const rows = matrix.length;
    const cols = matrix[0].length;
    const padLeft = 28;
    const padTop = 10;
    const padRight = 10;
    const padBottom = 10;
    const cellW = (w - padLeft - padRight) / cols;
    const cellH = (h - padTop - padBottom) / rows;

    weightsCtx.font = '600 11px "JetBrains Mono", monospace';
    weightsCtx.textAlign = 'center';
    weightsCtx.textBaseline = 'middle';

    for (let r = 0; r < rows; r++) {
      weightsCtx.fillStyle = isDark ? '#8b8e98' : '#6e6e73';
      weightsCtx.fillText(String(r), padLeft / 2, padTop + r * cellH + cellH / 2);

      for (let c = 0; c < cols; c++) {
        const val = matrix[r][c]; // [-1, 1]
        const mag = Math.min(1, Math.abs(val));
        if (Math.abs(val) < 1e-12) {
          weightsCtx.fillStyle = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)';
        } else if (val > 0) {
          weightsCtx.fillStyle = isDark
            ? `rgba(167, 139, 250, ${(0.14 + mag * 0.86).toFixed(2)})`
            : `rgba(109, 40, 217, ${(0.1 + mag * 0.86).toFixed(2)})`;
        } else {
          weightsCtx.fillStyle = isDark
            ? `rgba(10, 132, 255, ${(0.14 + mag * 0.86).toFixed(2)})`
            : `rgba(0, 113, 227, ${(0.1 + mag * 0.86).toFixed(2)})`;
        }
        weightsCtx.fillRect(
          padLeft + c * cellW + 0.5,
          padTop + r * cellH + 0.5,
          Math.max(1, cellW - 1),
          Math.max(1, cellH - 1)
        );
      }
    }
  }

  async function loadWeights() {
    try {
      const res = await fetch('./api/weights');
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.weights_normalized)) {
        weightsData = data.weights_normalized;
        drawWeights(weightsData);
      }
    } catch (_err) {}
  }

  // Sample Digit Generator (clean MNIST-like paths on 280x280)
  function sampleArc(cx, cy, rx, ry, a0, a1, steps = 36) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
    }
    return pts;
  }

  function sampleLine(x0, y0, x1, y1, steps = 16) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
    }
    return pts;
  }

  function drawSampleDigit(digit) {
    const width = 20;
    const map = {
      0: [sampleArc(140, 140, 58, 82, -Math.PI * 0.5, Math.PI * 1.5, 48)],
      1: [sampleLine(152, 52, 130, 228)],
      2: [
        [
          ...sampleArc(140, 100, 52, 43, -Math.PI * 0.92, 0.25, 28),
          ...sampleLine(188, 112, 86, 220),
          ...sampleLine(86, 220, 200, 220),
        ],
      ],
      3: [
        sampleArc(140, 95, 48, 38, -Math.PI * 0.8, Math.PI * 0.5, 28),
        sampleArc(140, 180, 53, 44, -Math.PI * 0.5, Math.PI * 0.85, 28),
      ],
      4: [
        [...sampleLine(155, 55, 85, 160), ...sampleLine(85, 160, 200, 160)],
        sampleLine(160, 60, 160, 230),
      ],
      5: [
        [
          ...sampleLine(185, 60, 100, 60),
          ...sampleLine(100, 60, 95, 130),
          ...sampleArc(140, 175, 53, 44, -Math.PI * 0.72, Math.PI * 0.85, 32),
        ],
      ],
      6: [
        sampleArc(160, 140, 70, 90, -Math.PI * 0.65, -Math.PI * 1.35, 30),
        sampleArc(140, 185, 50, 43, 0, Math.PI * 2, 36),
      ],
      7: [[...sampleLine(85, 65, 195, 65), ...sampleLine(195, 65, 125, 225)]],
      8: [
        sampleArc(140, 98, 43, 38, 0, Math.PI * 2, 36),
        sampleArc(140, 182, 52, 43, 0, Math.PI * 2, 36),
      ],
      9: [
        sampleArc(140, 100, 48, 43, 0, Math.PI * 2, 36),
        sampleLine(188, 100, 155, 230),
      ],
    };

    const list = map[digit];
    if (!list) return;
    strokes = list.map((pts) => ({ width, points: pts }));
    activeStroke = null;
    redrawAllStrokes();
    updatePreviewAndSchedulePredict(true);
  }

  // Control Listeners
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextMode = btn.dataset.mode;
      if (!nextMode || nextMode === currentMode) return;
      currentMode = nextMode;
      modeBtns.forEach((b) => {
        const active = b.dataset.mode === nextMode;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      modeDescription.textContent = MODE_DESCRIPTIONS[nextMode];
      matrixModeLabel.textContent = nextMode === 'raw' ? '28×28 무보정' : '28×28 정렬';
      guideBox.classList.toggle('is-hidden', nextMode === 'raw');
      updatePreviewAndSchedulePredict(true);
    });
  });

  brushBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const size = Number(btn.dataset.brush);
      if (!Number.isFinite(size)) return;
      brushSize = size;
      brushBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });

  undoBtn.addEventListener('click', () => {
    if (strokes.length === 0) return;
    strokes.pop();
    redrawAllStrokes();
    updatePreviewAndSchedulePredict(true);
  });

  clearBtn.addEventListener('click', () => {
    strokes = [];
    activeStroke = null;
    redrawAllStrokes();
    updatePreviewAndSchedulePredict(true);
  });

  sampleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      drawSampleDigit(Number(btn.dataset.digit));
    });
  });

  feedbackYes.addEventListener('click', () => {
    if (!hasPrediction || votedPredictionKey === currentPredictionKey) return;
    votedPredictionKey = currentPredictionKey;
    stats.correct += 1;
    stats.total += 1;
    saveStats();
    renderStats();
    feedbackYes.classList.add('is-voted');
    feedbackNo.classList.remove('is-voted');
  });

  feedbackNo.addEventListener('click', () => {
    if (!hasPrediction || votedPredictionKey === currentPredictionKey) return;
    votedPredictionKey = currentPredictionKey;
    stats.total += 1;
    saveStats();
    renderStats();
    feedbackNo.classList.add('is-voted');
    feedbackYes.classList.remove('is-voted');
  });

  sessionResetBtn.addEventListener('click', () => {
    stats = { correct: 0, total: 0 };
    votedPredictionKey = -1;
    saveStats();
    renderStats();
    showToast('세션 정확도 기록을 초기화했습니다.');
  });

  // Code viewer toggle & copy
  let codeView = 'multiline';
  function renderCode() {
    codeSnippet.textContent = codeView === 'compact' ? CODE_COMPACT : CODE_MULTILINE;
  }

  codeViewBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      codeView = btn.dataset.codeView === 'compact' ? 'compact' : 'multiline';
      codeViewBtns.forEach((b) => {
        const active = b.dataset.codeView === codeView;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      renderCode();
    });
  });

  copyCodeBtn.addEventListener('click', async () => {
    const text = codeView === 'compact' ? CODE_COMPACT : CODE_MULTILINE;
    try {
      await navigator.clipboard.writeText(text);
      showToast(codeView === 'compact' ? '154바이트 원본 코드를 복사했습니다.' : '코드를 복사했습니다.');
    } catch (_e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('코드를 복사했습니다.');
    }
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoBtn.click();
      return;
    }
    if (e.key === 'Escape' || e.key.toLowerCase() === 'c') {
      clearBtn.click();
      return;
    }
    if (/^[0-9]$/.test(e.key)) {
      drawSampleDigit(Number(e.key));
    }
  });

  // Initialize
  renderCode();
  renderStats();
  syncThemeUI(document.documentElement.getAttribute('data-theme') || 'light');
  clearDrawSurface();
  redrawAllStrokes();
  updatePreviewAndSchedulePredict(true);
  loadWeights();
})();
