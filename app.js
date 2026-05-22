/* ============================================================
   AeroGlide — app.js  |  Hand Gesture Mouse Controller
   ============================================================ */

'use strict';

// ── DOM References ───────────────────────────────────────────
const video         = document.getElementById('webcam-video');
const canvas        = document.getElementById('overlay-canvas');
const ctx           = canvas.getContext('2d');
const sandboxArea   = document.getElementById('sandbox-area');
const handCursor    = document.getElementById('hand-cursor');
const noHandOverlay = document.getElementById('no-hand-overlay');
const fpsVal        = document.getElementById('fps-value');
const handCountEl   = document.getElementById('hand-count');
const trackingEl    = document.getElementById('tracking-state');
const gestureLabel  = document.getElementById('gesture-label');
const gestureBadge  = document.getElementById('gesture-badge');
const scoreEl       = document.getElementById('score-value');
const clicksEl      = document.getElementById('clicks-value');
const cameraDot     = document.getElementById('camera-dot');
const cameraText    = document.getElementById('camera-status-text');
const bridgeDot     = document.getElementById('bridge-dot');
const bridgeText    = document.getElementById('bridge-status-text');
const bridgeLog     = document.getElementById('bridge-log');
const bridgeToggle  = document.getElementById('bridge-toggle');
const bridgeUrlInp  = document.getElementById('bridge-url-input');
const notifList     = document.getElementById('notifications-list');
const bubblesContainer = document.getElementById('bubbles-container');
const ripplesContainer = document.getElementById('ripples-container');

// ── Settings References ──────────────────────────────────────
const sensitivitySlider = document.getElementById('sensitivity-slider');
const smoothingSlider   = document.getElementById('smoothing-slider');
const pinchSlider       = document.getElementById('pinch-slider');
const sensitivityVal    = document.getElementById('sensitivity-val');
const smoothingVal      = document.getElementById('smoothing-val');
const pinchVal          = document.getElementById('pinch-val');

// ── State ────────────────────────────────────────────────────
let sensitivity  = 1.5;
let smoothing    = 0.3;
let pinchThresh  = 0.07;

let smoothX = 0.5, smoothY = 0.5;
let prevScrollY  = null;
let score        = 0;
let clickCount   = 0;
let lastGesture  = 'none';
let handVisible  = false;
let wsClient     = null;
let lastFrameTime = performance.now();
let frameCount   = 0;

// Gesture state (debounced)
let clickDebounce     = false;
let rightClickDebounce = false;
let scrollDebounce    = false;
const DEBOUNCE_MS     = 350;

// Drag state for sandbox panels
let dragging = null, dragOffX = 0, dragOffY = 0;

// ── Gesture Indicators ───────────────────────────────────────
const giMove       = document.getElementById('gi-move');
const giClick      = document.getElementById('gi-click');
const giRightClick = document.getElementById('gi-rightclick');
const giScroll     = document.getElementById('gi-scroll');
const giPause      = document.getElementById('gi-pause');

function flashIndicator(el) {
  el.classList.add('active');
  setTimeout(() => el.classList.remove('active'), 400);
}

// ── FPS Counter ──────────────────────────────────────────────
function updateFPS() {
  frameCount++;
  const now = performance.now();
  if (now - lastFrameTime >= 1000) {
    fpsVal.textContent = frameCount;
    frameCount = 0;
    lastFrameTime = now;
  }
}

// ── Slider Bindings ──────────────────────────────────────────
sensitivitySlider.addEventListener('input', () => {
  sensitivity = parseFloat(sensitivitySlider.value);
  sensitivityVal.textContent = sensitivity.toFixed(1) + '×';
});
smoothingSlider.addEventListener('input', () => {
  smoothing = parseFloat(smoothingSlider.value);
  smoothingVal.textContent = smoothing.toFixed(2);
});
pinchSlider.addEventListener('input', () => {
  pinchThresh = parseFloat(pinchSlider.value);
  pinchVal.textContent = pinchThresh.toFixed(3);
});

