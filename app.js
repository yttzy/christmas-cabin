// ============================================================================
// app.js — 2K Cycles Cinema Layered Stage + High-DPI Dynamic Effects
// + First-Person 3D Realistic Page-Turn Vintage Polaroid Album
// Zero aliasing, zero blocky primitives, 60fps smooth on Desktop/Tablet/Mobile
// ============================================================================

import { CabinAudio } from './audio.js?v=12';
import {
  loadAllPhotos,
  savePhotoRecord,
  deletePhotoRecord,
  processUploadedImage,
  formatTodayDate,
} from './album.js?v=2';

const audio = new CabinAudio();
const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const isLowCore = (navigator.hardwareConcurrency || 8) <= 4;
// Cap Canvas DPR to 1.0 on touch/low-core devices and 1.25 max on high-DPI desktop
// Reduces pixel fill-rate & GPU texture RAM by 61%–75% with zero visual loss on soft glow FX!
const DPR = isTouchDevice || isLowCore ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.25);

// ---- DOM References ----
const viewport = document.getElementById('viewport');
const stageCamera = document.getElementById('stage-camera');
const stageWorld = document.getElementById('stage-world');
const layerSky = document.getElementById('layer-sky');
const auroraShimmer = document.getElementById('aurora-shimmer');
const layerFg = document.getElementById('layer-fg');
const layerTreeOff = document.getElementById('layer-tree-off');
const layerFireOff = document.getElementById('layer-fire-off');
const canvasOutside = document.getElementById('canvas-outside');
const canvasIndoor = document.getElementById('canvas-indoor');
const hotspotsLayer = document.getElementById('hotspots-layer');

const ctxOut = canvasOutside.getContext('2d');
const ctxIn = canvasIndoor.getContext('2d');

const loadingOverlay = document.getElementById('loading-overlay');
const loaderBar = document.getElementById('loader-bar');
const loaderStatus = document.getElementById('loader-status');

const btnResetView = document.getElementById('btn-reset-view');
const mobilePanHint = document.getElementById('mobile-pan-hint');
const hoverTooltip = document.getElementById('hover-tooltip');
const toastEl = document.getElementById('toast');
const hudDock = document.getElementById('hud-dock');
const wakeHudBtn = document.getElementById('wake-hud-btn');
const pureClock = document.getElementById('pure-clock');
const pureClockTime = document.getElementById('pure-clock-time');
const pureClockDate = document.getElementById('pure-clock-date');

// 12 HUD Controls
const btnTreeLights = document.getElementById('btn-tree-lights');
const btnBloom = document.getElementById('btn-bloom');
const fireSlider = document.getElementById('fire-slider');
const fireValEl = document.getElementById('fire-val');
const btnMagic = document.getElementById('btn-magic');
const btnAurora = document.getElementById('btn-aurora');
const btnSleigh = document.getElementById('btn-sleigh');
const btnFireAudio = document.getElementById('btn-fire-audio');
const btnMusicBox = document.getElementById('btn-musicbox');
const btnBgm = document.getElementById('btn-bgm');
const btnGifts = document.getElementById('btn-gifts');
const btnPure = document.getElementById('btn-pure');
const btnCard = document.getElementById('btn-card');
const btnAlbum = document.getElementById('btn-album');

// First-Person 3D Album Elements
const albumOverlay = document.getElementById('album-overlay');
const albumClose = document.getElementById('album-close');
const bookPageIndicator = document.getElementById('book-page-indicator');
const bookStage = document.getElementById('book-stage');
const book3d = document.getElementById('book-3d');
const bookSheets = document.getElementById('book-sheets');
const bookPrev = document.getElementById('book-prev');
const bookNext = document.getElementById('book-next');
const albumUploadInput = document.getElementById('album-upload-input');

// Pick-Up Lightbox Elements
const lightboxModal = document.getElementById('lightbox-modal');
const lightboxClose = document.getElementById('lightbox-close');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxDate = document.getElementById('lightbox-date');
const lightboxCaption = document.getElementById('lightbox-caption');
const lightboxDelete = document.getElementById('lightbox-delete');
const pickupSavedTip = document.getElementById('pickup-saved-tip');

// Unified Cinema Push-In, Loop & Pre-Reversed Exit Closeup Elements
const closeupOverlay = document.getElementById('closeup-overlay');
const closeupStage = document.getElementById('closeup-stage');
const closeupVideoIn = document.getElementById('closeup-video-in');
const closeupVideoLoop = document.getElementById('closeup-video-loop');
const closeupVideoOut = document.getElementById('closeup-video-out');
const carouselSparkleCanvas = document.getElementById('carousel-sparkle-canvas');
const closeupCloseBtn = document.getElementById('closeup-close-btn');
const closeupTip = document.getElementById('closeup-tip');
const ctxCar = carouselSparkleCanvas.getContext('2d');

// Holiday Card Elements
const cardModal = document.getElementById('card-modal');
const cardClose = document.getElementById('card-close');
const cdDays = document.getElementById('cd-days');
const cdHours = document.getElementById('cd-hours');
const cdMins = document.getElementById('cd-mins');
const cdSecs = document.getElementById('cd-secs');
const xmasWishText = document.getElementById('xmas-wish-text');
const btnNextWish = document.getElementById('btn-next-wish');

// ---- Toast Helper ----
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 1800);
}

// ---- Hover Tooltip Helper (300ms gentle fade-in, instant hide on click/leave) ----
let hoverTooltipTimer = null;
function hideHoverTooltip() {
  clearTimeout(hoverTooltipTimer);
  hoverTooltipTimer = null;
  hoverTooltip.classList.remove('visible');
}

// ---- Global Scene State (Manual 3-State Tree Machine: 0=OFF, 1=WARM_ON, 2=COLOR_TWINKLE) ----
const state = {
  treeLightMode: 0, // Strictly 0 (OFF) on initial load — never auto-lights!
  treeAnimating: false,
  treeSweepProgress: 0, // 0..1 bottom-up reveal progress
  treeStarFlash: 0,     // 0..1 star topper burst at end of sweep
  bloomMode: 1,     // 1=soft starburst, 2=radiant starburst, 0=off
  fireLevel: 0.68,  // 0.0 .. 1.0
  magicEnabled: true,
  magicBurst: 0,
  auroraEnabled: true,
  fireAudioOn: false,
  musicBoxOn: false,
  bgmOn: false,
  bgmUserPaused: false,
  giftsOpen: false,
  carouselSpinning: false,
  carouselCloseupOpen: false,
  carouselStartedMusic: false,
  pureMode: false,
  albumOpen: false,
  // Performance & Adaptive Lite Mode (auto-engages if first-2s real FPS < 35)
  perfLite: false,
  outsideRect: { x: 0.57, y: 0.17, w: 0.20, h: 0.52 },
  // Camera / Parallax / Mobile Pan
  stageW: 1920,
  stageH: 1080,
  panX: 0,
  targetPanX: 0,
  maxPanX: 0,
  parallaxX: 0,
  parallaxY: 0,
  zoomActive: false,
  zoomOriginCss: '77.5% 78.5%',
  zoomScale: 1,
};

// Projected coordinates loaded from Blender scene_coords.json
let sceneCoords = {
  hotspots: {
    tree: { x: 0.08, y: 0.04, w: 0.38, h: 0.86 },
    fireplace: { x: 0.465, y: 0.577, w: 0.155, h: 0.238 },
    window: { x: 0.676, y: 0.143, w: 0.175, h: 0.52 },
    cat: { x: 0.483, y: 0.784, w: 0.125, h: 0.116 },
    album: { x: 0.72, y: 0.755, w: 0.11, h: 0.06 },
    musicbox: { x: 0.766, y: 0.735, w: 0.04, h: 0.045 },
    carousel: { x: 0.613, y: 0.654, w: 0.065, h: 0.127 },
    gifts: [
      { x: 0.221, y: 0.844, w: 0.05, h: 0.095 },
      { x: 0.264, y: 0.863, w: 0.05, h: 0.075 },
      { x: 0.305, y: 0.846, w: 0.048, h: 0.085 },
      { x: 0.337, y: 0.856, w: 0.054, h: 0.082 },
      { x: 0.379, y: 0.836, w: 0.045, h: 0.092 },
    ],
    star: { x: 0.287, y: 0.01, w: 0.065, h: 0.095 },
    candles: [
      { x: 0.453, y: 0.39, w: 0.005, h: 0.012 },
      { x: 0.63, y: 0.39, w: 0.005, h: 0.012 },
    ],
  },
  sparkles: [],
};

// ---- Load Brightened Warm Festive Santa & Reindeer Sleigh Sprites ----
const sleighFrames = [];
for (let i = 0; i < 2; i++) {
  const img = new Image();
  img.src = `./assets/sleigh/sleigh_nb3_${i}.webp?v=5`;
  sleighFrames.push(img);
}

// ---- Preload Core Layered Images & Coordinates ----
async function initAssets() {
  loaderBar.style.width = '25%';
  try {
    const resp = await fetch('./assets/layers/scene_coords.json?v=11');
    if (resp.ok) {
      sceneCoords = await resp.json();
    }
  } catch (e) {
    console.warn('[Cabin] Fallback coords used:', e);
  }
  loaderBar.style.width = '55%';

  const waitImg = (img) =>
    new Promise((res) => {
      if (img.complete && img.naturalWidth > 0) return res();
      img.onload = res;
      img.onerror = res;
    });

  await Promise.all([waitImg(layerSky), waitImg(layerTreeOff), waitImg(layerFg), waitImg(sleighFrames[0])]);
  loaderBar.style.width = '100%';
  loaderStatus.textContent = '欢迎回到圣诞小屋 ✦';

  buildHotspots();
  initParticles();
  applyFireLevel(state.fireLevel);
  layoutStage();

  // Browser Autoplay Policy requires a user gesture before sound can start.
  // On the very first tap/click anywhere, gently fade in ambient fireplace crackle only (music box stays manual).
  let ambientAutoStarted = false;
  const startAmbientOnFirstGesture = (e) => {
    if (ambientAutoStarted) return;
    ambientAutoStarted = true;
    window.removeEventListener('pointerdown', startAmbientOnFirstGesture, true);
    if (e.target && e.target.closest && e.target.closest('#btn-fire-audio')) return;
    if (!state.fireAudioOn) {
      state.fireAudioOn = true;
      btnFireAudio.classList.add('active');
      audio.setFireplaceSound(true);
    }
  };
  window.addEventListener('pointerdown', startAmbientOnFirstGesture, { capture: true, passive: true });

  // Delay optional carousel MP4 warm-cache until 4.5s after first paint (skip on mobile/low-core to save data)
  if (!isTouchDevice && !isLowCore) {
    window.setTimeout(() => {
      ['./assets/closeup_carousel_in.mp4', './assets/closeup_carousel_loop.mp4', './assets/closeup_carousel_out.mp4'].forEach((u) => {
        fetch(u).catch(() => {});
      });
    }, 4500);
  }

  window.setTimeout(() => {
    loadingOverlay.classList.add('hidden');
    fpsMonitorStart = performance.now();
    showToast('🔥 轻点画面任意处，开启温暖壁炉声与背景配乐');
    if (window.innerWidth < window.innerHeight) {
      mobilePanHint.classList.remove('hidden');
      window.setTimeout(() => mobilePanHint.classList.add('hidden'), 4800);
    }
  }, 260);

  // Auto-play background music 2 seconds after opening the page
  window.setTimeout(async () => {
    if (state.bgmUserPaused || state.bgmOn) return;
    const ok = await audio.startBgm();
    if (ok) {
      setBgmButtonUI(true);
      showToast('🎧 正在播放背景配乐：Differences (Prod. Lhb)');
    } else {
      // Browser autoplay policy blocked before first gesture -> start seamlessly on first tap/click
      const resumeOnGesture = async () => {
        window.removeEventListener('pointerdown', resumeOnGesture);
        window.removeEventListener('keydown', resumeOnGesture);
        if (state.bgmUserPaused || state.bgmOn) return;
        const started = await audio.startBgm();
        if (started) {
          setBgmButtonUI(true);
          showToast('🎧 已开启背景配乐：Differences (Prod. Lhb)');
        }
      };
      window.addEventListener('pointerdown', resumeOnGesture, { once: true, passive: true });
      window.addEventListener('keydown', resumeOnGesture, { once: true, passive: true });
    }
  }, 2000);
}

