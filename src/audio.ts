/**
 * Small synthesized sounds (no audio files): a tick when building, a crack when something
 * snaps, a splash, and a short tune at the end of a test. Browsers only allow sound after the
 * player has pressed something, so the audio context starts on the first press.
 */
class Sound {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;

  constructor() {
    const unlock = () => {
      this.ensure();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      this.ctx = new AudioContext();
      const length = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private ready(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.ensure();
    if (ctx?.state === 'suspended') void ctx.resume();
    return ctx;
  }

  private tone(
    freq: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'sine',
    delay = 0,
    slideTo?: number,
  ): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  private burst(duration: number, volume: number, filter: BiquadFilterType, freq: number, slideTo?: number): void {
    const ctx = this.ready();
    if (!ctx || !this.noise) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f).connect(gain).connect(ctx.destination);
    src.start(t, Math.random() * 0.5, duration + 0.05);
  }

  build(): void {
    this.tone(880, 0.06, 0.08, 'triangle');
  }

  erase(): void {
    this.tone(330, 0.08, 0.08, 'triangle', 0, 220);
  }

  refuse(): void {
    this.tone(180, 0.12, 0.06, 'square');
  }

  crack(): void {
    this.burst(0.18, 0.5, 'bandpass', 1800, 500);
    this.tone(90, 0.2, 0.15, 'sine', 0, 50);
  }

  splash(size: number): void {
    this.burst(0.5 + size * 0.3, Math.min(0.15 + size * 0.2, 0.5), 'lowpass', 1600, 200);
  }

  pass(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.25, 0.09, 'triangle', i * 0.11));
  }

  fail(): void {
    this.tone(330, 0.35, 0.09, 'triangle', 0, 165);
    this.tone(247, 0.45, 0.07, 'triangle', 0.18, 110);
  }
}

export const sound = new Sound();
