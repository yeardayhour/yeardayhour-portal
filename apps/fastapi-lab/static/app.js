const canvas = document.getElementById('board-canvas');
const ctx = canvas.getContext('2d');

// Unique ID for this client to handle undo correctly
const clientId = Math.random().toString(36).substring(2, 15);

// UI Elements
const statusDot = document.getElementById('connection-status');
const userCountEl = document.getElementById('user-count');
const btnPan = document.getElementById('btn-pan');
const btnDraw = document.getElementById('btn-draw');
const btnText = document.getElementById('btn-text');
const btnUndo = document.getElementById('btn-undo');
const btnEraser = document.getElementById('btn-eraser');
const btnClear = document.getElementById('btn-clear');
const colorInput = document.getElementById('color-input');
const sizeInput = document.getElementById('size-input');
const textInputContainer = document.getElementById('text-input-container');
const textInput = document.getElementById('text-input');
const btnSubmitText = document.getElementById('btn-submit-text');
const bgSelect = document.getElementById('bg-select');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');

// State
let ws = null;
let isDrawing = false;
let isPanning = false;
let currentTool = 'draw'; // 'pan', 'draw', 'text', 'eraser'
let currentBgMode = 'dark'; // 'dark', 'light', 'grid', 'board'
let lastX = 0; // World coords
let lastY = 0; // World coords
let lastScreenX = 0; // For panning
let lastScreenY = 0; // For panning
let textSpawnPos = { x: 0, y: 0 };
let reconnectInterval = null;

// Touch Pinch Zoom State
let initialPinchDistance = null;
let initialScale = 1.0;
let initialTouchCenter = { x: 0, y: 0 };
let initialOffset = { x: 0, y: 0 };

// Background configurations
const bgConfigs = {
    dark: { color: '#0f172a', defaultPen: '#ffffff' },
    light: { color: '#f8fafc', defaultPen: '#0f172a' },
    grid: { color: '#0f172a', gridLine: 'rgba(255, 255, 255, 0.08)', defaultPen: '#ffffff' },
    board: { color: '#143d2b', defaultPen: '#ffffff' }
};

// Zoom and Pan State
let scale = 1.0;
let offsetX = 0;
let offsetY = 0;

// History array to redraw on pan/zoom
let drawnPaths = [];

// Setup Canvas size
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    redrawCanvas();
}
window.addEventListener('resize', resizeCanvas);

// Coordinate Transformation
function getWorldCoordinates(screenX, screenY) {
    return {
        x: (screenX - offsetX) / scale,
        y: (screenY - offsetY) / scale
    };
}

// Redraw everything (used when panning or zooming)
function redrawCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const bg = bgConfigs[currentBgMode] || bgConfigs.dark;
    
    // Fill background color
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Render Grid lines if grid mode
    if (currentBgMode === 'grid') {
        ctx.save();
        ctx.strokeStyle = bg.gridLine;
        ctx.lineWidth = 1;
        const gridSize = 40 * scale;
        const startX = (offsetX % gridSize + gridSize) % gridSize;
        const startY = (offsetY % gridSize + gridSize) % gridSize;

        for (let x = startX; x < canvas.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
        for (let y = startY; y < canvas.height; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }
        ctx.restore();
    }

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    drawnPaths.forEach(item => {
        if (item.type === 'path') {
            _drawPathRaw(item.x0, item.y0, item.x1, item.y1, item.color, item.size, item.isEraser);
        } else if (item.type === 'text') {
            _drawTextRaw(item.x, item.y, item.text, item.color, item.size);
        }
    });

    ctx.restore();
}

// Internal raw drawing functions (assumes context is already scaled/translated)
function _drawPathRaw(x0, y0, x1, y1, color, size, isEraser) {
    const bg = bgConfigs[currentBgMode] || bgConfigs.dark;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = isEraser ? bg.color : color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.closePath();
}

function _drawTextRaw(x, y, text, color, size) {
    ctx.font = `${size * 4 + 10}px Inter`;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

// Public drawing functions (adds to history and draws immediately)
function drawPath(x0, y0, x1, y1, color, size, isEraser, authorId, save = true) {
    if (save) {
        drawnPaths.push({ type: 'path', x0, y0, x1, y1, color, size, isEraser, clientId: authorId });
    }
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    _drawPathRaw(x0, y0, x1, y1, color, size, isEraser);
    ctx.restore();
}

function drawText(x, y, text, color, size, authorId, save = true) {
    if (save) {
        drawnPaths.push({ type: 'text', x, y, text, color, size, clientId: authorId });
    }
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);
    _drawTextRaw(x, y, text, color, size);
    ctx.restore();
}