// ---- Stage 21:9 Native Ultrawide Full-Bleed Sizing (Zero Black Bars, Zero Vertical Crop!) ----
function layoutStage() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const targetRatio = 21 / 9; // 3360 x 1440 native cinema canvas
  const viewRatio = vw / vh;

  let w, h;
  if (viewRatio <= targetRatio) {
    // 16:9, 16:10, 19:9 (with address bar), 21:9, and portrait mobile:
    // Lock height to viewport (+1.5% subtle parallax margin) so top star & bottom rug NEVER crop!
    h = vh * 1.015;
    w = h * targetRatio;
    if (viewRatio >= 1.25) {
      // Desktop / landscape tablet: centered cleanly; extra left/right emerald walls crop naturally
      state.maxPanX = 0;
      state.targetPanX = 0;
      mobilePanHint.classList.add('hidden');
    } else {
      // Portrait mobile: pan smoothly across the core 16:9 cabin without drifting into empty side walls
      const coreCabinW = h * (16 / 9);
      state.maxPanX = Math.max(0, (coreCabinW - vw) * 0.5);
      state.targetPanX = Math.max(-state.maxPanX, Math.min(state.maxPanX, state.targetPanX));
    }
  } else {
    // Extreme ultrawide (> 21:9): fill full width centered
    w = vw * 1.015;
    h = w / targetRatio;
    state.maxPanX = 0;
    state.targetPanX = 0;
    mobilePanHint.classList.add('hidden');
  }

  state.stageW = w;
  state.stageH = h;
  stageWorld.style.width = `${w}px`;
  stageWorld.style.height = `${h}px`;

  // High-DPI Crisp Canvas Backing Store:
  // 1) Indoor canvas capped at DPR <= 1.25 (1.0 on touch/low-core)
  const cw = Math.round(w * DPR);
  const ch = Math.round(h * DPR);
  if (canvasIndoor.width !== cw || canvasIndoor.height !== ch) {
    canvasIndoor.width = cw;
    canvasIndoor.height = ch;
  }

  // 2) Outside canvas cropped strictly to the arched window box (~90% smaller GPU texture!)
  const win = sceneCoords.hotspots.window || { x: 0.609, y: 0.21, w: 0.123, h: 0.453 };
  const padX = 0.036;
  const padY = 0.036;
  const ox = Math.max(0, win.x - padX);
  const oy = Math.max(0, win.y - padY);
  const ow = Math.min(1 - ox, win.w + padX * 2);
  const oh = Math.min(1 - oy, win.h + padY * 2);
  state.outsideRect = { x: ox, y: oy, w: ow, h: oh };

  canvasOutside.style.left = `${(ox * 100).toFixed(3)}%`;
  canvasOutside.style.top = `${(oy * 100).toFixed(3)}%`;
  canvasOutside.style.width = `${(ow * 100).toFixed(3)}%`;
  canvasOutside.style.height = `${(oh * 100).toFixed(3)}%`;
  const ocw = Math.max(64, Math.round(w * ow * DPR));
  const och = Math.max(64, Math.round(h * oh * DPR));
  if (canvasOutside.width !== ocw || canvasOutside.height !== och) {
    canvasOutside.width = ocw;
    canvasOutside.height = och;
  }
}
window.addEventListener('resize', layoutStage);

// ---- Precision Interactive Hotspots on 2K Plate ----
function buildHotspots() {
  hotspotsLayer.innerHTML = '';
  const hs = sceneCoords.hotspots;

  // Align #aurora-shimmer directly over the projected window box (works on both 16:9 and 21:9!)
  if (hs.window && auroraShimmer) {
    auroraShimmer.style.left = `${(hs.window.x - 0.01) * 100}%`;
    auroraShimmer.style.top = `${(hs.window.y - 0.02) * 100}%`;
    auroraShimmer.style.width = `${(hs.window.w + 0.02) * 100}%`;
    auroraShimmer.style.height = `${(hs.window.h + 0.04) * 100}%`;
  }

  const defs = [
    // Background larger zones first, smaller foreground props on top (higher z-index)
    { id: 'hs-tree', box: hs.tree || { x: 0.16, y: 0.08, w: 0.28, h: 0.72 }, label: '🎄 点击切换圣诞树灯', z: 2, onClick: toggleTreeLights },
    { id: 'hs-window', box: hs.window, label: '🦌 点击召唤圣诞老人驯鹿雪橇', z: 3, onClick: triggerSantaSleigh },
    { id: 'hs-fireplace', box: hs.fireplace, label: '🔥 点击切换壁炉炉火', z: 3, onClick: toggleFireplaceClick },
    // Stockings easter egg (inspired by reference video 00:14!)
    { id: 'hs-stockings', box: hs.stockings || { x: 0.44, y: 0.47, w: 0.21, h: 0.10 }, label: '🧦 点击圣诞袜释放节日彩带！', z: 4, onClick: triggerStockingBurst },
    { id: 'hs-cat', box: hs.cat, label: '🐱 轻点抚摸熟睡橘猫', z: 5, onClick: triggerCatPet },
    { id: 'hs-carousel', box: hs.carousel, label: '🎠 点击丝滑拉近欣赏复古旋转木马', z: 5, onClick: () => openCinemaCloseup('carousel') },
    { id: 'hs-nutcracker', box: hs.nutcracker || { x: 0.75, y: 0.62, w: 0.05, h: 0.13 }, label: '💂 点击拉近欣赏胡桃夹子敬礼互动', z: 6, onClick: () => openCinemaCloseup('nutcracker') },
    { id: 'hs-musicbox', box: hs.musicbox || { x: 0.71, y: 0.69, w: 0.045, h: 0.055 }, label: '🎵 点击拉近开盖欣赏发光八音盒', z: 6, onClick: () => openCinemaCloseup('musicbox') },
    { id: 'hs-album', box: hs.album || { x: 0.68, y: 0.72, w: 0.11, h: 0.07 }, label: '📖 点击第一人称翻开复古拍立得相册', z: 7, onClick: openFirstPersonAlbum },
  ];

  // 5 Tree Gift Boxes
  (hs.gifts || []).forEach((gbox, idx) => {
    if (!gbox) return;
    defs.push({
      id: `hs-gift-${idx}`,
      box: gbox,
      label: `🎁 点击拆开第 ${idx + 1} 个圣诞礼盒`,
      z: 6,
      onClick: (el) => triggerSingleGift(idx, gbox, el),
    });
  });

  defs.forEach((d) => {
    if (!d.box) return;
    const el = document.createElement('div');
    el.id = d.id;
    el.className = 'hotspot';
    el.style.left = `${d.box.x * 100}%`;
    el.style.top = `${d.box.y * 100}%`;
    el.style.width = `${d.box.w * 100}%`;
    el.style.height = `${d.box.h * 100}%`;
    el.style.zIndex = String(d.z);

    // Desktop hover tooltip (300ms gentle delay, instant hide on click/leave)
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(hoverTooltipTimer);
      hoverTooltip.textContent = d.label;
      hoverTooltip.style.left = `${e.clientX}px`;
      hoverTooltip.style.top = `${e.clientY}px`;
      hoverTooltipTimer = window.setTimeout(() => {
        hoverTooltip.classList.add('visible');
      }, 300);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      hoverTooltip.style.left = `${e.clientX}px`;
      hoverTooltip.style.top = `${e.clientY}px`;
    });
    el.addEventListener('pointerleave', () => {
      hideHoverTooltip();
    });

    // Clean Tap / Click (ignores mobile pan drags)
    let downPos = null;
    el.addEventListener('pointerdown', (e) => {
      hideHoverTooltip();
      downPos = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    el.addEventListener('pointerup', (e) => {
      if (!downPos) return;
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      const dt = performance.now() - downPos.t;
      downPos = null;
      if (dist < 12 && dt < 450) {
        e.stopPropagation();
        hideHoverTooltip();
        d.onClick(el);
      }
    });

    hotspotsLayer.appendChild(el);
  });
}

// ---- Viewport Pointer Pan (Mobile/Tablet) & Mouse Parallax (Desktop) ----
let panDrag = null;
viewport.addEventListener('pointerdown', (e) => {
  if (state.albumOpen) return;
  panDrag = { id: e.pointerId, x: e.clientX, startPan: state.targetPanX };
});
viewport.addEventListener('pointermove', (e) => {
  if (state.albumOpen) return;
  if (e.pointerType === 'mouse') {
    state.parallaxX = (e.clientX / window.innerWidth) * 2 - 1;
    state.parallaxY = (e.clientY / window.innerHeight) * 2 - 1;
  }
  if (panDrag && panDrag.id === e.pointerId && state.maxPanX > 0) {
    const dx = e.clientX - panDrag.x;
    state.targetPanX = Math.max(-state.maxPanX, Math.min(state.maxPanX, panDrag.startPan + dx));
  }
});
viewport.addEventListener('pointerup', () => { panDrag = null; });
viewport.addEventListener('pointercancel', () => { panDrag = null; });

// ---- High-DPI Particle & Special Effects Engine ----
const snowParticles = [];
const magicParticles = [];
const sleighTrail = [];
const sleighArcPath = [];
const fireEmbers = [];
const burstFX = []; // Confetti ribbons, hearts, musical notes, sparkles

const sleighState = {
  active: false,
  t: 0,
  duration: 5.2,
  frameTimer: 0,
  frameIdx: 0,
};