// ── Utility ──────────────────────────────────────────────────
function dist(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y, dz = (a.z || 0) - (b.z || 0);
  return Math.sqrt(dx*dx + dy*dy + dz*dz);
}

function lerp(a, b, t) { return a + (b - a) * t; }

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

// ── Bridge Logging ───────────────────────────────────────────
function logBridge(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `log-entry log-${type}`;
  el.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
  bridgeLog.prepend(el);
  while (bridgeLog.children.length > 30) bridgeLog.removeChild(bridgeLog.lastChild);
}

// ── Sandbox Notification ─────────────────────────────────────
function pushNotif(msg) {
  const el = document.createElement('div');
  el.className = 'notif-item new';
  el.textContent = msg;
  notifList.prepend(el);
  while (notifList.children.length > 20) notifList.removeChild(notifList.lastChild);
}

// ── Desktop Bridge (WebSocket) ───────────────────────────────
function connectBridge(url) {
  try {
    wsClient = new WebSocket(`ws://${url}`);
    wsClient.onopen = () => {
      bridgeDot.className = 'status-dot connected';
      bridgeText.textContent = 'Bridge Connected';
      logBridge(`Connected to ws://${url}`, 'success');
      pushNotif('🖥️ Desktop bridge connected!');
    };
    wsClient.onclose = () => {
      bridgeDot.className = 'status-dot error';
      bridgeText.textContent = 'Bridge Offline';
      logBridge('Connection closed', 'error');
      wsClient = null;
    };
    wsClient.onerror = () => {
      logBridge('Connection error — is bridge.py running?', 'error');
    };
    wsClient.onmessage = (e) => {
      logBridge(`← ${e.data}`, 'data');
    };
  } catch(e) {
    logBridge(`Failed: ${e.message}`, 'error');
  }
}

function disconnectBridge() {
  if (wsClient) { wsClient.close(); wsClient = null; }
  bridgeDot.className = 'status-dot';
  bridgeText.textContent = 'Bridge Offline';
  logBridge('Disconnected', 'info');
}

function sendBridge(payload) {
  if (wsClient && wsClient.readyState === WebSocket.OPEN) {
    wsClient.send(JSON.stringify(payload));
  }
}

bridgeToggle.addEventListener('change', () => {
  if (bridgeToggle.checked) {
    connectBridge(bridgeUrlInp.value.trim());
  } else {
    disconnectBridge();
  }
});

// ── Ripple Effect ────────────────────────────────────────────
function spawnRipple(x, y, type = 'left') {
  const el = document.createElement('div');
  el.className = `click-ripple${type === 'right' ? ' right' : ''}`;
  el.style.left = x + 'px';
  el.style.top  = y + 'px';
  ripplesContainer.appendChild(el);
  setTimeout(() => el.remove(), 600);
}

// ── Bubbles (Targets) ────────────────────────────────────────
const BUBBLE_EMOJIS = ['🎯','⭐','💎','🔮','🎮','🚀','💡','🔥','✨','🎪'];
const BUBBLE_COLORS = [
  'rgba(129,140,248,0.25)','rgba(6,182,212,0.25)','rgba(16,185,129,0.25)',
  'rgba(244,63,94,0.25)',  'rgba(245,158,11,0.25)','rgba(167,139,250,0.25)',
];

function spawnBubble() {
  const sb = sandboxArea.getBoundingClientRect();
  const size = 48 + Math.random() * 36;
  const el = document.createElement('div');
  el.className = 'bubble';
  el.textContent = BUBBLE_EMOJIS[Math.floor(Math.random() * BUBBLE_EMOJIS.length)];
  el.style.width  = size + 'px';
  el.style.height = size + 'px';
  el.style.left   = (10 + Math.random() * 80) + '%';
  el.style.top    = (10 + Math.random() * 75) + '%';
  el.style.background = BUBBLE_COLORS[Math.floor(Math.random() * BUBBLE_COLORS.length)];
  el.style.animationDelay = (Math.random() * 2) + 's';
  el.style.animationDuration = (2.5 + Math.random() * 2) + 's';
  el.dataset.points = Math.round(size); // bigger = more points
  bubblesContainer.appendChild(el);
}

