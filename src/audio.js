/**
 * Hybrid Web Audio API lo-fi music & 5-channel ambient mixer for Rumm Foco.
 * Supports real CC0 MP3/OGG tracks loaded from assets/audio/manifest.json with
 * dual-deck 1.5s crossfade, built-in procedural fallback tracks, 5 seamless ambient
 * channels, 4 presets, completion chime, and MediaSession integration.
 */

export const LOFI_TRACKS = [
  {
    id: 'varanda',
    title: 'Chuva na Varanda (Synth)',
    type: 'synth',
    tempoMs: 3600,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G6
    ],
  },
  {
    id: 'lisboa',
    title: 'Café em Lisboa (Synth)',
    type: 'synth',
    tempoMs: 3200,
    chords: [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 293.66, 349.23], // G7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 277.18, 329.63, 392.0],  // A7
    ],
  },
  {
    id: 'madrugada',
    title: 'Madrugada de Estudos (Synth)',
    type: 'synth',
    tempoMs: 4000,
    chords: [
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
    ],
  },
];

export const AMBIENT_CHANNELS = ['rain', 'fireplace', 'cafe', 'keyboard', 'birds'];

export const AMBIENT_PRESETS = {
  rainy_night: {
    id: 'rainy_night',
    channels: { rain: 0.65, fireplace: 0.35, cafe: 0, keyboard: 0, birds: 0 },
  },
  lisbon_cafe: {
    id: 'lisbon_cafe',
    channels: { rain: 0.15, fireplace: 0, cafe: 0.7, keyboard: 0.25, birds: 0 },
  },
  garden_morning: {
    id: 'garden_morning',
    channels: { rain: 0, fireplace: 0, cafe: 0, keyboard: 0, birds: 0.72 },
  },
  deep_focus: {
    id: 'deep_focus',
    channels: { rain: 0.4, fireplace: 0, cafe: 0, keyboard: 0.35, birds: 0 },
  },
};

export class CozyAudioEngine {
  constructor(initialConfig = {}) {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.synthGain = null;
    this.ambientMasterGain = null;
    this.channelGains = {};
    this.playing = false;

    this.tracks = LOFI_TRACKS.map((tr) => ({ ...tr, type: 'synth' }));
    this.musicVolume = initialConfig.musicVolume ?? 0.55;
    this.ambientMaster = initialConfig.ambientMaster ?? 0.7;
    this.trackIndex = initialConfig.trackIndex ?? 0;
    this.channels = {
      rain: 0.35,
      fireplace: 0,
      cafe: 0,
      keyboard: 0,
      birds: 0,
      ...(initialConfig.channels || {}),
    };

    this.decks = null;
    this.deckGains = null;
    this.activeDeck = 0;
    this.deckFadeTimers = [null, null];
    this.pauseAfterFadeTimer = null;

    this.chordTimer = null;
    this.chordStep = 0;
    this.ambientTimers = [];
    this.localMusicMuted = false;
    this.onTrackChange = null;
  }

  async loadManifest(url = './assets/audio/manifest.json') {
    try {
      const res = await fetch(url);
      if (!res.ok) return this.tracks;
      const data = await res.json();
      if (data && Array.isArray(data.tracks) && data.tracks.length > 0) {
        const fileTracks = data.tracks
          .filter((tr) => tr && tr.file && tr.title)
          .map((tr) => ({
            ...tr,
            type: 'file',
            src: tr.file.startsWith('./') ? tr.file : `./${tr.file}`,
          }));
        if (fileTracks.length > 0) {
          this.tracks = [...fileTracks, ...LOFI_TRACKS.map((tr) => ({ ...tr, type: 'synth' }))];
          this.trackIndex = ((this.trackIndex % this.tracks.length) + this.tracks.length) % this.tracks.length;
        }
      }
    } catch {
      // Keep built-in synth tracks if manifest cannot be fetched
    }
    return this.tracks;
  }

  ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.0001;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume * 0.65;
    this.musicGain.connect(this.masterGain);

    this.synthGain = this.ctx.createGain();
    this.synthGain.gain.value = 0.68;
    this.synthGain.connect(this.musicGain);

