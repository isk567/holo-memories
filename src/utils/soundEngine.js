// Procedural Web Audio API Synthesizer for tactile foil crinkles, pack rips, card slides & holo chimes

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('holo_sound_muted') === '1';
    this.lastCrinkleAt = 0;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    localStorage.setItem('holo_sound_muted', this.muted ? '1' : '0');
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  haptic(pattern = 12) {
    try {
      if (navigator.vibrate) {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore on unsupported devices
    }
  }

  playTone(freq, duration = 0.25, type = 'sine', volume = 0.12, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playUnlockChime() {
    this.haptic([15, 30, 20]);
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.42, 'triangle', 0.09, idx * 0.055);
    });
  }

  playFoilCrinkle(intensity = 0.5) {
    const perfNow = performance.now();
    if (perfNow - this.lastCrinkleAt < 48) return;
    this.lastCrinkleAt = perfNow;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const duration = 0.045;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (i % 7 < 2 ? 1 : 0.35);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200 + Math.random() * 2400;
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    const vol = Math.min(0.11, 0.03 + intensity * 0.08);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  playPackRip() {
    this.haptic([25, 20, 45]);
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Metallic tear noise sweep
    const duration = 0.34;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = 1 - i / bufferSize;
      data[i] = (Math.random() * 2 - 1) * Math.pow(env, 0.55);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(5800, ctx.currentTime + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();

    // Sparkling aura burst underneath
    [587.33, 880, 1174.66, 1760].forEach((freq, i) => {
      this.playTone(freq, 0.5, 'sine', 0.075, 0.08 + i * 0.05);
    });
  }

  playCardSlide() {
    this.haptic(10);
    const ctx = this.ensureContext();
    if (!ctx) return;

    const duration = 0.11;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2800, ctx.currentTime + duration);
    filter.Q.value = 1.3;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  playCardReveal(rarity = 'ir') {
    if (rarity === 'gold' || rarity === 'sir') {
      this.haptic([20, 30, 20, 30, 50]);
      const chord = [523.25, 659.25, 783.99, 987.77, 1318.51, 1567.98, 2093.0];
      chord.forEach((f, idx) => {
        this.playTone(f, 0.72, idx % 2 === 0 ? 'triangle' : 'sine', 0.085, idx * 0.055);
      });
    } else if (rarity === 'ir') {
      this.haptic([15, 25, 25]);
      [659.25, 830.61, 987.77, 1318.51].forEach((f, idx) => {
        this.playTone(f, 0.45, 'triangle', 0.075, idx * 0.06);
      });
    } else {
      this.haptic(12);
      [587.33, 880].forEach((f, idx) => {
        this.playTone(f, 0.28, 'sine', 0.06, idx * 0.05);
      });
    }
  }

  playPageFlip() {
    this.haptic(8);
    this.playCardSlide();
  }
}

export const soundEngine = new SoundEngine();