function initParticles() {
  const win = sceneCoords.hotspots.window || { x: 0.61, y: 0.21, w: 0.125, h: 0.45 };
  const flm = sceneCoords.hotspots.flame || { x: 0.50, y: 0.62, w: 0.056, h: 0.12 };

  snowParticles.length = 0;
  for (let i = 0; i < 165; i++) {
    snowParticles.push({
      x: (win.x - 0.015) + Math.random() * (win.w + 0.03),
      y: (win.y - 0.02) + Math.random() * (win.h + 0.04),
      r: 0.9 + Math.random() * 2.4,
      vy: 0.022 + Math.random() * 0.042,
      vx: -0.006 + Math.random() * 0.012,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.6,
    });
  }

  magicParticles.length = 0;
  for (let i = 0; i < 95; i++) {
    magicParticles.push({
      x: 0.12 + Math.random() * 0.76,
      y: 0.08 + Math.random() * 0.84,
      r: 1.0 + Math.random() * 2.6,
      vy: -(0.008 + Math.random() * 0.018),
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.65,
    });
  }

  fireEmbers.length = 0;
  for (let i = 0; i < 28; i++) {
    fireEmbers.push({
      x: flm.x + Math.random() * flm.w,
      y: flm.y + flm.h * (0.45 + Math.random() * 0.45),
      vy: -(0.03 + Math.random() * 0.055),
      vx: (Math.random() - 0.5) * 0.010,
      life: Math.random(),
      r: 1.1 + Math.random() * 2.0,
    });
  }
}

function spawnBurst(cx, cy, kind, count = 22) {
  const palette =
    kind === 'confetti'
      ? ['#e63946', '#2ec4b6', '#ffd166', '#ff9f1c', '#fff3cf']
      : kind === 'heart'
      ? ['#ffb3c1', '#ffd6a5', '#ffe5ec']
      : kind === 'note'
      ? ['#ffe08a', '#ffd166', '#fff2cc']
      : ['#ffe599', '#ffc857', '#fff8dc', '#ff9f43'];

  for (let i = 0; i < count; i++) {
    const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * (kind === 'confetti' ? 1.5 : Math.PI * 1.6);
    const spd = (kind === 'heart' || kind === 'note')
      ? 0.03 + Math.random() * 0.045
      : 0.05 + Math.random() * 0.14;
    burstFX.push({
      kind,
      x: cx + (Math.random() - 0.5) * 0.03,
      y: cy + (Math.random() - 0.5) * 0.02,
      vx: Math.cos(ang) * spd * 0.75,
      vy: Math.sin(ang) * spd - (kind === 'confetti' ? 0.05 : 0.02),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 8,
      size: kind === 'confetti' ? 4 + Math.random() * 5 : 10 + Math.random() * 8,
      color: palette[Math.floor(Math.random() * palette.length)],
      life: 1.0,
      decay: 0.45 + Math.random() * 0.45,
      char: kind === 'heart' ? (i % 3 === 0 ? 'Zzz' : '♥') : kind === 'note' ? (i % 2 === 0 ? '♪' : '♫') : '✦',
    });
  }
}

// ============================================================================
// Pre-Baked Offscreen Sprite Stamp Cache (Zero Per-Frame Gradients or shadowBlur!)
// Pre-renders glow dots, snowflakes, hearth flame, candle halos, and diamond
// cross starbursts once at startup (< 3ms), then stamps via ultra-fast drawImage!
// ============================================================================
function makeRadialSprite(size, stops) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  const half = size * 0.5;
  const g = gctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, col] of stops) g.addColorStop(offset, col);
  gctx.fillStyle = g;
  gctx.fillRect(0, 0, size, size);
  return c;
}

function makeFlameTongueSprite() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const gctx = c.getContext('2d');
  const g = gctx.createLinearGradient(32, 128, 32, 0);
  g.addColorStop(0, 'rgba(255, 226, 132, 0.92)');
  g.addColorStop(0.55, 'rgba(255, 130, 32, 0.72)');
  g.addColorStop(1, 'rgba(255, 72, 12, 0)');
  gctx.fillStyle = g;
  gctx.beginPath();
  gctx.moveTo(4, 128);
  gctx.quadraticCurveTo(14, 58, 32, 0);
  gctx.quadraticCurveTo(50, 58, 60, 128);
  gctx.closePath();
  gctx.fill();
  return c;
}

function makeStarburstSprite(rgbStr) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  const half = size * 0.5;
  const rayLen = half * 0.96;

  gctx.translate(half, half);

  // 1. Radiant jewel halo
  const haloR = rayLen * 0.36;
  const g = gctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
  g.addColorStop(0, 'rgba(255, 254, 248, 1)');
  g.addColorStop(0.24, 'rgba(255, 244, 214, 0.82)');
  g.addColorStop(0.55, `rgba(${rgbStr}, 0.42)`);
  g.addColorStop(1, `rgba(${rgbStr}, 0)`);
  gctx.fillStyle = g;
  gctx.beginPath();
  gctx.arc(0, 0, haloR, 0, Math.PI * 2);
  gctx.fill();

  const drawCross = (len, baseW, alphaScale) => {
    const gh = gctx.createLinearGradient(-len, 0, len, 0);
    gh.addColorStop(0, `rgba(${rgbStr}, 0)`);
    gh.addColorStop(0.32, `rgba(${rgbStr}, ${0.42 * alphaScale})`);
    gh.addColorStop(0.46, `rgba(255, 248, 232, ${0.92 * alphaScale})`);
    gh.addColorStop(0.5, `rgba(255, 255, 252, ${alphaScale})`);
    gh.addColorStop(0.54, `rgba(255, 248, 232, ${0.92 * alphaScale})`);
    gh.addColorStop(0.68, `rgba(${rgbStr}, ${0.42 * alphaScale})`);
    gh.addColorStop(1, `rgba(${rgbStr}, 0)`);
    gctx.fillStyle = gh;
    gctx.beginPath();
    gctx.moveTo(-len, 0);
    gctx.lineTo(0, -baseW);
    gctx.lineTo(len, 0);
    gctx.lineTo(0, baseW);
    gctx.closePath();
    gctx.fill();

    const gv = gctx.createLinearGradient(0, -len, 0, len);
    gv.addColorStop(0, `rgba(${rgbStr}, 0)`);
    gv.addColorStop(0.32, `rgba(${rgbStr}, ${0.42 * alphaScale})`);
    gv.addColorStop(0.46, `rgba(255, 248, 232, ${0.92 * alphaScale})`);
    gv.addColorStop(0.5, `rgba(255, 255, 252, ${alphaScale})`);
    gv.addColorStop(0.54, `rgba(255, 248, 232, ${0.92 * alphaScale})`);
    gv.addColorStop(0.68, `rgba(${rgbStr}, ${0.42 * alphaScale})`);
    gv.addColorStop(1, `rgba(${rgbStr}, 0)`);
    gctx.fillStyle = gv;
    gctx.beginPath();
    gctx.moveTo(0, -len);
    gctx.lineTo(baseW, 0);
    gctx.lineTo(0, len);
    gctx.lineTo(-baseW, 0);
    gctx.closePath();
    gctx.fill();
  };

  // 2. Primary horizontal & vertical diamond cross rays
  drawCross(rayLen, 3.6, 1.0);
  // 3. Delicate 45-deg diagonal cross rays
  gctx.rotate(Math.PI * 0.25);
  drawCross(rayLen * 0.48, 2.2, 0.78);

  // 4. Pinpoint warm-white center
  gctx.fillStyle = 'rgba(255, 255, 250, 1)';
  gctx.beginPath();
  gctx.arc(0, 0, 3.0, 0, Math.PI * 2);
  gctx.fill();

  return c;
}

const SPRITES = {
  snow: makeRadialSprite(32, [
    [0, 'rgba(255, 255, 255, 1)'],
    [0.45, 'rgba(215, 240, 255, 0.45)'],
    [1, 'rgba(215, 240, 255, 0)'],
  ]),
  dust: makeRadialSprite(32, [
    [0, 'rgba(255, 248, 218, 1)'],
    [0.4, 'rgba(255, 206, 110, 0.48)'],
    [1, 'rgba(255, 206, 110, 0)'],
  ]),
  sleighTrail: makeRadialSprite(32, [
    [0, 'rgba(255, 250, 220, 1)'],
    [0.4, 'rgba(255, 198, 92, 0.55)'],
    [1, 'rgba(255, 198, 92, 0)'],
  ]),
  flameGlow: makeRadialSprite(128, [
    [0, 'rgba(255, 200, 96, 1)'],
    [0.45, 'rgba(255, 118, 28, 0.54)'],
    [1, 'rgba(255, 90, 15, 0)'],
  ]),
  candleGlow: makeRadialSprite(48, [
    [0, 'rgba(255, 232, 150, 1)'],
    [1, 'rgba(255, 180, 70, 0)'],
  ]),
  flameTongue: makeFlameTongueSprite(),
  starbursts: {},
};

function getStarburstSprite(rgbStr) {
  if (!SPRITES.starbursts[rgbStr]) {
    SPRITES.starbursts[rgbStr] = makeStarburstSprite(rgbStr);
  }
  return SPRITES.starbursts[rgbStr];
}