function spawnBubbles(n = 6) {
  bubblesContainer.innerHTML = '';
  for (let i = 0; i < n; i++) setTimeout(() => spawnBubble(), i * 100);
}

function tryPopBubble(cx, cy) {
  const rect = sandboxArea.getBoundingClientRect();
  for (const bubble of [...bubblesContainer.querySelectorAll('.bubble:not(.popped)')]) {
    const br = bubble.getBoundingClientRect();
    const bx = br.left - rect.left + br.width / 2;
    const by = br.top  - rect.top  + br.height / 2;
    if (Math.hypot(cx - bx, cy - by) < br.width / 2 + 8) {
      bubble.classList.add('popped');
      const pts = parseInt(bubble.dataset.points) || 50;
      score += pts;
      clickCount++;
      scoreEl.textContent  = score;
      clicksEl.textContent = clickCount;
      pushNotif(`🎯 +${pts} pts!`);
      setTimeout(() => bubble.remove(), 400);
      return true;
    }
  }
  return false;
}

// ── Sandbox Action Buttons ───────────────────────────────────
window.sandboxActionClick = function(btn, name) {
  btn.classList.add('pressed');
  setTimeout(() => btn.classList.remove('pressed'), 500);
  pushNotif(`⚡ ${name} activated`);
};

// ── Draggable Panels ─────────────────────────────────────────
function initDraggable() {
  document.querySelectorAll('.draggable-panel').forEach(panel => {
    const titlebar = panel.querySelector('.panel-titlebar');
    if (!titlebar) return;

    titlebar.addEventListener('mousedown', (e) => {
      e.preventDefault();
      dragging = panel;
      const rect = panel.getBoundingClientRect();
      dragOffX = e.clientX - rect.left;
      dragOffY = e.clientY - rect.top;
      panel.classList.add('dragging');
      panel.style.right = 'unset';
      panel.style.bottom = 'unset';
    });
  });

  document.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const sbRect = sandboxArea.getBoundingClientRect();
    const nx = clamp(e.clientX - sbRect.left - dragOffX, 0, sbRect.width  - dragging.offsetWidth);
    const ny = clamp(e.clientY - sbRect.top  - dragOffY, 0, sbRect.height - dragging.offsetHeight);
    dragging.style.left = nx + 'px';
    dragging.style.top  = ny + 'px';
  });

  document.addEventListener('mouseup', () => {
    if (dragging) { dragging.classList.remove('dragging'); dragging = null; }
  });
}

// ── Gesture Cursor Drag (simulated) ─────────────────────────
let gestureDragging = null;
let gestureDragOX = 0, gestureDragOY = 0;

function startGestureDrag(cx, cy) {
  const sbRect = sandboxArea.getBoundingClientRect();
  const panels = [...document.querySelectorAll('.draggable-panel')];
  for (const panel of panels) {
    const pr = panel.getBoundingClientRect();
    const titlebar = panel.querySelector('.panel-titlebar');
    const tr = titlebar.getBoundingClientRect();
    const lx = cx + sbRect.left;
    const ly = cy + sbRect.top;
    if (lx >= tr.left && lx <= tr.right && ly >= tr.top && ly <= tr.bottom) {
      gestureDragging = panel;
      gestureDragOX   = lx - pr.left;
      gestureDragOY   = ly - pr.top;
      panel.classList.add('dragging');
      panel.style.right  = 'unset';
      panel.style.bottom = 'unset';
      return;
    }
  }
}

function moveGestureDrag(cx, cy) {
  if (!gestureDragging) return;
  const sbRect = sandboxArea.getBoundingClientRect();
  const lx = cx + sbRect.left;
  const ly = cy + sbRect.top;
  const nx = clamp(lx - sbRect.left - gestureDragOX, 0, sbRect.width  - gestureDragging.offsetWidth);
  const ny = clamp(ly - sbRect.top  - gestureDragOY, 0, sbRect.height - gestureDragging.offsetHeight);
  gestureDragging.style.left = nx + 'px';
  gestureDragging.style.top  = ny + 'px';
}

