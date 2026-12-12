// ============================================================================
// audio.js — Pure Cinematic Real-Audio Engine (11 Remastered Holiday MP3s)
// Uses Web Audio API AudioBuffer for sample-accurate seamless looping
// (fireplace crackle & music box melody), smooth gain fades, and iOS Safari
// first-gesture unlock. Zero harsh synthetic oscillator beeps!
// ============================================================================

const AUDIO_FILES = {
  treeOn: './assets/audio/01_tree_light_on_圣诞树点亮.mp3',
  treeSparkle: './assets/audio/02_tree_sparkle_圣诞树闪烁.mp3',
  giftOpen: './assets/audio/03_gift_open_打开礼盒.mp3',
  stocking: './assets/audio/04_stocking_confetti_圣诞袜彩带.mp3',
  sleigh: './assets/audio/05_santa_sleigh_窗外圣诞雪橇.mp3',
  musicboxLoop: './assets/audio/06_carousel_musicbox_旋转木马八音盒.mp3',
  bookFlip: './assets/audio/07_popup_book_立体书翻开.mp3',
  nutcracker: './assets/audio/08_nutcracker_胡桃夹子.mp3',
  musicboxPopup: './assets/audio/09_musicbox_popup_八音盒弹出小兔.mp3',
  fireplaceLoop: './assets/audio/10_fireplace_loop_壁炉炉火循环.mp3?v=8',
  catPurr: './assets/audio/11_cat_purr_橘猫呼噜声.mp3',
};