// ---- Ultra-Fast Sprite-Stamped Starburst (Zero Per-Frame Gradient Allocation!) ----
function drawCrispCrossStarburst(
  ctx,
  x,
  y,
  coreR,
  rayLen,
  alpha,
  rgbStr = '255, 214, 128',
  eightPoint = true,
  rotAngle = 0,
  haloOverrideR = 0
) {
  if (alpha <= 0.02 || rayLen <= 1) return;
  const sprite = getStarburstSprite(rgbStr);
  const drawSize = Math.max(rayLen * 2.08, haloOverrideR * 2.1);
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(x, y);
  if (rotAngle !== 0) ctx.rotate(rotAngle);
  ctx.drawImage(sprite, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
  ctx.restore();
}

// ---- Interaction Actions ----
// ---- Manual 3-State Christmas Tree Lighting State Machine ----
// State 0 (OFF) -> Click 1: 1.1s Bottom-Up Wave Sweep -> State 1 (WARM_ON)
// State 1 (WARM_ON) -> Click 2: Festive Multi-Color Twinkle -> State 2 (COLOR_TWINKLE)
// State 2 (COLOR_TWINKLE) -> Click 3: 0.5s Gentle Fade Out -> State 0 (OFF)
function setLitLayerMask(progress) {
  if (progress >= 1) {
    layerFg.style.maskImage = 'none';
    layerFg.style.webkitMaskImage = 'none';
    return;
  }
  // Reveal smoothly from tree base (y=92%) up to tree star topper (y=0%) with soft 18% feather
  const edgePct = Math.round(progress * 116);
  const feather = 18;
  const solidEnd = Math.max(0, edgePct - feather);
  const grad = `linear-gradient(to top, rgba(0,0,0,1) 0%, rgba(0,0,0,1) ${solidEnd}%, rgba(0,0,0,0) ${edgePct}%)`;
  layerFg.style.maskImage = grad;
  layerFg.style.webkitMaskImage = grad;
}

function toggleTreeLights() {
  // Ignore accidental clicks during the 1.1s bottom-up lighting animation
  if (state.treeAnimating) return;
  const lbl = btnTreeLights.querySelector('.lbl');

  if (state.treeLightMode === 0) {
    // State 0 -> State 1: 1.1s bottom-up wave reveal + 01_tree_light_on.mp3
    state.treeAnimating = true;
    state.treeLightMode = 1;
    state.treeSweepProgress = 0;
    state.treeStarFlash = 0;
    btnTreeLights.classList.add('active');
    if (lbl) lbl.textContent = '星光璀璨';

    audio.playTreeLightOn();
    showToast('🎄 暖金流光自下而上点亮圣诞树……');

    // Disable opacity transition during sweep so mask does the smooth reveal cleanly
    layerFg.style.transition = 'none';
    layerFg.style.opacity = '1';
    setLitLayerMask(0);

    const startMs = performance.now();
    const durationMs = 1100;
    function stepSweep(nowMs) {
      const raw = Math.min(1, (nowMs - startMs) / durationMs);
      // Smooth ease-out curve
      const eased = 1 - Math.pow(1 - raw, 2.2);
      state.treeSweepProgress = eased;
      setLitLayerMask(eased);

      if (raw < 1) {
        requestAnimationFrame(stepSweep);
      } else {
        state.treeAnimating = false;
        state.treeSweepProgress = 1;
        state.treeStarFlash = 1.0;
        setLitLayerMask(1);
        layerFg.style.transition = 'opacity 0.5s ease';
        const starBox = sceneCoords.hotspots.star;
        if (starBox) {
          spawnBurst(starBox.x + starBox.w * 0.5, starBox.y + starBox.h * 0.52, 'sparkle', 16);
        }
      }
    }
    requestAnimationFrame(stepSweep);
  } else if (state.treeLightMode === 1) {
    // State 1 -> State 2: Festive Multi-Color Twinkle + 02_tree_sparkle.mp3
    // Keep lit-plate opacity locked at 1.0 so room walls/bookshelf/rug never darken on toggle!
    state.treeLightMode = 2;
    btnTreeLights.classList.add('active');
    if (lbl) lbl.textContent = '彩灯闪烁';
    layerFg.style.transition = 'opacity 0.5s ease';
    layerFg.style.opacity = '1';
    audio.playTreeSparkle();
    showToast('🎄 圣诞彩灯欢快闪烁模式已开启！');
  } else {
    // State 2 -> State 0: 0.5s gentle fade out back to OFF
    state.treeLightMode = 0;
    state.treeSweepProgress = 0;
    btnTreeLights.classList.remove('active');
    if (lbl) lbl.textContent = '星光璀璨';
    layerFg.style.transition = 'opacity 0.5s ease';
    layerFg.style.opacity = '0';
    audio.playClick();
    showToast('🎄 圣诞树灯已温柔熄灭');
  }
}

function toggleBloom() {
  audio.playClick();
  state.bloomMode = (state.bloomMode + 1) % 3;
  btnBloom.classList.toggle('active', state.bloomMode !== 0);
  if (state.bloomMode === 1) showToast('✨ 暖金星芒：电影柔光');
  else if (state.bloomMode === 2) showToast('✨ 暖金星芒：璀璨十字星光');
  else showToast('✨ 已关闭叠加星芒闪烁');
}

function applyFireLevel(level01) {
  state.fireLevel = Math.max(0, Math.min(1, level01));
  const pct = Math.round(state.fireLevel * 100);
  fireSlider.value = String(pct);
  fireValEl.textContent = `${pct}%`;
  fireSlider.style.background = `linear-gradient(90deg, #ff7b29 0%, #f5c97a ${pct}%, rgba(255,235,196,0.18) ${pct}%)`;

  // Smoothly blend real Cycles fire-off plate as fire dims toward 0%
  // At 68%..100%, full Cycles fire glow shines; below 68%, fire-off blends in smoothly
  const offOpacity = state.fireLevel >= 0.68 ? 0 : Math.pow(1 - state.fireLevel / 0.68, 1.15);
  layerFireOff.style.opacity = offOpacity.toFixed(3);
  audio.setFireplaceLevel(state.fireLevel);
}

function toggleFireplaceClick() {
  audio.playClick();
  if (state.fireLevel > 0.08) {
    applyFireLevel(0);
    showToast('🔥 壁炉炉火已暂熄');
  } else {
    applyFireLevel(0.72);
    showToast('🔥 壁炉重新燃起温暖炉火');
  }
}

function toggleMagicDust() {
  state.magicEnabled = !state.magicEnabled;
  btnMagic.classList.toggle('active', state.magicEnabled);
  if (state.magicEnabled) {
    state.magicBurst = 1.0;
    audio.playMagicBurst();
    spawnBurst(0.32, 0.45, 'sparkle', 26);
    spawnBurst(0.55, 0.62, 'sparkle', 20);
    showToast('🌟 星光魔法已释放，暖金星尘在屋内飞舞');
  } else {
    audio.playClick();
    showToast('🌟 已收起室内魔法星尘');
  }
}

function toggleAurora() {
  audio.playClick();
  state.auroraEnabled = !state.auroraEnabled;
  btnAurora.classList.toggle('active', state.auroraEnabled);
  auroraShimmer.classList.toggle('off', !state.auroraEnabled);
  layerSky.classList.toggle('aurora-off', !state.auroraEnabled);
  showToast(state.auroraEnabled ? '🌌 窗外极光流光与飘雪已开启' : '🌌 窗外已切为静谧繁星夜');
}

function triggerSantaSleigh() {
  audio.playSleighBells();
  sleighState.active = true;
  sleighState.t = 0;
  sleighState.frameTimer = 0;
  sleighState.frameIdx = 0;
  sleighArcPath.length = 0;
  btnSleigh.classList.add('active');
  showToast('🦌 叮叮当！圣诞老人驾着驯鹿雪橇掠过远方极光夜空');
}

function toggleFireAudio() {
  state.fireAudioOn = !state.fireAudioOn;
  btnFireAudio.classList.toggle('active', state.fireAudioOn);
  audio.setFireplaceSound(state.fireAudioOn);
  if (state.fireAudioOn && state.fireLevel < 0.15) applyFireLevel(0.68);
  showToast(state.fireAudioOn ? '🔊 已开启壁炉柴火噼啪声' : '🔇 已关闭炉火声');
}

function toggleMusicBox() {
  state.musicBoxOn = !state.musicBoxOn;
  btnMusicBox.classList.toggle('active', state.musicBoxOn);
  if (state.musicBoxOn) {
    audio.playMusicBoxOpen();
    audio.setMusicBox(true);
    spawnBurst(0.78, 0.74, 'note', 10);
    showToast('🎵 圣诞八音盒已开盖，正在演奏节日旋律');
  } else {
    audio.setMusicBox(false);
    audio.playClick();
    showToast('🎵 八音盒已合盖静音');
  }
}

function triggerSingleGift(idx, box) {
  audio.playGiftChime(true);
  spawnBurst(box.x + box.w * 0.5, box.y + box.h * 0.3, 'sparkle', 20);
  const surprises = ['一份暖绒圣诞围巾 🧣', '一块手工姜饼人饼干 🍪', '一颗许愿魔法雪球 🔮', '一张极光之旅车票 🎫', '一份神秘圣诞祝福 💌'];
  showToast(`🎁 拆开了第 ${idx + 1} 个礼盒：获得了${surprises[idx % surprises.length]}`);
}

function toggleAllGifts() {
  state.giftsOpen = !state.giftsOpen;
  btnGifts.classList.toggle('active', state.giftsOpen);
  const gifts = sceneCoords.hotspots.gifts || [];
  gifts.forEach((g, idx) => {
    if (!g) return;
    window.setTimeout(() => {
      spawnBurst(g.x + g.w * 0.5, g.y + g.h * 0.25, state.giftsOpen ? 'sparkle' : 'confetti', 14);
      if (idx === 0 || idx === 2 || idx === 4) audio.playGiftChime(state.giftsOpen);
    }, idx * 130);
  });
  showToast(state.giftsOpen ? '🎁 树下 5 个圣诞礼盒齐齐绽放金色星光！' : '🎁 已整理好树下礼盒');
}

function triggerStockingBurst() {
  audio.playStockingConfetti();
  [0.47, 0.52, 0.57, 0.62].forEach((sx, i) => {
    window.setTimeout(() => spawnBurst(sx, 0.49, 'confetti', 14), i * 80);
  });
  showToast('🧦 壁炉圣诞袜喷出了节日彩带与星光！');
}

function triggerCatPet() {
  audio.playCatPurr();
  spawnBurst(0.54, 0.81, 'heart', 9);
  showToast('🐱 橘猫舒服地眯起微笑睡眼，发出咕噜呼噜声~');
}

// ---- Unified Seamless Cinema Push-In, Loop & Pre-Reversed Exit Closeup System ----
const CLOSEUP_CONFIGS = {
  carousel: {
    inSrc: './assets/closeup_carousel_in.mp4',
    loopSrc: './assets/closeup_carousel_loop.mp4',
    outSrc: './assets/closeup_carousel_out.mp4',
    loopRate: 0.65, // Graceful vintage music-box tempo
    tip: '🎠 复古工艺品旋转木马 · 轻点洒落星尘 · 点右下角或按 ESC 返回全景',
    playMusic: true,
  },
  nutcracker: {
    inSrc: './assets/closeup_nutcracker_in.mp4',
    loopSrc: './assets/closeup_nutcracker_loop.mp4',
    outSrc: './assets/closeup_nutcracker_out.mp4',
    loopRate: 0.85,
    tip: '💂 胡桃夹子卫兵敬礼 · 轻点洒落星尘 · 点右下角或按 ESC 返回全景',
    playMusic: false,
  },
  musicbox: {
    inSrc: './assets/closeup_musicbox_in.mp4?v=7',
    loopSrc: './assets/closeup_musicbox_loop.mp4?v=7',
    outSrc: './assets/closeup_musicbox_out.mp4?v=7',
    loopRate: 0.72,
    tip: '🐰 复古小雪兔圣诞八音盒 · 轻点洒落星尘 · 点右下角或按 ESC 返回全景',
    playMusic: true,
  },
};

const carouselSparks = [];
let activeCloseupKey = null;
let closeupExiting = false;

function resizeCarouselCanvas() {
  if (!carouselSparkleCanvas) return;
  carouselSparkleCanvas.width = Math.round(window.innerWidth * DPR);
  carouselSparkleCanvas.height = Math.round(window.innerHeight * DPR);
}
window.addEventListener('resize', resizeCarouselCanvas);
resizeCarouselCanvas();

function spawnCarouselSparks(clientX, clientY, count = 14) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (24 + Math.random() * 64) * DPR;
    carouselSparks.push({
      x: clientX * DPR,
      y: clientY * DPR,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 20 * DPR,
      r: (1.8 + Math.random() * 2.8) * DPR,
      life: 1.0,
    });
  }
}