function stopGestureDrag() {
  if (gestureDragging) { gestureDragging.classList.remove('dragging'); gestureDragging = null; }
}

// ── Click Action in Sandbox ──────────────────────────────────
function doSandboxClick(cx, cy, type = 'left') {
  spawnRipple(cx, cy, type);
  if (type === 'left') {
    // Try popping bubble first
    if (!tryPopBubble(cx, cy)) {
      // Try action buttons
      const sbRect = sandboxArea.getBoundingClientRect();
      const absX = cx + sbRect.left;
      const absY = cy + sbRect.top;
      document.elementsFromPoint(absX, absY).forEach(el => {
        if (el.classList.contains('action-btn')) {
          el.click();
        }
      });
      clickCount++;
      clicksEl.textContent = clickCount;
    }
  }
}

// ── MediaPipe Hands Setup ────────────────────────────────────
const hands = new Hands({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
  maxNumHands: 1,
  modelComplexity: 1,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.6,
});

hands.onResults(onResults);

// ── Draw Hand Skeleton on Canvas ─────────────────────────────
function drawHand(landmarks) {
  const W = canvas.width, H = canvas.height;

  // Connection pairs (MediaPipe HAND_CONNECTIONS indices)
  const connections = [
    [0,1],[1,2],[2,3],[3,4],
    [0,5],[5,6],[6,7],[7,8],
    [0,9],[9,10],[10,11],[11,12],
    [0,13],[13,14],[14,15],[15,16],
    [0,17],[17,18],[18,19],[19,20],
    [5,9],[9,13],[13,17],
  ];

  // Draw connections
  ctx.lineWidth = 2;
  connections.forEach(([a, b]) => {
    const lmA = landmarks[a], lmB = landmarks[b];
    const gradient = ctx.createLinearGradient(
      lmA.x * W, lmA.y * H, lmB.x * W, lmB.y * H
    );
    gradient.addColorStop(0, 'rgba(129,140,248,0.8)');
    gradient.addColorStop(1, 'rgba(6,182,212,0.8)');
    ctx.strokeStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(lmA.x * W, lmA.y * H);
    ctx.lineTo(lmB.x * W, lmB.y * H);
    ctx.stroke();
  });

  // Draw joints
  landmarks.forEach((lm, i) => {
    const x = lm.x * W, y = lm.y * H;
    const isTip = [4,8,12,16,20].includes(i);
    const r = isTip ? 7 : 4;
    // Glow
    ctx.beginPath();
    ctx.arc(x, y, r + 3, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? 'rgba(6,182,212,0.25)' : 'rgba(129,140,248,0.15)';
    ctx.fill();
    // Core
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = isTip ? '#06b6d4' : '#818cf8';
    ctx.fill();
  });
}

// ── Classify Gestures ────────────────────────────────────────
function isFingerUp(lm, tip, pip) {
  return lm[tip].y < lm[pip].y - 0.02;
}

function classifyGesture(lm) {
  const indexUp  = isFingerUp(lm, 8,  6);
  const middleUp = isFingerUp(lm, 12, 10);
  const ringUp   = isFingerUp(lm, 16, 14);
  const pinkyUp  = isFingerUp(lm, 20, 18);
  const thumbUp  = lm[4].x < lm[3].x - 0.02 || lm[4].x > lm[3].x + 0.02;

  const dIndexThumb  = dist(lm[8],  lm[4]);
  const dMiddleThumb = dist(lm[12], lm[4]);
  const dRingThumb   = dist(lm[16], lm[4]);

  const pinchIndex  = dIndexThumb  < pinchThresh;
  const pinchMiddle = dMiddleThumb < pinchThresh;
  const pinchRing   = dRingThumb   < pinchThresh;

  const allClosed = !indexUp && !middleUp && !ringUp && !pinkyUp;

  if (allClosed) return 'pause';
  if (pinchRing && !pinchIndex)  return 'scroll';
  if (pinchMiddle && !pinchIndex) return 'right_click';
  if (pinchIndex)  return 'left_click';
  return 'move';
}

// ── Main Results Handler ─────────────────────────────────────
function onResults(results) {
  updateFPS();

  // Resize canvas to match video display
  const vw = video.videoWidth  || 640;
  const vh = video.videoHeight || 480;
  if (canvas.width !== vw || canvas.height !== vh) {
    canvas.width  = vw;
    canvas.height = vh;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const sbRect  = sandboxArea.getBoundingClientRect();
  const hasHand = results.multiHandLandmarks && results.multiHandLandmarks.length > 0;

  handCountEl.textContent = hasHand ? results.multiHandLandmarks.length : 0;

  if (!hasHand) {
    if (handVisible) {
      handVisible = false;
      noHandOverlay.classList.remove('hidden');
      handCursor.style.display = 'none';
      trackingEl.textContent = 'OFF';
      gestureLabel.textContent = 'No Hand';
      gestureBadge.className = 'gesture-badge';
      stopGestureDrag();
      // Reset all indicators
      [giMove, giClick, giRightClick, giScroll, giPause].forEach(g => g.classList.remove('active'));
    }
    return;
  }

  // Hand detected
  if (!handVisible) {
    handVisible = true;
    noHandOverlay.classList.add('hidden');
    handCursor.style.display = 'block';
    trackingEl.textContent = 'ON';
    cameraDot.className = 'status-dot active';
    cameraText.textContent = 'Camera Active';
  }

  const lm      = results.multiHandLandmarks[0];
  const gesture = classifyGesture(lm);

  // --- Draw skeleton ---
  drawHand(lm);

  // --- Pointer tracking: use index finger tip (landmark 8) ---
  // Mirror X because video is mirrored
  const rawX = 1 - lm[8].x;
  const rawY = lm[8].y;

  // Apply smoothing (exponential moving average)
  const alpha = 1 - smoothing;
  smoothX = lerp(smoothX, rawX, alpha);
  smoothY = lerp(smoothY, rawY, alpha);

  // Map to sandbox coords with sensitivity boost
  const cx = clamp((smoothX - 0.5) * sensitivity + 0.5, 0, 1) * sbRect.width;
  const cy = clamp((smoothY - 0.5) * sensitivity + 0.5, 0, 1) * sbRect.height;

  // Move cursor
  handCursor.style.left = cx + 'px';
  handCursor.style.top  = cy + 'px';

  // ── Update cursor style & gesture indicators ──────────────
  handCursor.className = 'hand-cursor';
  [giMove, giClick, giRightClick, giScroll, giPause].forEach(g => g.classList.remove('active'));

  switch (gesture) {
    case 'move':
      gestureLabel.textContent = '☝️ Pointer Mode';
      gestureBadge.className   = 'gesture-badge active';
      giMove.classList.add('active');
      stopGestureDrag();
      break;

    case 'left_click':
      gestureLabel.textContent = '🤏 Left Click';
      gestureBadge.className   = 'gesture-badge clicking';
      handCursor.classList.add('clicking');
      giClick.classList.add('active');
      moveGestureDrag(cx, cy);

      if (lastGesture !== 'left_click') {
        // Pinch start — check for drag
        startGestureDrag(cx, cy);
        if (!gestureDragging && !clickDebounce) {
          clickDebounce = true;
          doSandboxClick(cx, cy, 'left');
          sendBridge({ type: 'left_click', x: smoothX, y: smoothY });
          setTimeout(() => { clickDebounce = false; }, DEBOUNCE_MS);
        }
      }
      break;

    case 'right_click':
      gestureLabel.textContent = '🖐️ Right Click';
      gestureBadge.className   = 'gesture-badge clicking';
      giRightClick.classList.add('active');
      stopGestureDrag();

      if (lastGesture !== 'right_click' && !rightClickDebounce) {
        rightClickDebounce = true;
        spawnRipple(cx, cy, 'right');
        pushNotif('🖱️ Right-clicked!');
        sendBridge({ type: 'right_click', x: smoothX, y: smoothY });
        setTimeout(() => { rightClickDebounce = false; }, DEBOUNCE_MS * 1.5);
      }
      break;

    case 'scroll': {
      gestureLabel.textContent = '🤘 Scroll Mode';
      gestureBadge.className   = 'gesture-badge active';
      handCursor.classList.add('scrolling');
      giScroll.classList.add('active');
      stopGestureDrag();

      if (prevScrollY !== null) {
        const dy = (smoothY - prevScrollY) * 1500;
        if (Math.abs(dy) > 2) {
          // Scroll the notifications list in sandbox as demo
          const notif = document.getElementById('notifications-list');
          if (notif) notif.scrollTop += dy * 0.3;
          sendBridge({ type: 'scroll', delta: dy, x: smoothX, y: smoothY });
        }
      }
      prevScrollY = smoothY;
      break;
    }

    case 'pause':
      gestureLabel.textContent = '✊ Paused';
      gestureBadge.className   = 'gesture-badge';
      handCursor.classList.add('paused');
      giPause.classList.add('active');
      stopGestureDrag();
      prevScrollY = null;
      break;
  }

  if (gesture !== 'scroll') prevScrollY = null;

  // Send move to desktop bridge (throttled — every frame)
  if (gesture === 'move' || gesture === 'left_click') {
    sendBridge({ type: 'move', x: smoothX, y: smoothY });
  }

  lastGesture = gesture;
}

// ── Camera Setup ─────────────────────────────────────────────
async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
    });
    video.srcObject = stream;
    await new Promise(r => video.onloadedmetadata = r);
    await video.play();

    cameraDot.className    = 'status-dot active';
    cameraText.textContent = 'Camera Active';
    pushNotif('📷 Camera connected');

    const camera = new Camera(video, {
      onFrame: async () => { await hands.send({ image: video }); },
      width: 1280, height: 720
    });
    await camera.start();

  } catch (err) {
    cameraDot.className    = 'status-dot error';
    cameraText.textContent = 'Camera Error';
    pushNotif('❌ Camera access denied');
    console.error('Camera error:', err);
    alert('Camera access is required. Please allow camera permissions and reload the page.\n\n' + err.message);
  }
}

