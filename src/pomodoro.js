/**
 * Timestamp-based Pomodoro engine (immune to OS sleep/hibernation drift).
 * Supports focus -> short/long break cycles and Gentle Rule credit on early reset.
 */

export class PomodoroTimer {
  constructor({ config = {}, callbacks = {} } = {}) {
    this.config = {
      focusMin: Math.max(1, Number(config.focusMin) || 25),
      shortBreakMin: Math.max(1, Number(config.shortBreakMin) || 5),
      longBreakMin: Math.max(1, Number(config.longBreakMin) || 15),
      cyclesBeforeLongBreak: Math.max(1, Number(config.cyclesBeforeLongBreak) || 4),
    };
    this.callbacks = callbacks;

    this.phase = 'focus'; // 'focus' | 'shortBreak' | 'longBreak'
    this.cycleIndex = 1;  // 1..cyclesBeforeLongBreak
    this.running = false;
    this.remainingSec = this.config.focusMin * 60;
    this.targetEndMs = 0;
    this.sessionStartedAt = null;
    this.focusElapsedSec = 0;
    this.lastTickMs = 0;
  }

  getPhaseDurationSec(phase = this.phase) {
    if (phase === 'shortBreak') return this.config.shortBreakMin * 60;
    if (phase === 'longBreak') return this.config.longBreakMin * 60;
    return this.config.focusMin * 60;
  }

  updateConfig(nextConfig = {}) {
    const prevDuration = this.getPhaseDurationSec();
    this.config = {
      focusMin: Math.max(1, Number(nextConfig.focusMin ?? this.config.focusMin) || 25),
      shortBreakMin: Math.max(1, Number(nextConfig.shortBreakMin ?? this.config.shortBreakMin) || 5),
      longBreakMin: Math.max(1, Number(nextConfig.longBreakMin ?? this.config.longBreakMin) || 15),
      cyclesBeforeLongBreak: Math.max(
        1,
        Number(nextConfig.cyclesBeforeLongBreak ?? this.config.cyclesBeforeLongBreak) || 4
      ),
    };
    if (!this.running && Math.abs(this.remainingSec - prevDuration) < 1) {
      this.remainingSec = this.getPhaseDurationSec();
      this.emitState();
    }
  }

  getState() {
    return {
      phase: this.phase,
      cycleIndex: this.cycleIndex,
      cyclesBeforeLongBreak: this.config.cyclesBeforeLongBreak,
      running: this.running,
      remainingSec: Math.max(0, Math.ceil(this.remainingSec)),
      targetEndMs: this.running ? this.targetEndMs : 0,
      focusElapsedSec: this.focusElapsedSec,
      isFocusing: this.running && this.phase === 'focus',
    };
  }

  emitTick() {
    if (this.callbacks.onTick) {
      this.callbacks.onTick(this.getState());
    }
  }