function openCinemaCloseup(key) {
  const cfg = CLOSEUP_CONFIGS[key];
  if (!cfg || state.carouselCloseupOpen) return;

  activeCloseupKey = key;
  closeupExiting = false;
  state.carouselCloseupOpen = true;
  state.carouselSpinning = (key === 'carousel');
  hudDock.classList.add('hud-hidden');
  hoverTooltip.classList.remove('visible');
  closeupTip.textContent = cfg.tip;
  resizeCarouselCanvas();

  if (key === 'nutcracker') {
    audio.playNutcracker();
  } else if (key === 'musicbox') {
    audio.playMusicBoxOpen();
  } else {
    audio.playTreeLightOn();
  }

  if (cfg.playMusic && !state.musicBoxOn) {
    state.carouselStartedMusic = true;
    audio.setMusicBox(true);
  } else {
    state.carouselStartedMusic = false;
  }

  // Load push-in, loop, and pre-reversed exit videos cleanly (GPU hardware-decoded)
  closeupVideoIn.src = cfg.inSrc;
  closeupVideoLoop.src = cfg.loopSrc;
  closeupVideoOut.src = cfg.outSrc;
  closeupVideoIn.currentTime = 0;
  closeupVideoLoop.currentTime = 0;
  closeupVideoOut.currentTime = 0;
  closeupVideoLoop.playbackRate = cfg.loopRate || 1.0;

  closeupVideoIn.classList.add('active');
  closeupVideoLoop.classList.remove('active');
  closeupVideoOut.classList.remove('active');
  closeupVideoLoop.load();
  closeupVideoOut.load();

  closeupOverlay.classList.add('open');

  closeupVideoIn.onended = () => {
    if (!state.carouselCloseupOpen || closeupExiting || activeCloseupKey !== key) return;
    closeupVideoLoop.currentTime = 0;
    closeupVideoLoop.playbackRate = cfg.loopRate || 1.0;
    closeupVideoLoop.play().catch(() => {});
    closeupVideoLoop.classList.add('active');
    closeupVideoIn.classList.remove('active');
  };

  closeupVideoIn.play().catch(() => {
    closeupVideoLoop.classList.add('active');
    closeupVideoIn.classList.remove('active');
    closeupVideoLoop.playbackRate = cfg.loopRate || 1.0;
    closeupVideoLoop.play().catch(() => {});
  });
}

function finishCloseupExit() {
  closeupExiting = false;
  state.carouselCloseupOpen = false;
  state.carouselSpinning = false;
  closeupOverlay.classList.remove('open');
  closeupVideoIn.classList.remove('active');
  closeupVideoLoop.classList.remove('active');
  closeupVideoOut.classList.remove('active');
  closeupVideoIn.pause();
  closeupVideoLoop.pause();
  closeupVideoOut.pause();
  if (!state.pureMode) hudDock.classList.remove('hud-hidden');
  activeCloseupKey = null;
}

function closeCarouselCloseup() {
  if (!state.carouselCloseupOpen || closeupExiting) return;
  closeupExiting = true;
  audio.playClick();
  closeupVideoIn.onended = null;
  closeupVideoIn.pause();
  closeupVideoLoop.pause();

  if (state.carouselStartedMusic && !state.musicBoxOn) {
    audio.setMusicBox(false);
    state.carouselStartedMusic = false;
  }

  // Play dedicated ffmpeg pre-reversed forward MP4 for butter-smooth 60fps pull-out!
  closeupVideoOut.currentTime = 0;
  closeupVideoOut.onended = finishCloseupExit;
  closeupVideoOut.classList.add('active');
  closeupVideoIn.classList.remove('active');
  closeupVideoLoop.classList.remove('active');
  closeupVideoOut.play().catch(() => {
    finishCloseupExit();
  });
}

closeupCloseBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  closeCarouselCloseup();
});
closeupStage.addEventListener('pointerdown', (e) => {
  if (e.target === closeupCloseBtn) return;
  spawnCarouselSparks(e.clientX, e.clientY, 16);
  audio.playClick();
});
closeupOverlay.addEventListener('click', (e) => {
  if (e.target === closeupOverlay) closeCarouselCloseup();
});

// Pure Wallpaper / Clock Mode
function setPureMode(enabled) {
  audio.playClick();
  state.pureMode = enabled;
  hudDock.classList.toggle('hud-hidden', enabled);
  wakeHudBtn.classList.toggle('visible', enabled);
  pureClock.classList.toggle('visible', enabled);
  btnPure.classList.toggle('active', enabled);
  if (enabled) {
    updatePureClock();
    showToast('🕒 已进入纯净 2K 动态壁纸模式，点右下角 ✦ 呼回菜单');
  }
}
function updatePureClock() {
  const now = new Date();
  pureClockTime.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  pureClockDate.textContent = `${now.getMonth() + 1}月${now.getDate()}日 · ${days[now.getDay()]}`;
}
window.setInterval(updatePureClock, 15000);
updatePureClock();

// Wire 12 HUD Buttons
btnTreeLights.addEventListener('click', toggleTreeLights);
btnBloom.addEventListener('click', toggleBloom);
fireSlider.addEventListener('input', (e) => applyFireLevel(Number(e.target.value) / 100));
fireSlider.addEventListener('pointerdown', (e) => e.stopPropagation());
btnMagic.addEventListener('click', toggleMagicDust);
btnAurora.addEventListener('click', toggleAurora);
btnSleigh.addEventListener('click', triggerSantaSleigh);
function setBgmButtonUI(playing) {
  state.bgmOn = playing;
  btnBgm.classList.toggle('active', playing);
  const ico = btnBgm.querySelector('.ico');
  const lbl = btnBgm.querySelector('.lbl');
  if (ico) ico.textContent = playing ? '⏸️' : '▶️';
  if (lbl) lbl.textContent = playing ? '暂停配乐' : '播放配乐';
}

async function toggleBgm() {
  if (state.bgmOn) {
    state.bgmUserPaused = true;
    audio.pauseBgm();
    setBgmButtonUI(false);
    showToast('⏸️ 已暂停背景配乐');
  } else {
    state.bgmUserPaused = false;
    const ok = await audio.startBgm();
    if (ok) {
      setBgmButtonUI(true);
      showToast('▶️ 继续播放背景配乐：Differences');
    }
  }
}

btnFireAudio.addEventListener('click', toggleFireAudio);
btnMusicBox.addEventListener('click', toggleMusicBox);
btnBgm.addEventListener('click', toggleBgm);
btnGifts.addEventListener('click', toggleAllGifts);
btnPure.addEventListener('click', () => setPureMode(true));
wakeHudBtn.addEventListener('click', () => setPureMode(false));

// ---- Christmas Countdown Card ----
const WISHES = [
  '愿这间圣诞小屋的炉火与极光，照亮你冬日里的每一个温柔夜晚。圣诞快乐！',
  '窗外大雪纷飞，屋里橘猫酣睡、松木飘香。愿你新的一年平安喜乐、万事顺意！',
  '当驯鹿雪橇划过翡翠色极光，愿你许下的每一个小小愿望都被温柔听见。',
  '热牛奶配刚出炉的曲奇，壁炉柴火噼啪作响——祝你拥有最松弛治愈的冬日时光。',
];
let wishIdx = 0;
function updateCountdown() {
  const now = new Date();
  let target = new Date(now.getFullYear(), 11, 25, 0, 0, 0);
  if (now > target) target = new Date(now.getFullYear() + 1, 11, 25, 0, 0, 0);
  const diff = Math.max(0, target.getTime() - now.getTime());
  cdDays.textContent = String(Math.floor(diff / 86400000)).padStart(2, '0');
  cdHours.textContent = String(Math.floor((diff % 86400000) / 3600000)).padStart(2, '0');
  cdMins.textContent = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
  cdSecs.textContent = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
}
window.setInterval(updateCountdown, 1000);
updateCountdown();

btnCard.addEventListener('click', () => {
  audio.playClick();
  updateCountdown();
  cardModal.classList.add('open');
  btnCard.classList.add('active');
});
cardClose.addEventListener('click', () => {
  audio.playClick();
  cardModal.classList.remove('open');
  btnCard.classList.remove('active');
});
cardModal.addEventListener('click', (e) => {
  if (e.target === cardModal) {
    cardModal.classList.remove('open');
    btnCard.classList.remove('active');
  }
});
btnNextWish.addEventListener('click', () => {
  audio.playPageFlip();
  wishIdx = (wishIdx + 1) % WISHES.length;
  xmasWishText.textContent = WISHES[wishIdx];
});

// ============================================================================
// First-Person 3D Realistic Page-Turn Vintage Polaroid Photo Album
// ============================================================================
let albumPhotos = [];
let sheetEls = [];
let currentSheet = 0; // 0 = closed burgundy cover, 1..N = open spreads
let activePickupId = null;

async function initAlbumData() {
  albumPhotos = await loadAllPhotos();
  rebuildFlipbook();
}
initAlbumData();

const VINTAGE_STICKERS = [
  { src: './assets/album/sticker_bow.webp', pos: 'pos-tr' },
  { src: './assets/album/sticker_holly.webp', pos: 'pos-tl' },
  { src: './assets/album/sticker_seal.webp', pos: 'pos-br' },
  { src: './assets/album/sticker_stamp.webp', pos: 'pos-tr' },
];

function createPolaroidDOM(photo, tiltDeg, stickerIdx = 0) {
  const card = document.createElement('div');
  card.className = 'page-polaroid';
  card.style.transform = `rotate(${tiltDeg}deg)`;
  const st = VINTAGE_STICKERS[stickerIdx % VINTAGE_STICKERS.length];
  card.innerHTML = `
    <span class="photo-corner tl"></span>
    <span class="photo-corner tr"></span>
    <span class="photo-corner bl"></span>
    <span class="photo-corner br"></span>
    <img class="page-sticker ${st.pos}" src="${st.src}" alt="" draggable="false" />
    <img src="${photo.src}" alt="${photo.caption || '拍立得留念'}" draggable="false" />
    <div class="page-polaroid-date">${photo.date || ''}</div>
    <div class="page-polaroid-caption">${photo.caption || '点击写下圣诞寄语'}</div>
  `;
  card.addEventListener('click', (e) => {
    e.stopPropagation();
    openPickupLightbox(photo.id);
  });
  return card;
}

function createEmptySlotDOM() {
  const box = document.createElement('label');
  box.className = 'empty-slot-cta';
  box.setAttribute('for', 'album-upload-input');
  box.innerHTML = '＋ 贴入一张新的拍立得留念<br/><small style="opacity:0.75">支持电脑选图 / 手机调起相册</small>';
  box.addEventListener('click', (e) => e.stopPropagation());
  return box;
}

