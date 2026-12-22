export type BeatCallback = (beatIndex: number) => void;

/**
 * Drift-free Web Audio API lookahead scheduler for the ChordMap metronome.
 * Uses AudioContext.currentTime for sample-accurate click scheduling and
 * requestAnimationFrame to synchronize the 4 visual beat LEDs.
 */
export class MetronomeEngine {
  private audioCtx: AudioContext | null = null;
  private isRunning = false;
  private bpm = 120;
  private multiplier: 0.75 | 1 = 1;
  private beatsPerBar = 4;
  private currentBeat = 0;
  private nextNoteTime = 0;

  private readonly lookaheadMs = 25;
  private readonly scheduleAheadTime = 0.1;

  private schedulerTimer: number | null = null;
  private rafId: number | null = null;
  private visualQueue: Array<{ beat: number; time: number }> = [];
  private onBeat: BeatCallback;

  constructor(onBeat: BeatCallback) {
    this.onBeat = onBeat;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.audioCtx = new AudioCtor();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  public getEffectiveBpm(): number {
    return Math.max(30, Math.min(260, Math.round(this.bpm * this.multiplier)));
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(30, Math.min(240, Math.round(bpm)));
  }

  public setMultiplier(multiplier: 0.75 | 1): void {
    this.multiplier = multiplier;
  }

  public setBeatsPerBar(beats: number): void {
    this.beatsPerBar = Math.max(1, Math.min(12, beats));
  }

  public start(): void {
    if (this.isRunning) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.isRunning = true;
    this.currentBeat = 0;
    this.visualQueue = [];
    this.nextNoteTime = ctx.currentTime + 0.04;

    this.schedulerTimer = window.setInterval(() => this.scheduler(), this.lookaheadMs);
    this.rafId = window.requestAnimationFrame(() => this.drawVisualBeats());
  }

  public stop(): void {
    this.isRunning = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.visualQueue = [];
    this.onBeat(-1);
  }

  public dispose(): void {
    this.stop();
    if (this.audioCtx) {
      void this.audioCtx.close();
      this.audioCtx = null;
    }
  }

  private scheduler(): void {
    if (!this.isRunning || !this.audioCtx) return;

    while (this.nextNoteTime < this.audioCtx.currentTime + this.scheduleAheadTime) {
      this.scheduleClick(this.currentBeat, this.nextNoteTime);
      const secondsPerBeat = 60 / this.getEffectiveBpm();
      this.nextNoteTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % this.beatsPerBar;
    }
  }

  private scheduleClick(beat: number, time: number): void {
    const ctx = this.audioCtx;
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const isAccent = beat === 0;

    osc.type = isAccent ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isAccent ? 1050 : 720, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(isAccent ? 0.35 : 0.18, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(time);
    osc.stop(time + 0.038);

    this.visualQueue.push({ beat, time });
  }

  private drawVisualBeats(): void {
    if (!this.isRunning || !this.audioCtx) return;

    const now = this.audioCtx.currentTime;
    while (this.visualQueue.length > 0 && this.visualQueue[0].time <= now + 0.01) {
      const next = this.visualQueue.shift();
      if (next) {
        this.onBeat(next.beat);
      }
    }

    this.rafId = window.requestAnimationFrame(() => this.drawVisualBeats());
  }
}

/**
 * Averages the last 5 tap intervals, resets after 2.5s inactivity.
 */
export class TapTempoTracker {
  private timestamps: number[] = [];

  public tap(nowMs = performance.now()): number | null {
    if (this.timestamps.length > 0) {
      const last = this.timestamps[this.timestamps.length - 1];
      if (nowMs - last > 2500) {
        this.timestamps = [];
      }
    }

    this.timestamps.push(nowMs);
    if (this.timestamps.length > 6) {
      this.timestamps.shift();
    }

    if (this.timestamps.length < 2) return null;

    let sum = 0;
    for (let i = 1; i < this.timestamps.length; i += 1) {
      sum += this.timestamps[i] - this.timestamps[i - 1];
    }
    const avgMs = sum / (this.timestamps.length - 1);
    if (avgMs <= 0) return null;

    return Math.max(30, Math.min(240, Math.round(60000 / avgMs)));
  }

  public reset(): void {
    this.timestamps = [];
  }
}