    this.ambientMasterGain = this.ctx.createGain();
    this.ambientMasterGain.gain.value = this.ambientMaster;
    this.ambientMasterGain.connect(this.masterGain);

    this.initDecks();
    this.setupAmbientChannels();
    this.setupMediaSession();
  }

  initDecks() {
    if (typeof Audio === 'undefined') return;
    this.decks = [new Audio(), new Audio()];
    this.deckGains = [this.ctx.createGain(), this.ctx.createGain()];

    this.decks.forEach((audioEl, idx) => {
      audioEl.preload = 'auto';
      audioEl.loop = false;

      const gain = this.deckGains[idx];
      gain.gain.value = 0.0001;
      const srcNode = this.ctx.createMediaElementSource(audioEl);
      srcNode.connect(gain);
      gain.connect(this.musicGain);

      audioEl.addEventListener('ended', () => {
        if (this.playing && this.activeDeck === idx && this.getCurrentTrack().type === 'file') {
          const next = this.nextTrack();
          if (this.onTrackChange) this.onTrackChange(next);
        }
      });
    });
  }

  createSeamlessNoiseBuffer(seconds, mode = 'brown') {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (mode === 'brown') {
        lastOut = (lastOut + 0.038 * white) / 1.038;
        data[i] = lastOut * 2.4;
      } else {
        lastOut = lastOut * 0.72 + white * 0.28;
        data[i] = lastOut * 1.3;
      }
    }

    const fadeSamples = Math.floor(sampleRate * 0.16);
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }
    return buffer;
  }

  setupAmbientChannels() {
    this.createLoopingNoiseChannel('rain', 'brown', 4, 'lowpass', 980, 0.5, 0.45);
    this.createLoopingNoiseChannel('fireplace', 'brown', 4, 'lowpass', 320, 0.7, 0.55);
    this.createLoopingNoiseChannel('cafe', 'pink', 5, 'bandpass', 620, 0.8, 0.32);
    this.createLoopingNoiseChannel('keyboard', 'pink', 3, 'lowpass', 420, 0.5, 0.08);
    this.createLoopingNoiseChannel('birds', 'pink', 4, 'highpass', 1800, 0.5, 0.05);
    this.startProceduralAccents();
  }

  createLoopingNoiseChannel(name, noiseMode, sec, filterType, freq, q, baseScale) {
    const chGain = this.ctx.createGain();
    chGain.gain.value = (this.channels[name] || 0) * baseScale;
    chGain.userDataBaseScale = baseScale;
    chGain.connect(this.ambientMasterGain);
    this.channelGains[name] = chGain;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;
    filter.connect(chGain);

    const src = this.ctx.createBufferSource();
    src.buffer = this.createSeamlessNoiseBuffer(sec, noiseMode);
    src.loop = true;
    src.connect(filter);
    src.start();
  }

  startProceduralAccents() {
    const fireTimer = setInterval(() => {
      if (!this.playing || (this.channels.fireplace || 0) < 0.05) return;
      if (Math.random() > 0.45) this.triggerCrackle();
    }, 380);

    const keyTimer = setInterval(() => {
      if (!this.playing || (this.channels.keyboard || 0) < 0.05) return;
      if (Math.random() > 0.35) this.triggerKeyTap();
    }, 210);

    const birdTimer = setInterval(() => {
      if (!this.playing || (this.channels.birds || 0) < 0.05) return;
      if (Math.random() > 0.5) this.triggerBirdChirp();
    }, 1800);

    this.ambientTimers.push(fireTimer, keyTimer, birdTimer);
  }

  triggerCrackle() {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1400 + Math.random() * 1800, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.04, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(env);
    env.connect(this.channelGains.fireplace);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  triggerKeyTap() {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.025);
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.channelGains.keyboard);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  triggerBirdChirp() {
    const now = this.ctx.currentTime;
    const baseFreq = 2100 + Math.random() * 700;
    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.12;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, start + 0.07);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.14, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      osc.connect(env);
      env.connect(this.channelGains.birds);
      osc.start(start);
      osc.stop(start + 0.1);
    }
  }

  playNextChord() {
    if (!this.playing || !this.ctx || this.musicVolume <= 0.01) return;
    const track = this.getCurrentTrack();
    if (!track || track.type !== 'synth') return;

    const now = this.ctx.currentTime;
    const notes = track.chords[this.chordStep % track.chords.length];
    const durSec = track.tempoMs / 1000;
    this.chordStep += 1;

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.value = 780;

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.24 / notes.length, now + 0.42);
      env.gain.exponentialRampToValueAtTime(0.0001, now + durSec + 0.25);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.synthGain);

      osc.start(now + idx * 0.045);
      osc.stop(now + durSec + 0.35);
    });
  }

  startChordLoop() {
    this.stopChordLoop();
    const track = this.getCurrentTrack();
    if (!track || track.type !== 'synth') return;
    this.playNextChord();
    this.chordTimer = setInterval(() => this.playNextChord(), track.tempoMs);
  }

  stopChordLoop() {
    if (this.chordTimer) {
      clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
  }

  async playFileTrack(track, fadeSec = 1.5) {
    if (!this.decks || !this.deckGains) {
      this.startChordLoop();
      return;
    }
    this.stopChordLoop();

    const prevIdx = this.activeDeck;
    const nextIdx = prevIdx === 0 ? 1 : 0;
    this.activeDeck = nextIdx;

    clearTimeout(this.deckFadeTimers[nextIdx]);
    clearTimeout(this.deckFadeTimers[prevIdx]);

    const nextAudio = this.decks[nextIdx];
    const prevAudio = this.decks[prevIdx];
    const nextGain = this.deckGains[nextIdx];
    const prevGain = this.deckGains[prevIdx];

    nextAudio.src = track.src;
    nextAudio.currentTime = 0;

    const now = this.ctx.currentTime;
    nextGain.gain.cancelScheduledValues(now);
    nextGain.gain.setValueAtTime(0.0001, now);
    nextGain.gain.linearRampToValueAtTime(1.0, now + fadeSec);

    prevGain.gain.cancelScheduledValues(now);
    prevGain.gain.setValueAtTime(Math.max(0.0001, prevGain.gain.value), now);
    prevGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);

    this.deckFadeTimers[prevIdx] = setTimeout(() => {
      if (this.activeDeck !== prevIdx) {
        prevAudio.pause();
      }
    }, Math.round(fadeSec * 1000) + 60);

    try {
      await nextAudio.play();
    } catch {
      // Fallback gracefully to synth chords if file playback fails
      const synthFallback = LOFI_TRACKS[0];
      if (synthFallback) {
        this.chordStep = 0;
        const t2 = this.ctx.currentTime;
        nextGain.gain.cancelScheduledValues(t2);
        nextGain.gain.setValueAtTime(0.0001, t2);
        this.startChordLoop();
      }
    }
  }

  fadeOutDecks(fadeSec = 0.4) {
    if (!this.decks || !this.deckGains || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.deckGains.forEach((g) => {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    });
    clearTimeout(this.pauseAfterFadeTimer);
    this.pauseAfterFadeTimer = setTimeout(() => {
      if (!this.playing && this.decks) {
        this.decks.forEach((d) => d.pause());
      }
    }, Math.round(fadeSec * 1000) + 40);
  }

  async toggle() {
    this.ensureContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    clearTimeout(this.pauseAfterFadeTimer);

    const now = this.ctx.currentTime;
    if (!this.playing) {
      this.playing = true;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(0.9, now + 0.6);

      if (!this.localMusicMuted) {
        const track = this.getCurrentTrack();
        if (track.type === 'file') {
          this.playFileTrack(track, 0.7);
        } else {
          this.startChordLoop();
        }
      }
    } else {
      this.playing = false;
      this.stopChordLoop();
      this.fadeOutDecks(0.4);
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.4);
    }
    this.updateMediaSessionMetadata();
    return this.playing;
  }

  setTrack(idx) {
    const nextIdx = ((idx % this.tracks.length) + this.tracks.length) % this.tracks.length;
    this.trackIndex = nextIdx;
    this.chordStep = 0;

    const track = this.getCurrentTrack();
    if (this.ctx && this.playing && !this.localMusicMuted) {
      if (track.type === 'file') {
        this.playFileTrack(track, 1.5);
      } else {
        this.fadeOutDecks(1.0);
        const now = this.ctx.currentTime;
        const targetGain = this.musicVolume * 0.65;
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setValueAtTime(Math.max(0.0001, this.musicGain.gain.value), now);
        this.musicGain.gain.linearRampToValueAtTime(targetGain, now + 1.0);
        this.startChordLoop();
      }
    }
    this.updateMediaSessionMetadata();
    return track;
  }

  setLocalMusicMuted(muted) {
    this.localMusicMuted = Boolean(muted);
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    if (this.localMusicMuted) {
      this.stopChordLoop();
      this.fadeOutDecks(0.35);
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(Math.max(0.0001, this.musicGain.gain.value), now);
      this.musicGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
    } else {
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.linearRampToValueAtTime(this.musicVolume * 0.65, now + 0.25);
      if (this.playing) {
        const track = this.getCurrentTrack();
        if (track.type === 'file') {
          this.playFileTrack(track, 0.7);
        } else {
          this.startChordLoop();
        }
      }
    }
  }

  nextTrack() {
    return this.setTrack(this.trackIndex + 1);
  }

  prevTrack() {
    return this.setTrack(this.trackIndex - 1);
  }

  getCurrentTrack() {
    return this.tracks[this.trackIndex % this.tracks.length] || LOFI_TRACKS[0];
  }

  setMusicVolume(val) {
    this.musicVolume = Math.max(0, Math.min(1, Number(val) || 0));
    if (!this.ctx || !this.musicGain || this.localMusicMuted) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.linearRampToValueAtTime(this.musicVolume * 0.65, now + 0.15);
  }

  setAmbientMaster(val) {
    this.ambientMaster = Math.max(0, Math.min(1, Number(val) || 0));
    if (!this.ctx || !this.ambientMasterGain) return;
    const now = this.ctx.currentTime;
    this.ambientMasterGain.gain.cancelScheduledValues(now);
    this.ambientMasterGain.gain.linearRampToValueAtTime(this.ambientMaster, now + 0.15);
  }

  setChannelVolume(channel, val) {
    if (!AMBIENT_CHANNELS.includes(channel)) return;
    const clamped = Math.max(0, Math.min(1, Number(val) || 0));
    this.channels[channel] = clamped;
    const gainNode = this.channelGains[channel];
    if (!this.ctx || !gainNode) return;
    const scale = gainNode.userDataBaseScale || 0.4;
    const now = this.ctx.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.linearRampToValueAtTime(clamped * scale, now + 0.15);
  }

  applyPreset(presetId) {
    const preset = AMBIENT_PRESETS[presetId];
    if (!preset) return null;
    for (const ch of AMBIENT_CHANNELS) {
      this.setChannelVolume(ch, preset.channels[ch] ?? 0);
    }
    return { ...this.channels };
  }

  async playChime(isBreak = false) {
    this.ensureContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    const notes = isBreak ? [523.25, 659.25, 783.99] : [440.0, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const start = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.14, start + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.95);
    });
  }

  setupMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => {
        if (!this.playing) this.toggle();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        if (this.playing) this.toggle();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        const next = this.nextTrack();
        if (this.onTrackChange) this.onTrackChange(next);
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        const prev = this.prevTrack();
        if (this.onTrackChange) this.onTrackChange(prev);
      });
      this.updateMediaSessionMetadata();
    } catch {
      // Ignore if MediaSession actions are unsupported
    }
  }

  updateMediaSessionMetadata() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') {
      return;
    }
    const track = this.getCurrentTrack();
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: 'Rumm Foco',
      album: 'Cozy Lo-Fi Study Room',
    });
    navigator.mediaSession.playbackState = this.playing ? 'playing' : 'paused';
  }

  isPlaying() {
    return this.playing;
  }
}