function rebuildFlipbook() {
  bookSheets.innerHTML = '';
  sheetEls = [];

  // Build sheets:
  // Sheet 0: Front = Burgundy Gold-Embossed Cover | Back = Vintage Endpaper Dedication
  // Sheet 1..K: Front = Right page photo | Back = Left page next photo
  const sheetsData = [];
  sheetsData.push({ isCover: true });

  // Pair photos: photo 0 on Sheet 1 Front (right of dedication), photo 1 on Sheet 1 Back (left of spread 2), etc.
  // Always ensure at least 1 trailing empty slot so user sees where next photo pastes in!
  const totalSlots = albumPhotos.length + 1;
  const numContentSheets = Math.max(2, Math.ceil(totalSlots / 2));
  for (let s = 0; s < numContentSheets; s++) {
    sheetsData.push({
      isCover: false,
      frontPhoto: albumPhotos[s * 2] || null,
      backPhoto: albumPhotos[s * 2 + 1] || null,
      frontPageNum: s * 2 + 1,
      backPageNum: s * 2 + 2,
    });
  }

  sheetsData.forEach((sd, idx) => {
    const sheet = document.createElement('div');
    sheet.className = 'book-sheet';
    sheet.dataset.index = String(idx);

    const front = document.createElement('div');
    const back = document.createElement('div');

    if (sd.isCover) {
      front.className = 'sheet-face sheet-front cover-front';
      front.innerHTML = `
        <div class="cover-open-cta">轻点翻开相册 ›</div>
      `;
      back.className = 'sheet-face sheet-back cover-inside';
      back.innerHTML = `
        <div class="endpaper-frame" style="position:relative;">
          <img class="page-sticker pos-tr" src="./assets/album/sticker_seal.webp" alt="" style="width:52px; top:-16px; right:-14px;" />
          <h4>致冬日里的你</h4>
          <p>
            炉火噼啪作响，极光掠过拱窗。<br/>
            这里收藏着圣诞小屋的每一个瞬间，<br/>
            也欢迎你贴入属于自己的珍贵照片。<br/><br/>
            — Merry Christmas ✦
          </p>
        </div>
        <span class="page-corner-cue">‹ 合上封面</span>
      `;
    } else {
      front.className = 'sheet-face sheet-front';
      const fSlot = document.createElement('div');
      fSlot.className = 'page-polaroid-slot';
      if (sd.frontPhoto) {
        fSlot.appendChild(createPolaroidDOM(sd.frontPhoto, idx % 2 === 0 ? 1.4 : -1.4, sd.frontPageNum - 1));
      } else {
        fSlot.appendChild(createEmptySlotDOM());
      }
      front.appendChild(fSlot);
      front.insertAdjacentHTML('beforeend', `<span class="page-corner-cue">P.${sd.frontPageNum} 翻页 ›</span>`);

      back.className = 'sheet-face sheet-back';
      const bSlot = document.createElement('div');
      bSlot.className = 'page-polaroid-slot';
      if (sd.backPhoto) {
        bSlot.appendChild(createPolaroidDOM(sd.backPhoto, idx % 2 === 0 ? -1.3 : 1.5, sd.backPageNum - 1));
      } else {
        bSlot.appendChild(createEmptySlotDOM());
      }
      back.appendChild(bSlot);
      back.insertAdjacentHTML('beforeend', `<span class="page-corner-cue">‹ 上一页 P.${sd.backPageNum}</span>`);
    }

    // Click right page flips forward; click left (flipped) page flips backward
    front.addEventListener('click', () => flipToSheet(idx + 1));
    back.addEventListener('click', () => flipToSheet(idx));

    sheet.appendChild(front);
    sheet.appendChild(back);
    bookSheets.appendChild(sheet);
    sheetEls.push(sheet);
  });

  currentSheet = Math.min(currentSheet, sheetEls.length - 1);
  applyBookState(false);
}

function applyBookState(playSound = true) {
  const total = sheetEls.length;
  book3d.classList.toggle('closed', currentSheet === 0);

  sheetEls.forEach((el, idx) => {
    const flipped = idx < currentSheet;
    el.classList.toggle('flipped', flipped);
    // Proper 3D Z-stacking so top-most page on both left and right piles stays visible
    el.style.zIndex = flipped ? String(10 + idx) : String(10 + (total - idx));
  });

  bookPrev.disabled = currentSheet <= 0;
  bookNext.disabled = currentSheet >= total - 1;

  if (currentSheet === 0) {
    bookPageIndicator.textContent = `精装封面 · 共 ${albumPhotos.length} 张照片`;
  } else {
    bookPageIndicator.textContent = `第 ${currentSheet} / ${total - 1} 跨页 · 共 ${albumPhotos.length} 张`;
  }
  if (playSound) audio.playPageFlip();
}

function flipToSheet(targetIdx) {
  const clamped = Math.max(0, Math.min(sheetEls.length - 1, targetIdx));
  if (clamped === currentSheet) return;
  currentSheet = clamped;
  applyBookState(true);
}

bookPrev.addEventListener('click', () => flipToSheet(currentSheet - 1));
bookNext.addEventListener('click', () => flipToSheet(currentSheet + 1));

// Touch swipe & mouse drag page-turn inside 3D book stage
let bookDragStart = null;
bookStage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, label, input, .page-polaroid')) return;
  bookDragStart = { x: e.clientX, y: e.clientY };
});
bookStage.addEventListener('pointerup', (e) => {
  if (!bookDragStart) return;
  const dx = e.clientX - bookDragStart.x;
  bookDragStart = null;
  if (Math.abs(dx) > 42) {
    if (dx < 0) flipToSheet(currentSheet + 1);
    else flipToSheet(currentSheet - 1);
  }
});

// First-Person Zoom-In Transition into Vintage 3D Album
function openFirstPersonAlbum() {
  audio.playPageFlip();
  state.albumOpen = true;
  state.zoomActive = true;
  state.zoomOriginCss = '77.5% 78.5%';
  state.zoomScale = 2.15;
  btnAlbum.classList.add('active');
  hudDock.classList.add('hud-hidden');
  stageCamera.classList.add('album-blurred');

  // Show book overlay right as camera reaches coffee table album
  window.setTimeout(() => {
    if (!state.albumOpen) return;
    albumOverlay.classList.add('open');
    // Start on burgundy cover, then gently flip open to Spread 1 on first open!
    if (currentSheet === 0) {
      window.setTimeout(() => {
        if (state.albumOpen && currentSheet === 0) {
          flipToSheet(1);
        }
      }, 420);
    }
  }, 260);
}

function closeFirstPersonAlbum() {
  audio.playPageFlip();
  state.albumOpen = false;
  state.zoomActive = false;
  state.zoomScale = 1;
  btnAlbum.classList.remove('active');
  albumOverlay.classList.remove('open');
  stageCamera.classList.remove('album-blurred');
  if (!state.pureMode) hudDock.classList.remove('hud-hidden');
}

btnAlbum.addEventListener('click', () => {
  if (state.albumOpen) closeFirstPersonAlbum();
  else openFirstPersonAlbum();
});
albumClose.addEventListener('click', closeFirstPersonAlbum);
albumOverlay.addEventListener('click', (e) => {
  if (e.target === albumOverlay) closeFirstPersonAlbum();
});

// Pick-Up Polaroid Lightbox & Inline Edit
function openPickupLightbox(photoId) {
  const item = albumPhotos.find((p) => p.id === photoId);
  if (!item) return;
  audio.playClick();
  activePickupId = photoId;
  lightboxImg.src = item.src;
  lightboxDate.value = item.date || '';
  lightboxCaption.value = item.caption || '';
  lightboxDelete.disabled = albumPhotos.length <= 1;
  lightboxDelete.style.opacity = albumPhotos.length <= 1 ? '0.45' : '1';
  lightboxModal.classList.add('open');
}

function closePickupLightbox() {
  lightboxModal.classList.remove('open');
  activePickupId = null;
}

lightboxClose.addEventListener('click', closePickupLightbox);
lightboxModal.addEventListener('click', (e) => {
  if (e.target === lightboxModal) closePickupLightbox();
});

async function savePickupEdits() {
  const item = albumPhotos.find((p) => p.id === activePickupId);
  if (!item) return;
  item.date = lightboxDate.value.trim();
  item.caption = lightboxCaption.value.trim();
  await savePhotoRecord(item);
  pickupSavedTip.textContent = '✓ 已保存到本机相册';
  rebuildFlipbook();
}
lightboxDate.addEventListener('change', savePickupEdits);
lightboxCaption.addEventListener('change', savePickupEdits);

lightboxDelete.addEventListener('click', async () => {
  if (albumPhotos.length <= 1 || !activePickupId) return;
  await deletePhotoRecord(activePickupId);
  albumPhotos = albumPhotos.filter((p) => p.id !== activePickupId);
  closePickupLightbox();
  rebuildFlipbook();
  audio.playClick();
  showToast('🗑️ 已从相册撕下该张拍立得');
});

// Upload Photos (PC File Chooser + Mobile/Tablet Native Photo Library)
albumUploadInput.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;
  let added = 0;
  for (const file of files) {
    try {
      const dataUrl = await processUploadedImage(file);
      const rec = {
        id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        src: dataUrl,
        date: formatTodayDate(),
        caption: '我的暖冬圣诞留念 ✨',
        preset: false,
        createdAt: Date.now() + added,
      };
      await savePhotoRecord(rec);
      albumPhotos.push(rec);
      added++;
    } catch (err) {
      console.warn('[Album] Upload failed:', err);
    }
  }
  albumUploadInput.value = '';
  if (added > 0) {
    rebuildFlipbook();
    // Flip right to the spread displaying the newly pasted Polaroid!
    const targetSpread = Math.max(1, Math.floor((albumPhotos.length - 1) / 2) + 1);
    currentSheet = Math.min(sheetEls.length - 1, targetSpread);
    applyBookState(true);
    audio.playMagicBurst();
    showToast(`📷 已冲印并贴入 ${added} 张拍立得照片（永久保存在本机）`);
  }
});

// ESC Key closes modals or exits pure mode
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (lightboxModal.classList.contains('open')) closePickupLightbox();
  else if (state.albumOpen) closeFirstPersonAlbum();
  else if (state.carouselCloseupOpen) closeCarouselCloseup();
  else if (cardModal.classList.contains('open')) {
    cardModal.classList.remove('open');
    btnCard.classList.remove('active');
  } else if (state.pureMode) setPureMode(false);
});

// ============================================================================
// Main Adaptive High-Performance Render Loop (Sprite-Accelerated + Auto-Pause)
// ============================================================================
let lastTime = performance.now();
let lastDrawTime = 0;
let fpsMonitorStart = 0;
let fpsFrameCount = 0;
let fpsMonitorDone = false;

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    lastTime = performance.now();
  }
});

function enablePerfLiteMode(avgFps) {
  if (state.perfLite) return;
  state.perfLite = true;
  document.body.classList.add('perf-lite');
  // Trim particle arrays to 50% seamlessly
  snowParticles.length = Math.ceil(snowParticles.length * 0.5);
  magicParticles.length = Math.ceil(magicParticles.length * 0.5);
  fireEmbers.length = Math.ceil(fireEmbers.length * 0.5);
  if (window.__CABIN_PERF) {
    window.__CABIN_PERF.perfLite = true;
    window.__CABIN_PERF.measuredFps = Math.round(avgFps);
  }
}