export class CabinAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.unlocked = false;

    this.rawArrayBuffers = new Map();
    this.decodedBuffers = new Map();
    this.loadingPromises = new Map();

    // Seamless looping tracks state
    this.firePlaying = false;
    this.fireLevel = 0.68;
    this.fireSource = null;
    this.fireGain = null;

    this.musicPlaying = false;
    this.musicSource = null;
    this.musicGain = null;

    // Background Music (Differences / prod.lhb) — preload='none' so it never blocks first paint
    this.bgmAudio = new Audio('./assets/audio/bgm_differences.mp3');
    this.bgmAudio.loop = true;
    this.bgmAudio.preload = 'none';
    this.bgmAudio.volume = 0.0;
    this.bgmPlaying = false;
    this.bgmFadeTimer = null;

    this._bindUnlock();
    // Stagger SFX prefetch slightly after first paint so 21:9 layers load at 100% bandwidth
    window.setTimeout(() => this._prefetchAll(), 1200);
  }

  _bindUnlock() {
    const unlock = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (!this.unlocked) {
        try {
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
          this.unlocked = true;
        } catch (_) {}
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _prefetchAll() {
    Object.entries(AUDIO_FILES).forEach(([key, path]) => {
      const url = encodeURI(path);
      const p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => {
          if (ab) this.rawArrayBuffers.set(key, ab);
          return ab;
        })
        .catch(() => null);
      this.loadingPromises.set(key, p);
    });
  }

  async _getBuffer(key) {
    if (this.decodedBuffers.has(key)) return this.decodedBuffers.get(key);
    const ctx = this.ensureContext();
    if (!ctx) return null;

    let raw = this.rawArrayBuffers.get(key);
    if (!raw && this.loadingPromises.has(key)) {
      raw = await this.loadingPromises.get(key);
    }
    if (!raw) return null;

    try {
      // Slice copy because decodeAudioData detaches the ArrayBuffer
      const decoded = await ctx.decodeAudioData(raw.slice(0));
      this.decodedBuffers.set(key, decoded);
      return decoded;
    } catch (err) {
      console.warn(`[Audio] Decode failed for ${key}:`, err);
      return null;
    }
  }

  async _playOneShot(key, volume = 0.62, playbackRate = 1.0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const buf = await this._getBuffer(key);
    if (!buf) {
      // Safe HTMLAudio fallback if buffer not yet ready
      const path = AUDIO_FILES[key];
      if (path) {
        const el = new Audio(encodeURI(path));
        el.volume = Math.min(1, volume);
        el.play().catch(() => {});
      }
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;

    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.masterGain);
    src.start(0);
  }

  // ---- Seamless Looping Fireplace Crackle (10_fireplace_loop) ----
  async setFireplaceSound(enabled) {
    if (enabled === this.firePlaying) return;
    this.firePlaying = enabled;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (enabled) {
      const buf = await this._getBuffer('fireplaceLoop');
      if (!buf || !this.firePlaying) return;
      this._stopFireNodeImmediate();

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const g = ctx.createGain();
      const targetVol = this._calcFireVolume();
      g.gain.setValueAtTime(0.001, ctx.currentTime);
      g.gain.linearRampToValueAtTime(targetVol, ctx.currentTime + 0.4);

      src.connect(g);
      g.connect(this.masterGain);
      src.start(0);
      this.fireSource = src;
      this.fireGain = g;
    } else if (this.fireGain) {
      const g = this.fireGain;
      const src = this.fireSource;
      this.fireGain = null;
      this.fireSource = null;
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.001, g.gain.value), now);
      g.gain.linearRampToValueAtTime(0.0001, now + 0.35);
      window.setTimeout(() => {
        try { src && src.stop(); } catch (_) {}
      }, 380);
    }
  }

  _calcFireVolume() {
    return this.fireLevel <= 0.02 ? 0.001 : (0.08 + this.fireLevel * 0.46);
  }

  _stopFireNodeImmediate() {
    if (this.fireSource) {
      try { this.fireSource.stop(); } catch (_) {}
      this.fireSource = null;
    }
    this.fireGain = null;
  }

  setFireplaceLevel(level01) {
    this.fireLevel = Math.max(0, Math.min(1, level01));
    if (this.fireGain && this.ctx && this.firePlaying) {
      this.fireGain.gain.setTargetAtTime(this._calcFireVolume(), this.ctx.currentTime, 0.12);
    }
  }

  // ---- Seamless Looping Music Box Melody (06_carousel_musicbox) ----
  async setMusicBox(enabled) {
    if (enabled === this.musicPlaying) return;
    this.musicPlaying = enabled;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (enabled) {
      const buf = await this._getBuffer('musicboxLoop');
      if (!buf || !this.musicPlaying) return;
      if (this.musicSource) {
        try { this.musicSource.stop(); } catch (_) {}
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.33, ctx.currentTime + 0.45);

      src.connect(g);
      g.connect(this.masterGain);
      src.start(0);
      this.musicSource = src;
      this.musicGain = g;
    } else if (this.musicGain) {
      const g = this.musicGain;
      const src = this.musicSource;
      this.musicGain = null;
      this.musicSource = null;
      const now = ctx.currentTime;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.001, g.gain.value), now);
      g.gain.linearRampToValueAtTime(0.0001, now + 0.4);
      window.setTimeout(() => {
        try { src && src.stop(); } catch (_) {}
      }, 440);
    }
  }

  // ---- Background Music (Differences / prod.lhb) ----
  _fadeBgmTo(targetVol, durationMs = 600, onDone = null) {
    if (this.bgmFadeTimer) {
      clearInterval(this.bgmFadeTimer);
      this.bgmFadeTimer = null;
    }
    const startVol = this.bgmAudio.volume;
    const steps = 18;
    let step = 0;
    this.bgmFadeTimer = window.setInterval(() => {
      step++;
      const t = Math.min(1, step / steps);
      this.bgmAudio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
      if (step >= steps) {
        clearInterval(this.bgmFadeTimer);
        this.bgmFadeTimer = null;
        if (onDone) onDone();
      }
    }, Math.max(16, Math.round(durationMs / steps)));
  }

  async startBgm() {
    if (this.bgmPlaying && !this.bgmAudio.paused) return true;
    try {
      this.bgmAudio.volume = 0.02;
      await this.bgmAudio.play();
      this.bgmPlaying = true;
      this._fadeBgmTo(0.40, 900);
      return true;
    } catch (_) {
      this.bgmPlaying = false;
      return false;
    }
  }

  pauseBgm() {
    this.bgmPlaying = false;
    if (this.bgmAudio.paused) return;
    this._fadeBgmTo(0, 350, () => {
      if (!this.bgmPlaying) this.bgmAudio.pause();
    });
  }

  // ---- Dedicated Interaction One-Shot Real Sounds (lowered another 15%; fireplace & BGM unchanged) ----
  playTreeLightOn() {
    this._playOneShot('treeOn', 0.37);
  }

  playTreeSparkle() {
    this._playOneShot('treeSparkle', 0.42);
  }

  playGiftChime(open = true) {
    this._playOneShot('giftOpen', open ? 0.45 : 0.26, open ? 1.0 : 0.92);
  }

  playStockingConfetti() {
    this._playOneShot('stocking', 0.43);
  }

  playSleighBells() {
    this._playOneShot('sleigh', 0.41);
  }

  playPageFlip() {
    this._playOneShot('bookFlip', 0.42);
  }

  playNutcracker() {
    this._playOneShot('nutcracker', 0.46);
  }

  playMusicBoxOpen() {
    this._playOneShot('musicboxPopup', 0.45);
  }

  playCatPurr() {
    this._playOneShot('catPurr', 0.48);
  }

  playMagicBurst() {
    this._playOneShot('treeSparkle', 0.37);
  }

  // Soft muted UI click (reuses very soft gentle gift chime tail or tiny woody tap)
  playClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.035);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.023, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}