// ── Sandbox Controls ─────────────────────────────────────────
document.getElementById('reset-sandbox-btn').addEventListener('click', () => {
  score = 0; clickCount = 0;
  scoreEl.textContent  = '0';
  clicksEl.textContent = '0';
  spawnBubbles(6);
  pushNotif('🔄 Sandbox reset!');
});

document.getElementById('add-bubbles-btn').addEventListener('click', () => {
  for (let i = 0; i < 4; i++) setTimeout(() => spawnBubble(), i * 80);
  pushNotif('🎯 Targets added!');
});

// ── Init ─────────────────────────────────────────────────────
(function init() {
  initDraggable();
  spawnBubbles(7);

  // Show loading status
  cameraDot.className    = 'status-dot';
  cameraText.textContent = 'Loading model…';
  pushNotif('⏳ Loading MediaPipe model…');

  setTimeout(() => {
    startCamera();
    pushNotif('✅ MediaPipe ready — show your hand!');
  }, 800);

  // Animate bubble stats to show liveness
  setInterval(() => {
    const fills = document.querySelectorAll('.mini-fill');
    fills.forEach(f => {
      const current = parseFloat(f.style.width) || 50;
      const next = clamp(current + (Math.random() * 16 - 8), 10, 99);
      f.style.width = next + '%';
      const row = f.closest('.stat-row');
      if (row) {
        const label = row.querySelector('span:last-child');
        if (label) label.textContent = Math.round(next) + '%';
      }
    });
  }, 2000);
})();