function renderLoop(now) {
  requestAnimationFrame(renderLoop);

  // 0a. Pause completely when tab is hidden or fullscreen modals (Album / Card) cover the stage
  if (document.hidden || state.albumOpen || cardModal.classList.contains('open')) {
    lastTime = now;
    return;
  }

  // 0b. First-2s real-time FPS monitor -> auto-switches to 30fps Lite Mode if avg FPS < 35
  if (!fpsMonitorDone && fpsMonitorStart > 0 && !state.carouselCloseupOpen) {
    fpsFrameCount++;
    const elapsed = now - fpsMonitorStart;
    if (elapsed >= 2000) {
      fpsMonitorDone = true;
      const avgFps = (fpsFrameCount * 1000) / elapsed;
      window.__CABIN_PERF = {
        layerTier: window.__CABIN_LAYER_TIER || 'desktop-3360',
        dpr: DPR,
        indoorCanvas: `${canvasIndoor.width}x${canvasIndoor.height}`,
        outsideCanvas: `${canvasOutside.width}x${canvasOutside.height}`,
        measuredFps: Math.round(avgFps),
        perfLite: false,
      };
      if (avgFps < 35) {
        enablePerfLiteMode(avgFps);
      }
    }
  }

  // 0c. In perfLite mode, cap Canvas redraws to silky 30fps cinema cadence
  if (state.perfLite && !state.carouselCloseupOpen && now - lastDrawTime < 31) {
    return;
  }
  lastDrawTime = now;

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const t = now * 0.001;

  // Performance Optimization: When any closeup MP4 is playing, pause background
  // main-scene Canvas redraws completely to dedicate 100% GPU to 60fps video!
  if (state.carouselCloseupOpen) {
    if (carouselSparks.length > 0) {
      ctxCar.clearRect(0, 0, carouselSparkleCanvas.width, carouselSparkleCanvas.height);
      for (let i = carouselSparks.length - 1; i >= 0; i--) {
        const sp = carouselSparks[i];
        sp.life -= dt * 1.1;
        if (sp.life <= 0) {
          carouselSparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 45 * DPR * dt;
        const sz = sp.r * 6;
        ctxCar.globalAlpha = Math.max(0, Math.min(1, sp.life));
        ctxCar.drawImage(SPRITES.sleighTrail, sp.x - sz * 0.5, sp.y - sz * 0.5, sz, sz);
      }
      ctxCar.globalAlpha = 1;
    } else {
      ctxCar.clearRect(0, 0, carouselSparkleCanvas.width, carouselSparkleCanvas.height);
    }
    return;
  }

  // 1. Smooth Camera Pan / Parallax / First-Person Zoom Transform (GPU translate3d only)
  state.panX += (state.targetPanX - state.panX) * Math.min(1, dt * 8);
  const px = state.zoomActive ? 0 : -state.parallaxX * 7;
  const py = state.zoomActive ? 0 : -state.parallaxY * 4;

  if (state.zoomActive) {
    stageWorld.style.transition = 'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)';
    stageWorld.style.transformOrigin = state.zoomOriginCss || '77.5% 78.5%';
    stageWorld.style.transform = `translate3d(0px, 0px, 0px) scale(${state.zoomScale})`;
  } else {
    stageWorld.style.transition = 'transform 0.12s linear';
    stageWorld.style.transformOrigin = 'center center';
    stageWorld.style.transform = `translate3d(${(state.panX + px).toFixed(2)}px, ${py.toFixed(2)}px, 0px) scale(1)`;
  }

  const W = canvasIndoor.width;
  const H = canvasIndoor.height;
  const oRect = state.outsideRect;
  const Wout = canvasOutside.width;
  const Hout = canvasOutside.height;

  // ---- 2. OUTSIDE CANVAS (Cropped strictly to Window Frame & Wreath!) ----
  ctxOut.clearRect(0, 0, Wout, Hout);

  // 2a. Falling Snow Outside Window (Sprite-Stamped, zero per-frame gradients!)
  const winBox = sceneCoords.hotspots.window || { x: 0.61, y: 0.21, w: 0.125, h: 0.45 };
  if (state.auroraEnabled) {
    for (const s of snowParticles) {
      s.y += s.vy * dt;
      s.x += (s.vx + Math.sin(t * 1.1 + s.phase) * 0.006) * dt;
      if (s.y > winBox.y + winBox.h + 0.03) {
        s.y = winBox.y - 0.02;
        s.x = (winBox.x - 0.015) + Math.random() * (winBox.w + 0.03);
      }
      const sx = ((s.x - oRect.x) / oRect.w) * Wout;
      const sy = ((s.y - oRect.y) / oRect.h) * Hout;
      const sz = s.r * DPR * 4.4;
      ctxOut.globalAlpha = s.alpha;
      ctxOut.drawImage(SPRITES.snow, sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }
    ctxOut.globalAlpha = 1;
  }

  // 2b. Distant Warm Festive Santa Sleigh + Delicate Glowing Stardust Arc Trail (Zero shadowBlur!)
  if (sleighState.active) {
    sleighState.t += dt;
    sleighState.frameTimer += dt;
    if (sleighState.frameTimer > 0.22) {
      sleighState.frameTimer = 0;
      sleighState.frameIdx = (sleighState.frameIdx + 1) % sleighFrames.length;
    }

    const p = sleighState.t / sleighState.duration;
    if (p >= 1) {
      sleighState.active = false;
      btnSleigh.classList.remove('active');
    } else {
      const normX = winBox.x - 0.028 + p * (winBox.w + 0.056);
      const normY = winBox.y + winBox.h * 0.56 - p * winBox.h * 0.34 + Math.sin(p * Math.PI) * -0.022;
      const sx = ((normX - oRect.x) / oRect.w) * Wout;
      const sy = ((normY - oRect.y) / oRect.h) * Hout;
      const sprite = sleighFrames[sleighState.frameIdx];
      const spriteW = (winBox.w / oRect.w) * Wout * 0.60;
      const spriteH = spriteW * (576 / 1024);

      const tailX = sx - spriteW * 0.44;
      const tailY = sy + spriteH * 0.14;
      sleighArcPath.push({ x: tailX, y: tailY, life: 1.0 });

      for (let k = 0; k < 2; k++) {
        sleighTrail.push({
          x: tailX + (Math.random() - 0.5) * 6 * DPR,
          y: tailY + (Math.random() - 0.5) * 6 * DPR,
          vx: -(10 + Math.random() * 16) * DPR,
          vy: (4 + Math.random() * 10) * DPR,
          r: (0.9 + Math.random() * 1.5) * DPR,
          life: 0.95,
        });
      }

      if (sprite && sprite.complete && sprite.naturalWidth > 0) {
        ctxOut.save();
        ctxOut.translate(sx, sy);
        ctxOut.rotate(-0.20 + Math.cos(p * Math.PI) * 0.05);
        // Soft warm aura behind sleigh using pre-baked sprite (replaces expensive shadowBlur!)
        ctxOut.globalAlpha = 0.28;
        ctxOut.drawImage(SPRITES.sleighTrail, -spriteW * 0.58, -spriteH * 0.65, spriteW * 1.16, spriteH * 1.3);
        ctxOut.globalAlpha = 0.96;
        ctxOut.drawImage(sprite, -spriteW * 0.5, -spriteH * 0.5, spriteW, spriteH);
        ctxOut.restore();
      }
    }
  }

  // Draw delicate fading warm-gold stardust ribbon arc behind sleigh
  for (let i = sleighArcPath.length - 1; i >= 0; i--) {
    sleighArcPath[i].life -= dt * 0.65;
    if (sleighArcPath[i].life <= 0) sleighArcPath.splice(i, 1);
  }
  if (sleighArcPath.length > 2) {
    ctxOut.save();
    ctxOut.lineCap = 'round';
    ctxOut.lineJoin = 'round';
    for (let i = 1; i < sleighArcPath.length; i++) {
      const a = sleighArcPath[i - 1];
      const b = sleighArcPath[i];
      const alpha = Math.max(0, b.life) * 0.42;
      ctxOut.strokeStyle = `rgba(255, 205, 112, ${alpha})`;
      ctxOut.lineWidth = Math.max(0.8, b.life * 2.4 * DPR);
      ctxOut.beginPath();
      ctxOut.moveTo(a.x, a.y);
      ctxOut.lineTo(b.x, b.y);
      ctxOut.stroke();
    }
    ctxOut.restore();
  }

  // Update & draw sleigh golden stardust trail (Sprite-Stamped!)
  for (let i = sleighTrail.length - 1; i >= 0; i--) {
    const tr = sleighTrail[i];
    tr.life -= dt * 0.95;
    if (tr.life <= 0) {
      sleighTrail.splice(i, 1);
      continue;
    }
    tr.x += tr.vx * dt;
    tr.y += tr.vy * dt;
    const sz = tr.r * 5.2;
    ctxOut.globalAlpha = Math.max(0, Math.min(1, tr.life));
    ctxOut.drawImage(SPRITES.sleighTrail, tr.x - sz * 0.5, tr.y - sz * 0.5, sz, sz);
  }
  ctxOut.globalAlpha = 1;

  // ---- 3. INDOOR CANVAS (Starbursts, Real Flame Flicker, Magic Dust, Easter Eggs) ----
  ctxIn.clearRect(0, 0, W, H);

  // 3a. Christmas Tree Dazzling 4/8-Point Diamond Starbursts & Dramatic Twinkle (0 when State 0 OFF!)
  if (state.treeLightMode !== 0) {
    const sparkles = sceneCoords.sparkles || [];
    const bloomGain = state.bloomMode === 2 ? 1.28 : state.bloomMode === 1 ? 1.0 : 0.48;
    const sweepTopY = state.treeAnimating ? (0.94 - state.treeSweepProgress * 0.96) : -0.1;

    if (state.treeLightMode === 2) {
      // State 2 (COLOR_TWINKLE): Lit plate stays locked at opacity 1.0 (zero room darkening);
      // all twinkle comes purely from Canvas vintage Morandi colored lights & starbursts (10% calmer tempo)!
      const vintagePalette = [
        '255, 228, 168', // Vintage Warm Gold #FFE4A8
        '224, 138, 142', // Soft Dusty Rose #E08A8E
        '142, 201, 174', // Muted Sage Green #8EC9AE
        '159, 197, 223', // Soft Misty Blue #9FC5DF
        '245, 213, 152', // Soft Champagne Gold
      ];
      // Diagonal top-to-bottom chasing wave (10% slower: 0.39 * 0.9 = 0.351)
      const wavePos = ((t * 0.351) % 1.28) - 0.14;
      const step = Math.max(1, Math.floor(sparkles.length / 44));
      ctxIn.save();
      ctxIn.globalCompositeOperation = 'lighter';
      const treeBox = sceneCoords.hotspots.tree || { x: 0.27, y: 0.08, w: 0.206, h: 0.82 };
      const treeCx = treeBox.x + treeBox.w * 0.5;
      const treeCy = treeBox.y + treeBox.h * 0.5;
      const snowmanGuardX = treeBox.x + treeBox.w * 0.20;
      for (let i = 0, idx = 0; i < sparkles.length; i += step, idx++) {
        const [rawX, rawY] = sparkles[i];
        // Pull starbursts 4.5% inward toward tree crown center & keep clear of bottom-left snowman/blanket
        const bx = treeCx + (rawX - treeCx) * 0.955;
        const by = treeCy + (rawY - treeCy) * 0.955;
        if (bx < snowmanGuardX && by > 0.69) continue;

        const diag = by * 0.84 + (bx - 0.27) * 0.55;
        const distToWave = Math.abs(diag - wavePos);
        const waveHit = Math.pow(Math.max(0, 1 - distToWave / 0.18), 1.65);

        // Pulse frequency slowed by 10% (period / 0.9)
        const period = (1.65 + (idx % 7) * 0.24) / 0.9;
        const u = ((t / period + idx * 0.2718) % 1 + 1) % 1;
        let pop = 0;
        if (u < 0.42) {
          const p = u / 0.42;
          pop = p < 0.22 ? Math.sin((p / 0.22) * Math.PI * 0.5) : Math.pow(1 - (p - 0.22) / 0.78, 1.75);
        }

        const intensity = Math.min(1, Math.max(pop * 0.92, waveHit * 1.05));
        if (intensity < 0.10) continue;

        const col = vintagePalette[idx % vintagePalette.length];
        const haloR = (10 + intensity * 10) * DPR;
        const rayLen = (24 + intensity * 24) * bloomGain * DPR;
        const coreR = (2.1 + intensity * 1.4) * DPR;
        const rot = (u - 0.2) * 0.28 * (idx % 2 === 0 ? 1 : -1);
        drawCrispCrossStarburst(
          ctxIn,
          bx * W,
          by * H,
          coreR,
          rayLen,
          Math.min(0.95, (0.20 + intensity * 0.78) * bloomGain),
          col,
          true,
          rot,
          haloR
        );
      }
      ctxIn.restore();
    } else if (state.bloomMode !== 0) {
      // State 1 (WARM_ON / Bottom-Up Sweep): 38-42 distributed nodes with nonlinear "ding-ding" diamond pulse
      // Keeps ~12-16 large/medium 4/8-point warm-gold starbursts (18..40px) shimmering across the tree at all times!
      const step = Math.max(1, Math.floor(sparkles.length / 40)); // ~40 well-spaced crown positions
      ctxIn.save();
      ctxIn.globalCompositeOperation = 'lighter';
      const treeBox = sceneCoords.hotspots.tree || { x: 0.27, y: 0.08, w: 0.206, h: 0.82 };
      const treeCx = treeBox.x + treeBox.w * 0.5;
      const treeCy = treeBox.y + treeBox.h * 0.5;
      const snowmanGuardX = treeBox.x + treeBox.w * 0.20;
      for (let i = 0, idx = 0; i < sparkles.length; i += step, idx++) {
        const [rawX, rawY] = sparkles[i];
        const bx = treeCx + (rawX - treeCx) * 0.955;
        const by = treeCy + (rawY - treeCy) * 0.955;
        if (bx < snowmanGuardX && by > 0.69) continue;
        if (by < sweepTopY) continue;
        const nearEdge = state.treeAnimating && Math.abs(by - sweepTopY) < 0.14 ? 1.45 : 1.0;

        // Nonlinear diamond bloom-and-retract pulse (~36% duty cycle -> ~14-15 active starbursts simultaneously!)
        const period = 2.3 + (idx % 6) * 0.32;
        const u = ((t / period + idx * 0.381966) % 1 + 1) % 1;
        let pulse = 0;
        let rot = 0;
        if (u < 0.38) {
          const p = u / 0.38;
          pulse = p < 0.24 ? Math.sin((p / 0.24) * Math.PI * 0.5) : Math.pow(1 - (p - 0.24) / 0.76, 1.8);
          rot = (p - 0.24) * 0.26 * (idx % 2 === 0 ? 1 : -1);
        } else if (nearEdge > 1.0) {
          pulse = 0.85;
        }
        if (pulse < 0.08) continue;

        const sizeTier = 0.72 + ((idx * 7) % 5) * 0.14; // 0.72..1.28 natural size variety
        const rayLen = (18 + pulse * 19 * sizeTier) * bloomGain * nearEdge * DPR; // 18..40px arm length!
        const coreR = (1.8 + pulse * 1.4 * sizeTier) * DPR;
        const alpha = Math.min(0.98, (0.18 + pulse * 0.82) * bloomGain * nearEdge);
        const col = idx % 3 === 0 ? '255, 232, 168' : '255, 208, 114';
        drawCrispCrossStarburst(ctxIn, bx * W, by * H, coreR, rayLen, alpha, col, true, rot);
      }
      ctxIn.restore();
    }

    // Dazzling Tree Star Topper: Breathing scale + long sweeping 8-point golden rays!
    if (!state.treeAnimating) {
      state.treeStarFlash = Math.max(0, state.treeStarFlash - dt * 1.1);
      const starBox = sceneCoords.hotspots.star;
      if (starBox && (state.bloomMode !== 0 || state.treeStarFlash > 0)) {
        const sx = (starBox.x + starBox.w * 0.5) * W;
        const sy = (starBox.y + starBox.h * 0.52) * H;
        const starBreath = 0.86 + 0.24 * Math.sin(t * 2.5);
        const sAlpha = Math.min(0.98, (0.64 + Math.sin(t * 2.5) * 0.20) * bloomGain + state.treeStarFlash * 0.45);
        const sRay = ((34 + state.treeStarFlash * 24) * starBreath) * bloomGain * DPR;
        ctxIn.save();
        ctxIn.globalCompositeOperation = 'lighter';
        drawCrispCrossStarburst(
          ctxIn,
          sx,
          sy,
          3.6 * DPR * starBreath,
          sRay,
          sAlpha,
          '255, 226, 146',
          true,
          Math.sin(t * 0.65) * 0.14,
          18 * DPR * starBreath
        );
        ctxIn.restore();
      }
    }
  }

  // 3b. Fireplace Living Flame Overlay & Rising Embers (100% Sprite-Stamped!)
  if (state.fireLevel > 0.03) {
    const fl = state.fireLevel;
    const fb = sceneCoords.hotspots.flame;
    const fx = (fb ? (fb.x + fb.w * 0.5) : 0.537) * W;
    const fy = (fb ? (fb.y + fb.h * 0.62) : 0.695) * H;
    const flicker = 0.92 + Math.sin(t * 11.2) * 0.06 + Math.cos(t * 17.8) * 0.04;

    // Soft warm breathing hearth glow over logs & cat floor
    const glowD = (95 + fl * 95) * DPR * flicker * 2;
    ctxIn.save();
    ctxIn.globalCompositeOperation = 'screen';
    ctxIn.globalAlpha = Math.min(1, 0.26 * fl * flicker);
    ctxIn.drawImage(SPRITES.flameGlow, fx - glowD * 0.5, fy - glowD * 0.5, glowD, glowD);

    // 3 organic swaying flame tongues inside firebox
    for (let j = -1; j <= 1; j++) {
      const sway = Math.sin(t * (7.5 + j * 1.4) + j) * 0.14;
      const fh = (26 + fl * 44 - Math.abs(j) * 10) * DPR * flicker;
      const fw = (28 + fl * 28) * DPR;
      const cx = fx + j * 14 * DPR;
      const cy = fy + 8 * DPR;
      ctxIn.save();
      ctxIn.translate(cx, cy);
      ctxIn.rotate(sway);
      ctxIn.globalAlpha = Math.min(1, 0.44 * fl);
      ctxIn.drawImage(SPRITES.flameTongue, -fw * 0.5, -fh, fw, fh);
      ctxIn.restore();
    }
    ctxIn.restore();

    // Rising glowing fireplace embers
    const flm = fb || { x: 0.50, y: 0.62, w: 0.056, h: 0.12 };
    for (const em of fireEmbers) {
      em.y += em.vy * fl * dt;
      em.x += (em.vx + Math.sin(t * 5 + em.r) * 0.005) * dt;
      em.life -= dt * 0.75;
      if (em.life <= 0 || em.y < flm.y - 0.03) {
        em.x = flm.x + Math.random() * flm.w;
        em.y = flm.y + flm.h * (0.45 + Math.random() * 0.45);
        em.life = 0.7 + Math.random() * 0.3;
      }
      ctxIn.fillStyle = `rgba(255, 195, 92, ${em.life * fl * 0.75})`;
      ctxIn.beginPath();
      ctxIn.arc(em.x * W, em.y * H, em.r * DPR, 0, Math.PI * 2);
      ctxIn.fill();
    }
  }

  // 3c. Mantel Candles Subtle Flame Breath (Sprite-Stamped!)
  const candleSz = 36 * DPR;
  (sceneCoords.hotspots.candles || []).forEach((cbox, idx) => {
    if (!cbox) return;
    const cx = (cbox.x + cbox.w * 0.5) * W;
    const cy = (cbox.y + cbox.h * 0.5) * H;
    ctxIn.globalAlpha = 0.22 + Math.sin(t * (6.2 + idx * 1.1)) * 0.08;
    ctxIn.drawImage(SPRITES.candleGlow, cx - candleSz * 0.5, cy - candleSz * 0.5, candleSz, candleSz);
  });
  ctxIn.globalAlpha = 1;

  // 3d. Indoor Floating Warm Magic Stardust (Sprite-Stamped!)
  if (state.magicEnabled) {
    state.magicBurst = Math.max(0, state.magicBurst - dt * 0.85);
    for (const m of magicParticles) {
      m.y += m.vy * (1 + state.magicBurst * 3.0) * dt;
      m.x += Math.sin(t * 0.7 + m.phase) * 0.004 * dt;
      if (m.y < 0.06) {
        m.y = 0.92;
        m.x = 0.12 + Math.random() * 0.76;
      }
      const tw = 0.55 + Math.sin(t * 2.4 + m.phase) * 0.45;
      const a = Math.min(1, m.alpha * tw * (0.85 + state.magicBurst * 0.7));
      const mx = m.x * W;
      const my = m.y * H;
      const sz = m.r * DPR * (1 + state.magicBurst * 0.45) * 5.6;
      ctxIn.globalAlpha = a;
      ctxIn.drawImage(SPRITES.dust, mx - sz * 0.5, my - sz * 0.5, sz, sz);
    }
    ctxIn.globalAlpha = 1;
  }

  // 3e. Active Carousel / Music Box Gentle Ambient Notes
  if (state.musicBoxOn && Math.random() < dt * 2.2) {
    const mb = sceneCoords.hotspots.musicbox;
    spawnBurst(mb ? mb.x + mb.w * 0.5 : 0.72, mb ? mb.y : 0.70, 'note', 1);
  }
  if (state.carouselSpinning && Math.random() < dt * 2.4) {
    const cb = sceneCoords.hotspots.carousel;
    spawnBurst(cb ? cb.x + cb.w * 0.5 : 0.61, cb ? cb.y + cb.h * 0.3 : 0.68, 'sparkle', 1);
  }

  // 3f. Easter Egg Burst Particles (Zero shadowBlur!)
  for (let i = burstFX.length - 1; i >= 0; i--) {
    const p = burstFX[i];
    p.life -= p.decay * dt;
    if (p.life <= 0) {
      burstFX.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'confetti') p.vy += 0.18 * dt;
    else if (p.kind === 'sparkle') p.vy += 0.08 * dt;
    p.rot += p.vrot * dt;

    const px2 = p.x * W;
    const py2 = p.y * H;
    ctxIn.save();
    ctxIn.globalAlpha = Math.max(0, Math.min(1, p.life));
    ctxIn.translate(px2, py2);
    ctxIn.rotate(p.rot * (p.kind === 'confetti' ? 1 : 0.15));

    if (p.kind === 'confetti') {
      ctxIn.fillStyle = p.color;
      ctxIn.fillRect(-p.size * DPR * 0.5, -p.size * DPR * 0.22, p.size * DPR, p.size * DPR * 0.44);
    } else {
      ctxIn.font = `bold ${Math.round(p.size * DPR)}px "PingFang SC", sans-serif`;
      ctxIn.fillStyle = p.color;
      ctxIn.textAlign = 'center';
      ctxIn.textBaseline = 'middle';
      ctxIn.fillText(p.char, 0, 0);
    }
    ctxIn.restore();
  }
}

initAssets();
requestAnimationFrame(renderLoop);