  emitState() {
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange(this.getState());
    }
  }

  start(nowMs = Date.now()) {
    if (this.running) return;
    if (this.remainingSec <= 0) {
      this.remainingSec = this.getPhaseDurationSec();
    }
    if (this.phase === 'focus' && !this.sessionStartedAt) {
      this.sessionStartedAt = new Date(nowMs).toISOString();
    }
    this.running = true;
    this.lastTickMs = nowMs;
    this.targetEndMs = nowMs + this.remainingSec * 1000;
    this.emitState();
    this.emitTick();
  }

  startQuickTest(seconds = 5, nowMs = Date.now()) {
    const dur = Math.max(1, Number(seconds) || 5);
    this.phase = 'focus';
    this.remainingSec = dur;
    this.focusElapsedSec = 0;
    this.sessionStartedAt = new Date(nowMs - dur * 1000).toISOString();
    this.running = true;
    this.lastTickMs = nowMs;
    this.targetEndMs = nowMs + dur * 1000;
    this.emitState();
    this.emitTick();
  }

  pause(nowMs = Date.now()) {
    if (!this.running) return;
    this.syncElapsed(nowMs);
    this.running = false;
    this.emitState();
    this.emitTick();
  }

  toggle(nowMs = Date.now()) {
    if (this.running) this.pause(nowMs);
    else this.start(nowMs);
  }

  syncElapsed(nowMs = Date.now()) {
    if (!this.running) return;
    const msLeft = this.targetEndMs - nowMs;
    const prevRem = this.remainingSec;
    this.remainingSec = Math.max(0, msLeft / 1000);
    if (this.phase === 'focus') {
      const deltaSec = Math.max(0, prevRem - this.remainingSec);
      this.focusElapsedSec += deltaSec;
    }
    this.lastTickMs = nowMs;
  }

  tick(nowMs = Date.now()) {
    if (!this.running) return;
    this.syncElapsed(nowMs);
    this.emitTick();

    if (this.remainingSec <= 0) {
      this.completeCurrentPhase(nowMs);
    }
  }

  completeCurrentPhase(nowMs = Date.now()) {
    this.running = false;
    if (this.phase === 'focus') {
      const minutes = Math.max(1, Math.round(this.getPhaseDurationSec('focus') / 60));
      const startedAt = this.sessionStartedAt || new Date(nowMs - minutes * 60000).toISOString();
      const endedAt = new Date(nowMs).toISOString();

      const isLong = this.cycleIndex >= this.config.cyclesBeforeLongBreak;
      const nextPhase = isLong ? 'longBreak' : 'shortBreak';
      this.phase = nextPhase;
      this.remainingSec = this.getPhaseDurationSec(nextPhase);
      this.focusElapsedSec = 0;
      this.sessionStartedAt = null;

      if (this.callbacks.onSessionComplete) {
        this.callbacks.onSessionComplete({ minutes, startedAt, endedAt });
      }
    } else {
      const completedPhase = this.phase;
      if (completedPhase === 'longBreak') {
        this.cycleIndex = 1;
      } else {
        this.cycleIndex = Math.min(this.config.cyclesBeforeLongBreak, this.cycleIndex + 1);
      }
      this.phase = 'focus';
      this.remainingSec = this.getPhaseDurationSec('focus');
      this.focusElapsedSec = 0;
      this.sessionStartedAt = null;

      if (this.callbacks.onBreakComplete) {
        this.callbacks.onBreakComplete({ breakType: completedPhase });
      }
    }
    this.emitState();
    this.emitTick();
  }

  reset(nowMs = Date.now()) {
    if (this.running) {
      this.syncElapsed(nowMs);
    }
    const elapsedMin = this.focusElapsedSec / 60;
    const wasFocus = this.phase === 'focus';
    const startedAt = this.sessionStartedAt;

    this.running = false;
    this.remainingSec = this.getPhaseDurationSec(this.phase);
    this.focusElapsedSec = 0;
    this.sessionStartedAt = null;

    if (wasFocus && elapsedMin > 0.1 && this.callbacks.onPartialSession) {
      this.callbacks.onPartialSession({
        minutes: elapsedMin,
        startedAt: startedAt || new Date(nowMs - elapsedMin * 60000).toISOString(),
        endedAt: new Date(nowMs).toISOString(),
      });
    }

    this.emitState();
    this.emitTick();
  }

  skipPhase(nowMs = Date.now()) {
    if (this.running) {
      this.syncElapsed(nowMs);
    }
    if (this.phase === 'focus') {
      const elapsedMin = this.focusElapsedSec / 60;
      if (elapsedMin > 0.1 && this.callbacks.onPartialSession) {
        this.callbacks.onPartialSession({
          minutes: elapsedMin,
          startedAt: this.sessionStartedAt || new Date(nowMs - elapsedMin * 60000).toISOString(),
          endedAt: new Date(nowMs).toISOString(),
        });
      }
      const isLong = this.cycleIndex >= this.config.cyclesBeforeLongBreak;
      this.phase = isLong ? 'longBreak' : 'shortBreak';
    } else {
      this.cycleIndex = this.phase === 'longBreak'
        ? 1
        : Math.min(this.config.cyclesBeforeLongBreak, this.cycleIndex + 1);
      this.phase = 'focus';
    }

    this.running = false;
    this.remainingSec = this.getPhaseDurationSec(this.phase);
    this.focusElapsedSec = 0;
    this.sessionStartedAt = null;
    this.emitState();
    this.emitTick();
  }
}
