import { GameSettings } from '../types/game';

type AmbientMode = 'childhood' | 'college' | 'engineering' | 'coding' | 'ai' | 'gamedev' | 'future';

const WORLD_SCALES: Record<AmbientMode, number[]> = {
  childhood: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25], // C major pentatonic warm
  college: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88], // B minor contemplative
  engineering: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0], // A minor focused
  coding: [196.0, 233.08, 261.63, 293.66, 349.23, 392.0], // G minor synth pulse
  ai: [207.65, 246.94, 277.18, 329.63, 369.99, 415.3], // Futuristic C#m9
  gamedev: [261.63, 311.13, 349.23, 392.0, 466.16, 523.25], // Energetic C minor pentatonic
  future: [293.66, 369.99, 440.0, 493.88, 554.37, 587.33], // D major uplifting
};

class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientTimer: number | null = null;
  private currentMode: AmbientMode | null = null;
  private stepIdx = 0;
  private settings: GameSettings = {
    masterVolume: 0.7,
    musicVolume: 0.45,
    sfxVolume: 0.75,
    cameraSensitivity: 1,
    shadowsEnabled: true,
    showTouchControls: false,
    reducedMotion: false,
    timeOfDayOverride: 'auto',
    weatherMode: 'auto',
    graphicsQuality: 'high',
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public updateSettings(next: GameSettings): void {
    this.settings = next;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.35, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.45, now, 0.04);
  }

  public startAmbient(mode: AmbientMode): void {
    if (this.currentMode === mode && this.ambientTimer !== null) return;
    this.stopAmbient();
    this.currentMode = mode;
    const playStep = () => {
      if (!this.ctx || this.ctx.state !== 'running' || !this.musicGain) return;
      if (this.settings.masterVolume <= 0.01 || this.settings.musicVolume <= 0.01) return;
      const scale = WORLD_SCALES[mode];
      const freq = scale[(this.stepIdx * 2 + (this.stepIdx % 3)) % scale.length];
      const padFreq = scale[0] * 0.5;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = mode === 'coding' || mode === 'ai' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.55);

      if (this.stepIdx % 4 === 0) {
        const bass = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(padFreq, now);
        bGain.gain.setValueAtTime(0.0001, now);
        bGain.gain.exponentialRampToValueAtTime(0.22, now + 0.4);
        bGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
        bass.connect(bGain);
        bGain.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 3.3);
      }

      this.stepIdx++;
    };
    this.ambientTimer = window.setInterval(playStep, mode === 'gamedev' || mode === 'coding' ? 750 : 1050);
  }

  public stopAmbient(): void {
    if (this.ambientTimer !== null) {
      clearInterval(this.ambientTimer);
      this.ambientTimer = null;
    }
    this.currentMode = null;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.25,
    slideTo?: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (this.settings.masterVolume <= 0.01 || this.settings.sfxVolume <= 0.01) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    }
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public playUiClick(): void {
    this.playTone(620, 0.07, 'triangle', 0.18, 480);
  }

  public playInteract(): void {
    this.playTone(523.25, 0.12, 'sine', 0.22, 659.25);
  }

  public playJump(): void {
    this.playTone(190, 0.18, 'sine', 0.2, 410);
  }

  public playFootstep(sprinting: boolean): void {
    this.playTone(sprinting ? 115 : 95, 0.045, 'triangle', sprinting ? 0.12 : 0.08, 60);
  }

  public playCollectible(): void {
    this.playTone(587.33, 0.14, 'sine', 0.22);
    this.playTone(880.0, 0.2, 'sine', 0.22, undefined, 0.08);
  }

  public playMissionComplete(): void {
    this.playTone(440, 0.15, 'triangle', 0.25, undefined, 0);
    this.playTone(554.37, 0.15, 'triangle', 0.25, undefined, 0.1);
    this.playTone(659.25, 0.22, 'triangle', 0.28, undefined, 0.2);
    this.playTone(880, 0.4, 'sine', 0.3, undefined, 0.32);
  }

  public playAchievement(): void {
    this.playTone(523.25, 0.18, 'sine', 0.25, undefined, 0);
    this.playTone(659.25, 0.18, 'sine', 0.25, undefined, 0.09);
    this.playTone(783.99, 0.22, 'sine', 0.25, undefined, 0.18);
    this.playTone(1046.5, 0.45, 'triangle', 0.28, undefined, 0.27);
  }

  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  public startEngineSound(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || this.engineOsc) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(52, now);
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(26, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.18);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    sub.start(now);

    this.engineOsc = osc;
    this.engineSubOsc = sub;
    this.engineFilter = filter;
    this.engineGain = gain;
  }

  public updateEngineRpm(speedNorm: number, throttling: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    const clamped = Math.min(1, Math.max(0, speedNorm));
    const baseFreq = 46 + clamped * 96 + (throttling ? 14 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(190 + clamped * 440 + (throttling ? 120 : 0), now, 0.08);
    const vol = this.settings.masterVolume <= 0.01 || this.settings.sfxVolume <= 0.01
      ? 0.0001
      : 0.07 + clamped * 0.08 + (throttling ? 0.03 : 0);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  }

  public stopEngineSound(): void {
    if (!this.ctx) return;
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
    } catch {
      // ignore if already stopped
    }
    this.engineOsc?.disconnect();
    this.engineSubOsc?.disconnect();
    this.engineFilter?.disconnect();
    this.engineGain?.disconnect();
    this.engineOsc = null;
    this.engineSubOsc = null;
    this.engineFilter = null;
    this.engineGain = null;
  }

  public playCarHorn(): void {
    this.playTone(415, 0.22, 'sawtooth', 0.16);
    this.playTone(523, 0.22, 'sawtooth', 0.14, undefined, 0.01);
  }

  public playCarDoor(): void {
    this.playTone(135, 0.09, 'triangle', 0.22, 65);
    this.playTone(210, 0.07, 'sine', 0.12, 120, 0.05);
  }

  public playBrakeScreech(): void {
    this.playTone(940, 0.14, 'triangle', 0.06, 720);
  }

  public playError(): void {
    this.playTone(210, 0.2, 'sawtooth', 0.16, 130);
  }
}

export const audioEngine = new ProceduralAudioEngine();
