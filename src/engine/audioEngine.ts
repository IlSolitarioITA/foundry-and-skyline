import type { RawResourceType } from '../config/resources';

interface AudioVolumeSettings {
  muted: boolean;
  master: number;
  ambient: number;
  sfx: number;
}

/**
 * Motore Audio Procedurale basato su Web Audio API nativa:
 * - Zero file esterni rotti, sblocco automatico AudioContext al primo input utente.
 * - Loop ambientali continui: vento tra gli alberi, fiume reattivo alla distanza, fauna giorno/notte.
 * - SFX reattivi: colpi su legno/pietra/metallo/cristallo, scricchiolio e tonfo alberi,
 *   frattura rocce, costruzione/demolizione, vendita monete, upgrade/ricerca.
 */
class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private started = false;
  private natureCooldown = 1.5;

  private settings: AudioVolumeSettings = {
    muted: false,
    master: 0.75,
    ambient: 0.65,
    sfx: 0.85,
  };

  public ensureUnlocked(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupGraph(ctx: AudioContext): void {
    this.masterGain = ctx.createGain();
    this.ambientGain = ctx.createGain();
    this.sfxGain = ctx.createGain();

    this.ambientGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Buffer di rumore rosa morbido (3 secondi seamless)
    const length = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
    }
    this.noiseBuffer = buffer;

    // 1. Loop Vento tra gli alberi (passa-banda modulato lentamente da LFO)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.4;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.11;
    const windLfoGain = ctx.createGain();
    windLfoGain.gain.value = 135;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.11;

    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.ambientGain);
    windSrc.start();
    windLfo.start();

    // 2. Loop Fiume (scorrimento d'acqua regolato in tempo reale dalla distanza)
    const riverSrc = ctx.createBufferSource();
    riverSrc.buffer = buffer;
    riverSrc.loop = true;

    const riverFilter = ctx.createBiquadFilter();
    riverFilter.type = 'bandpass';
    riverFilter.frequency.value = 680;
    riverFilter.Q.value = 0.7;

    this.riverGain = ctx.createGain();
    this.riverGain.gain.value = 0.02;

    riverSrc.connect(riverFilter);
    riverFilter.connect(this.riverGain);
    this.riverGain.connect(this.ambientGain);
    riverSrc.start();

    this.started = true;
    this.applyVolumes();
  }

  public updateSettings(next: AudioVolumeSettings): void {
    this.settings = next;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.ambientGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.settings.muted ? 0 : this.settings.master;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.04);
    this.ambientGain.gain.setTargetAtTime(this.settings.ambient, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx, now, 0.04);
  }

  /** Aggiorna il mix ambientale (prossimità fiume + fauna giorno/notte) dal loop 3D. */
  public updateAmbience(dt: number, riverDistance: number, nightFactor: number): void {
    if (!this.started || !this.ctx || this.ctx.state !== 'running' || this.settings.muted) return;

    const now = this.ctx.currentTime;
    if (this.riverGain) {
      const proximity = Math.max(0, 1 - riverDistance / 42);
      const target = 0.015 + proximity * proximity * 0.28;
      this.riverGain.gain.setTargetAtTime(target, now, 0.15);
    }

    if (this.windGain) {
      const windLevel = 0.11 + nightFactor * 0.04;
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.2);
    }

    // Fauna leggera: cinguettii di giorno, grilli morbidi di notte
    this.natureCooldown -= dt;
    if (this.natureCooldown <= 0) {
      if (nightFactor < 0.45) {
        this.playBirdChirp();
        this.natureCooldown = 3.2 + Math.random() * 4.5;
      } else if (nightFactor > 0.55) {
        this.playCricketPulse();
        this.natureCooldown = 1.4 + Math.random() * 2.2;
      } else {
        this.natureCooldown = 2.0;
      }
    }
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 2200 + Math.random() * 900;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.16);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.ambientGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playCricketPulse(): void {
    if (!this.ctx || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(3950 + Math.random() * 180, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.014, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
      osc.connect(gain);
      gain.connect(this.ambientGain);
      osc.start(t);
      osc.stop(t + 0.07);
    }
  }

  private playNoiseBurst(
    duration: number,
    filterFreq: number,
    q: number,
    volume: number,
    type: BiquadFilterType = 'bandpass'
  ): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now, Math.random() * 1.5, duration);
  }

  // --- SFX Reattivi ---

  public playHarvestHit(resource: RawResourceType): void {
    this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;

    if (resource === 'wood') {
      // Colpo d'ascia caldo sul tronco
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 + Math.random() * 20, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.11);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.14);
      this.playNoiseBurst(0.08, 720, 1.5, 0.18);
      return;
    }

    if (resource === 'crystal') {
      // Tintinnio cristallino acuto
      const freqs = [1880, 2820, 3760];
      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f + Math.random() * 90, now);
        gain.gain.setValueAtTime(0.11 / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28 - idx * 0.04);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + 0.3);
      });
      this.playNoiseBurst(0.06, 3200, 2.0, 0.1);
      return;
    }

    // Impatto su roccia / carbone / ferro / rame
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.09);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
    this.playNoiseBurst(0.09, 1450, 1.2, 0.22);

    // Risonanza metallica su Ferro e Rame
    if (resource === 'iron' || resource === 'copper') {
      const ring = this.ctx.createOscillator();
      const ringGain = this.ctx.createGain();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(resource === 'iron' ? 980 : 1240, now);
      ringGain.gain.setValueAtTime(0.12, now);
      ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      ring.connect(ringGain);
      ringGain.connect(this.sfxGain);
      ring.start(now);
      ring.stop(now + 0.24);
    }
  }

  public playTreeCreak(): void {
    this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.linearRampToValueAtTime(72, now + 0.32);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 4.5;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playTreeThud(): void {
    this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.26);
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
    // Fruscio di foglie all'impatto
    this.playNoiseBurst(0.28, 950, 0.8, 0.2);
  }

  public playRockFracture(): void {
    this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.25);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.3);
    this.playNoiseBurst(0.24, 1100, 0.9, 0.28);
  }

  public playBuildPlace(): void {
    this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.09);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
    this.playNoiseBurst(0.05, 1900, 1.8, 0.14);
  }

  public playDemolish(): void {
    this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    this.playNoiseBurst(0.2, 650, 0.9, 0.24);
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.16);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playCoinSell(): void {
    this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    [880, 1318.5].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playUpgradeUnlock(): void {
    this.ensureUnlocked();
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }
}

export const audioEngine = new ProceduralAudioEngine();
