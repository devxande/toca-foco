/**
 * Zero-dependency Web Audio API engine for Phase 0.
 * Generates seamless crossfaded pink/brown rain noise + a gentle warm lo-fi Rhodes pad
 * with smooth fade-in/out and zero loop clicks.
 */

const CHORD_PROGRESSION = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0],  // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 349.23], // G6/G7sus
];

export class CozyAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.rainGain = null;
    this.padGain = null;
    this.rainSource = null;
    this.chordTimer = null;
    this.chordStep = 0;
    this.playing = false;
    this.rainEnabled = true;
  }

  ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(this.ctx.destination);

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = this.rainEnabled ? 0.32 : 0.0;
    this.rainGain.connect(this.masterGain);

    this.padGain = this.ctx.createGain();
    this.padGain.gain.value = 0.14;
    this.padGain.connect(this.masterGain);

    this.startRainBuffer();
  }

  /**
   * Build a 4-second seamless pink/brown rain buffer with crossfaded edges
   * so loop=true produces zero clicks.
   */
  startRainBuffer() {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.2;
    }

    // Crossfade the final 0.15s with the start of the buffer for seamless looping
    const fadeSamples = Math.floor(sampleRate * 0.15);
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.5;
    filter.connect(this.rainGain);

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(filter);
    source.start();
    this.rainSource = source;
  }

  playNextChord() {
    if (!this.playing || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = CHORD_PROGRESSION[this.chordStep % CHORD_PROGRESSION.length];
    this.chordStep += 1;

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(750, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18 / notes.length, now + 0.45);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.padGain);

      osc.start(now + idx * 0.05);
      osc.stop(now + 4.0);
    });
  }

  async toggle() {
    this.ensureContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    if (!this.playing) {
      this.playing = true;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.85, now + 0.6);

      this.playNextChord();
      this.chordTimer = setInterval(() => this.playNextChord(), 3800);
    } else {
      this.playing = false;
      if (this.chordTimer) {
        clearInterval(this.chordTimer);
        this.chordTimer = null;
      }
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.4);
    }

    return this.playing;
  }

  setRainEnabled(enabled) {
    this.rainEnabled = Boolean(enabled);
    if (!this.ctx || !this.rainGain) return;
    const now = this.ctx.currentTime;
    this.rainGain.gain.cancelScheduledValues(now);
    this.rainGain.gain.linearRampToValueAtTime(this.rainEnabled ? 0.32 : 0.0, now + 0.25);
  }

  isPlaying() {
    return this.playing;
  }
}