// Setup WebSocket
function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host;
    let pathname = window.location.pathname;
    if (!pathname.endsWith('/')) {
        pathname += '/';
    }
    const wsUrl = `${protocol}//${host}${pathname}ws`;
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        console.log("Connected to WS");
        statusDot.classList.add('connected');
        if (reconnectInterval) clearInterval(reconnectInterval);
    };

    ws.onclose = () => {
        console.log("Disconnected from WS");
        statusDot.classList.remove('connected');
        userCountEl.innerText = "연결 끊김";
        // Auto reconnect
        reconnectInterval = setTimeout(connectWebSocket, 2000);
    };

    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        handleIncomingMessage(msg);
    };
}
connectWebSocket();

// Handle incoming WS messages
function handleIncomingMessage(msg) {
    if (msg.type === 'history') {
        drawnPaths = msg.data;
        if (msg.bgMode) {
            currentBgMode = msg.bgMode;
            if (bgSelect) bgSelect.value = currentBgMode;
        }
        redrawCanvas();
    } else if (msg.type === 'bg_change') {
        currentBgMode = msg.mode;
        if (bgSelect) bgSelect.value = currentBgMode;
        redrawCanvas();
    } else if (msg.type === 'path') {
        drawPath(msg.x0, msg.y0, msg.x1, msg.y1, msg.color, msg.size, msg.isEraser, msg.clientId, true);
    } else if (msg.type === 'text') {
        drawText(msg.x, msg.y, msg.text, msg.color, msg.size, msg.clientId, true);
    } else if (msg.type === 'undo') {
        // Remove the last action of this client
        for (let i = drawnPaths.length - 1; i >= 0; i--) {
            if (drawnPaths[i].clientId === msg.clientId) {
                drawnPaths.splice(i, 1);
                break;
            }
        }
        redrawCanvas();
    } else if (msg.type === 'clear') {
        drawnPaths = [];
        redrawCanvas();
    } else if (msg.type === 'users') {
        userCountEl.innerText = `${msg.count}명 접속중`;
    }
}

// Mouse/Touch Events
function getScreenCoords(e) {
    if (e.touches && e.touches.length > 0) {
        return { sx: e.touches[0].clientX, sy: e.touches[0].clientY };
    }
    return { sx: e.clientX, sy: e.clientY };
}

function startAction(e) {
    if (e.target.closest('#ui-layer')) return; // Ignore UI clicks
    
    const { sx, sy } = getScreenCoords(e);
    
    // Middle click or Right click forces pan mode temporarily
    if (e.button === 1 || e.button === 2) {
        isPanning = true;
        lastScreenX = sx;
        lastScreenY = sy;
        canvas.classList.add('pan-mode');
        return;
    }

    if (currentTool === 'pan') {
        isPanning = true;
        lastScreenX = sx;
        lastScreenY = sy;
        return;
    }

    const { x, y } = getWorldCoordinates(sx, sy);

    if (currentTool === 'text') {
        textSpawnPos = { x, y };
        textInputContainer.classList.remove('hidden');
        textInput.focus();
        return;
    }

    isDrawing = true;
    lastX = x;
    lastY = y;
}

function moveAction(e) {
    const { sx, sy } = getScreenCoords(e);

    if (isPanning) {
        offsetX += sx - lastScreenX;
        offsetY += sy - lastScreenY;
        lastScreenX = sx;
        lastScreenY = sy;
        redrawCanvas();
        return;
    }

    if (!isDrawing) return;
    if (currentTool === 'text' || currentTool === 'pan') return;
    
    const { x, y } = getWorldCoordinates(sx, sy);
    const color = colorInput.value;
    const size = sizeInput.value;
    const isEraser = currentTool === 'eraser';

    drawPath(lastX, lastY, x, y, color, size, isEraser, clientId, true);
    
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
            type: 'path',
            clientId,
            x0: lastX, y0: lastY,
            x1: x, y1: y,
            color, size, isEraser
        }));
    }

    lastX = x;
    lastY = y;
}

function endAction(e) {
    isDrawing = false;
    isPanning = false;
    canvas.classList.remove('pan-mode');
}

// Helper function for 2-finger touch distance & center
function getTouchDistance(t1, t2) {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
}

function getTouchCenter(t1, t2) {
    return {
        x: (t1.clientX + t2.clientX) / 2,
        y: (t1.clientY + t2.clientY) / 2
    };
}

function handleTouchStart(e) {
    if (e.target.closest('#ui-layer')) return;

    if (e.touches.length === 2) {
        isDrawing = false;
        isPanning = false;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        initialPinchDistance = getTouchDistance(t1, t2);
        initialScale = scale;
        initialTouchCenter = getTouchCenter(t1, t2);
        initialOffset = { x: offsetX, y: offsetY };
        return;
    }

    startAction(e);
}

