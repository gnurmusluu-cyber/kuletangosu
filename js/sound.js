/**
 * Web Audio API Prosedürel Ses Motoru (Harici dosya gerektirmez)
 * - Doğru cevap zil sesi
 * - Vinç bırakma sesi
 * - Bina katı oturma tok sesi
 * - "Tam İsabet" kombo melodisi
 * - Yanlış cevap / can kaybı sesi
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, duration, type = 'sine', volume = 0.14, delay = 0, freqEnd = null) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noise(duration = 0.14, volume = 0.12, delay = 0) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const count = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, count, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / count);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  // Doğru cevap zil sesi
  playCorrect() {
    this._tone(587.33, 0.12, 'triangle', 0.15, 0);
    this._tone(880.0, 0.22, 'sine', 0.15, 0.08);
  }

  // Vinç bırakma sesi
  playDrop() {
    this._tone(420, 0.14, 'sine', 0.11, 0, 170);
  }

  // Bina katı oturma tok sesi
  playPlace() {
    this._tone(135, 0.13, 'triangle', 0.22, 0, 62);
    this._noise(0.09, 0.11, 0);
  }

  // "Tam İsabet" kombo melodisi
  playPerfect(streak = 1) {
    const boost = Math.pow(1.06, Math.min(streak - 1, 7));
    this.playPlace();
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      this._tone(n * boost, 0.2, 'triangle', 0.15, 0.03 + i * 0.055);
    });
  }

  // Yanlış cevap / can kaybı sesi (yumuşak arcade tonu)
  playLoseHeart() {
    this._tone(310, 0.14, 'triangle', 0.11, 0, 220);
    this._tone(220, 0.22, 'sine', 0.11, 0.12, 145);
  }

  // Iskalanan katı balonun yakalayıp havaya kaldırma sesi (sevimli pıt + yükseliş)
  playBalloonRescue() {
    this._tone(380, 0.08, 'sine', 0.13, 0, 720);
    this._tone(523.25, 0.18, 'triangle', 0.11, 0.07, 783.99);
    this._tone(659.25, 0.24, 'sine', 0.1, 0.16, 987.77);
  }

  // Sıralama değişim bildirimi
  playRankUp() {
    this._tone(659.25, 0.1, 'sine', 0.09, 0);
    this._tone(987.77, 0.16, 'sine', 0.09, 0.08);
  }

  playClick() {
    this._tone(720, 0.045, 'sine', 0.07, 0, 520);
  }

  playVictory() {
    const notes = [
      [523.25, 0.14, 0],
      [659.25, 0.14, 0.14],
      [783.99, 0.14, 0.28],
      [1046.5, 0.34, 0.42],
      [783.99, 0.14, 0.62],
      [1046.5, 0.48, 0.78],
    ];
    notes.forEach(([f, d, t]) => this._tone(f, d, 'triangle', 0.16, t));
  }
}

export const sound = new SoundEngine();