function handleTouchMove(e) {
    if (e.touches.length === 2 && initialPinchDistance) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const currentDist = getTouchDistance(t1, t2);
        const currentCenter = getTouchCenter(t1, t2);

        const zoomFactor = currentDist / initialPinchDistance;
        let newScale = initialScale * zoomFactor;
        newScale = Math.max(0.1, Math.min(newScale, 10));

        const worldX = (initialTouchCenter.x - initialOffset.x) / initialScale;
        const worldY = (initialTouchCenter.y - initialOffset.y) / initialScale;

        scale = newScale;
        offsetX = currentCenter.x - (worldX * scale);
        offsetY = currentCenter.y - (worldY * scale);

        redrawCanvas();
        return;
    }

    if (e.touches.length === 1) {
        moveAction(e);
    }
}

function handleTouchEnd(e) {
    if (e.touches.length < 2) {
        initialPinchDistance = null;
    }
    endAction(e);
}

// Disable context menu for right click panning
canvas.addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('mousedown', startAction);
canvas.addEventListener('mousemove', moveAction);
canvas.addEventListener('mouseup', endAction);
canvas.addEventListener('mouseout', endAction);

canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
canvas.addEventListener('touchend', handleTouchEnd);

// Zoom Event (Mouse Wheel)
canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const zoomIntensity = 0.1;
    const mouseX = e.clientX;
    const mouseY = e.clientY;

    const worldX = (mouseX - offsetX) / scale;
    const worldY = (mouseY - offsetY) / scale;

    const wheel = e.deltaY < 0 ? 1 : -1;
    const zoomFactor = Math.exp(wheel * zoomIntensity);
    scale *= zoomFactor;
    
    // Limit scale
    scale = Math.max(0.1, Math.min(scale, 10));

    // Adjust offset to zoom into mouse cursor
    offsetX = mouseX - (worldX * scale);
    offsetY = mouseY - (worldY * scale);

    redrawCanvas();
}, { passive: false });

// UI Events
function setActiveTool(btn, tool) {
    [btnPan, btnDraw, btnText, btnEraser].forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentTool = tool;

    if (tool === 'pan') {
        canvas.classList.add('pan-mode');
    } else {
        canvas.classList.remove('pan-mode');
    }
}

btnPan.addEventListener('click', () => setActiveTool(btnPan, 'pan'));
btnDraw.addEventListener('click', () => setActiveTool(btnDraw, 'draw'));
btnText.addEventListener('click', () => setActiveTool(btnText, 'text'));
btnEraser.addEventListener('click', () => setActiveTool(btnEraser, 'eraser'));

btnUndo.addEventListener('click', () => {
    // Check if we have anything drawn by this client
    const hasMyDrawing = drawnPaths.some(p => p.clientId === clientId);
    if (hasMyDrawing && ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'undo', clientId }));
    }
});

btnClear.addEventListener('click', () => {
    if (confirm("정말 보드를 모두 지우시겠습니까?")) {
        drawnPaths = [];
        redrawCanvas();
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'clear' }));
        }
    }
});

// Text Input Events
function submitText() {
    const text = textInput.value.trim();
    if (text) {
        const color = colorInput.value;
        const size = sizeInput.value;
        
        drawText(textSpawnPos.x, textSpawnPos.y, text, color, size, clientId, true);
        
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
                type: 'text',
                clientId,
                x: textSpawnPos.x,
                y: textSpawnPos.y,
                text, color, size
            }));
        }
    }
    
    textInput.value = '';
    textInputContainer.classList.add('hidden');
    setActiveTool(btnDraw, 'draw');
}

btnSubmitText.addEventListener('click', submitText);
textInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') submitText();
});

if (bgSelect) {
    bgSelect.addEventListener('change', (e) => {
        currentBgMode = e.target.value;
        
        // Auto adjust pen color if it conflicts with new background
        if (currentBgMode === 'light' && colorInput.value === '#ffffff') {
            colorInput.value = '#0f172a';
        } else if ((currentBgMode === 'dark' || currentBgMode === 'board' || currentBgMode === 'grid') && colorInput.value === '#0f172a') {
            colorInput.value = '#ffffff';
        }

        redrawCanvas();
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'bg_change', mode: currentBgMode }));
        }
    });
}

// Button Zoom Controls
function zoomByFactor(factor) {
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const worldX = (centerX - offsetX) / scale;
    const worldY = (centerY - offsetY) / scale;

    scale *= factor;
    scale = Math.max(0.1, Math.min(scale, 10));

    offsetX = centerX - (worldX * scale);
    offsetY = centerY - (worldY * scale);

    redrawCanvas();
}

if (btnZoomIn) btnZoomIn.addEventListener('click', () => zoomByFactor(1.25));
if (btnZoomOut) btnZoomOut.addEventListener('click', () => zoomByFactor(1 / 1.25));

// Initial Setup
resizeCanvas();
