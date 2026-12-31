import { EnemySpecies, SurfaceType, WeaponId } from './types';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFeedback: GainNode | null = null;
  private echoWet: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private enabled = true;
  private intensity = 0;
  private duckLevel = 1;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.56 : 0, this.ctx.currentTime, 0.04);
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? 0.56 : 0;
      this.masterGain.connect(this.ctx.destination);

      // Subtle canyon / vault echo bus
      this.echoDelay = this.ctx.createDelay(1.0);
      this.echoDelay.delayTime.value = 0.24;
      this.echoFeedback = this.ctx.createGain();
      this.echoFeedback.gain.value = 0.26;
      this.echoWet = this.ctx.createGain();
      this.echoWet.gain.value = 0.22;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1350;

      this.echoDelay.connect(lp);
      lp.connect(this.echoFeedback);
      this.echoFeedback.connect(this.echoDelay);
      lp.connect(this.echoWet);
      this.echoWet.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.initAmbientBed();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private initAmbientBed(): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    filter.type = 'lowpass';
    filter.frequency.value = 135;
    gain.gain.value = 0.0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    this.droneOsc = osc;
    this.droneGain = gain;
  }

  public setSurfaceEcho(surface: SurfaceType): void {
    if (!this.echoDelay || !this.echoWet || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (surface === 'sand') {
      // Wide open canyon slapback echo
      this.echoDelay.delayTime.setTargetAtTime(0.28, now, 0.2);
      this.echoWet.gain.setTargetAtTime(0.24, now, 0.2);
    } else if (surface === 'water' || surface === 'obsidian') {
      this.echoDelay.delayTime.setTargetAtTime(0.32, now, 0.2);
      this.echoWet.gain.setTargetAtTime(0.32, now, 0.2);
    } else {
      this.echoDelay.delayTime.setTargetAtTime(0.18, now, 0.2);
      this.echoWet.gain.setTargetAtTime(0.18, now, 0.2);
    }
  }

  public updateCombatIntensity(target: number): void {
    this.intensity += (target - this.intensity) * 0.07;
    if (!this.ctx || !this.droneGain || !this.droneOsc || !this.enabled) return;
    const now = this.ctx.currentTime;
    const level = (0.012 + this.intensity * 0.044) * this.duckLevel;
    this.droneGain.gain.setTargetAtTime(level, now, 0.14);
    this.droneOsc.frequency.setTargetAtTime(48 + this.intensity * 26, now, 0.2);
  }

  public setMutedForPause(paused: boolean): void {
    this.duckLevel = paused ? 0.22 : 1.0;
    if (!this.ctx || !this.droneGain) return;
    if (paused) {
      this.droneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
    }
  }

  private routeOut(node: AudioNode, sendEcho = false): void {
    if (!this.masterGain) return;
    node.connect(this.masterGain);
    if (sendEcho && this.echoDelay) {
      node.connect(this.echoDelay);
    }
  }

  public playFootstep(surface: SurfaceType, sprinting: boolean, crouching = false): void {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const now = this.ctx.currentTime;
    const volScale = crouching ? 0.45 : sprinting ? 1.25 : 0.85;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 620 + Math.random() * 280;
      filter.Q.value = 2.0;
      gain.gain.setValueAtTime(0.08 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    } else if (surface === 'metal' || surface === 'obsidian') {
      filter.type = 'highpass';
      filter.frequency.value = surface === 'metal' ? 1150 : 840;
      gain.gain.setValueAtTime(0.052 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      const thump = this.ctx.createOscillator();
      const thumpGain = this.ctx.createGain();
      thump.frequency.setValueAtTime(surface === 'metal' ? 155 : 108, now);
      thump.frequency.exponentialRampToValueAtTime(52, now + 0.07);
      thumpGain.gain.setValueAtTime(0.075 * volScale, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      thump.connect(thumpGain);
      this.routeOut(thumpGain, false);
      thump.start(now);
      thump.stop(now + 0.09);
    } else {
      filter.type = 'bandpass';
      filter.frequency.value = surface === 'basalt' ? 430 + Math.random() * 140 : 540 + Math.random() * 190;
      filter.Q.value = 0.85;
      gain.gain.setValueAtTime(0.062 * volScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    }

    src.connect(filter);
    filter.connect(gain);
    this.routeOut(gain, false);
    src.start(now, Math.random() * 0.5, 0.16);
  }

  public playWeaponFire(weapon: WeaponId, isAlt = false): void {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const now = this.ctx.currentTime;

    if (weapon === 'carbine') {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(isAlt ? 1500 : 2100, now);
      f.frequency.exponentialRampToValueAtTime(220, now + 0.23);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(isAlt ? 0.52 : 0.44, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      n.connect(f);
      f.connect(g);
      this.routeOut(g, true);
      n.start(now, 0, 0.26);

      const kick = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      kick.frequency.setValueAtTime(isAlt ? 185 : 140, now);
      kick.frequency.exponentialRampToValueAtTime(34, now + 0.18);
      kg.gain.setValueAtTime(0.46, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      kick.connect(kg);
      this.routeOut(kg, false);
      kick.start(now);
      kick.stop(now + 0.21);
    } else if (weapon === 'rifle') {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(isAlt ? 2500 : 1800, now);
      f.Q.value = 1.1;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      n.connect(f);
      f.connect(g);
      this.routeOut(g, true);
      n.start(now, Math.random() * 0.4, 0.1);

      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(isAlt ? 720 : 340, now);
      o.frequency.exponentialRampToValueAtTime(88, now + 0.06);
      og.gain.setValueAtTime(0.24, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      o.connect(og);
      this.routeOut(og, false);
      o.start(now);
      o.stop(now + 0.07);
    } else if (weapon === 'railpistol') {
      // Iconic metallic rail discharge + electric crackle
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(isAlt ? 1280 : 940, now);
      o.frequency.exponentialRampToValueAtTime(isAlt ? 88 : 132, now + (isAlt ? 0.34 : 0.14));
      og.gain.setValueAtTime(isAlt ? 0.36 : 0.3, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + (isAlt ? 0.36 : 0.16));
      o.connect(og);
      this.routeOut(og, true);
      o.start(now);
      o.stop(now + (isAlt ? 0.37 : 0.17));

      const ring = this.ctx.createOscillator();
      const rg = this.ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(isAlt ? 2150 : 1680, now);
      ring.frequency.exponentialRampToValueAtTime(isAlt ? 420 : 620, now + (isAlt ? 0.28 : 0.11));
      rg.gain.setValueAtTime(0.14, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + (isAlt ? 0.3 : 0.12));
      ring.connect(rg);
      this.routeOut(rg, true);
      ring.start(now);
      ring.stop(now + (isAlt ? 0.31 : 0.13));

      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = isAlt ? 2200 : 1850;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(isAlt ? 0.3 : 0.2, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (isAlt ? 0.22 : 0.1));
      n.connect(f);
      f.connect(ng);
      this.routeOut(ng, false);
      n.start(now, 0, isAlt ? 0.24 : 0.11);
    } else {
      const o = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(165, now);
      o.frequency.exponentialRampToValueAtTime(34, now + 0.25);
      og.gain.setValueAtTime(0.52, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      o.connect(og);
      this.routeOut(og, true);
      o.start(now);
      o.stop(now + 0.3);

      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 650;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.28, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      n.connect(f);
      f.connect(ng);
      this.routeOut(ng, true);
      n.start(now, 0, 0.23);
    }
  }

  public playShellCasing(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(3400 + Math.random() * 900, now);
    g.gain.setValueAtTime(0.03, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    o.connect(g);
    this.routeOut(g, false);
    o.start(now);
    o.stop(now + 0.05);
  }

  public playRicochet(surface: 'stone' | 'metal' | 'sand'): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (surface === 'sand') return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    const f = surface === 'metal' ? 2400 + Math.random() * 800 : 1200 + Math.random() * 500;
    o.frequency.setValueAtTime(f, now);
    o.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.08);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    o.connect(g);
    this.routeOut(g, false);
    o.start(now);
    o.stop(now + 0.09);
  }

  public playExplosion(): void {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1020, now);
    f.frequency.exponentialRampToValueAtTime(95, now + 0.48);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.62, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    n.connect(f);
    f.connect(g);
    this.routeOut(g, true);
    n.start(now, 0, 0.56);

    const o = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    o.frequency.setValueAtTime(112, now);
    o.frequency.exponentialRampToValueAtTime(26, now + 0.4);
    og.gain.setValueAtTime(0.56, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    o.connect(og);
    this.routeOut(og, false);
    o.start(now);
    o.stop(now + 0.44);
  }

  public playArmorBreak(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    [1380, 1760, 920].forEach((freq, i) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(freq, now + i * 0.025);
      o.frequency.exponentialRampToValueAtTime(freq * 0.35, now + i * 0.025 + 0.14);
      g.gain.setValueAtTime(0.11, now + i * 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.025 + 0.15);
      o.connect(g);
      this.routeOut(g, false);
      o.start(now + i * 0.025);
      o.stop(now + i * 0.025 + 0.16);
    });
  }

  public playReload(stage: 'start' | 'end'): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'square';
    if (stage === 'start') {
      o.frequency.setValueAtTime(340, now);
      o.frequency.setValueAtTime(220, now + 0.045);
    } else {
      o.frequency.setValueAtTime(420, now);
      o.frequency.setValueAtTime(660, now + 0.05);
    }
    g.gain.setValueAtTime(0.095, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    o.connect(g);
    this.routeOut(g, false);
    o.start(now);
    o.stop(now + 0.12);
  }

  public playHitMarker(kind: 'hit' | 'crit' | 'armor' | 'kill'): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = kind === 'kill' ? 'triangle' : kind === 'armor' ? 'square' : 'sine';
    const baseFreq =
      kind === 'kill' ? 980 : kind === 'crit' ? 1420 : kind === 'armor' ? 620 : 780;
    o.frequency.setValueAtTime(baseFreq, now);
    o.frequency.exponentialRampToValueAtTime(
      kind === 'kill' ? 360 : baseFreq * 0.72,
      now + (kind === 'kill' ? 0.13 : 0.055),
    );
    g.gain.setValueAtTime(kind === 'kill' ? 0.24 : kind === 'crit' ? 0.18 : 0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'kill' ? 0.14 : 0.06));
    o.connect(g);
    this.routeOut(g, false);
    o.start(now);
    o.stop(now + 0.15);
  }

  public playEnemyTelegraph(species: EnemySpecies): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    if (species === 'hive' || species === 'mutant') {
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(420, now);
      o.frequency.exponentialRampToValueAtTime(980, now + 0.16);
    } else if (species === 'hound') {
      o.type = 'square';
      o.frequency.setValueAtTime(280, now);
      o.frequency.exponentialRampToValueAtTime(190, now + 0.12);
    } else if (species === 'spitter' || species === 'stalker') {
      o.type = 'triangle';
      o.frequency.setValueAtTime(760, now);
      o.frequency.exponentialRampToValueAtTime(1440, now + 0.18);
    } else if (species === 'construct' || species === 'warden' || species === 'archon') {
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(180, now);
      o.frequency.exponentialRampToValueAtTime(species === 'archon' ? 420 : 340, now + 0.26);
    } else {
      o.type = 'sine';
      o.frequency.setValueAtTime(580, now);
      o.frequency.setValueAtTime(740, now + 0.04);
    }
    g.gain.setValueAtTime(species === 'archon' ? 0.17 : 0.075, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    o.connect(g);
    this.routeOut(g, true);
    o.start(now);
    o.stop(now + 0.25);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(165, now);
    o.frequency.exponentialRampToValueAtTime(56, now + 0.16);
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    o.connect(g);
    this.routeOut(g, false);
    o.start(now);
    o.stop(now + 0.18);
  }

  public playDash(): void {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(920, now);
    f.frequency.exponentialRampToValueAtTime(280, now + 0.22);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    n.connect(f);
    f.connect(g);
    this.routeOut(g, false);
    n.start(now, 0, 0.24);
  }

  public playMantle(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, now);
    o.frequency.exponentialRampToValueAtTime(55, now + 0.12);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    o.connect(g);
    this.routeOut(g, false);
    o.start(now);
    o.stop(now + 0.14);
  }

  public playRelicChime(isCrown = false): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = isCrown
      ? [392, 493.88, 587.33, 783.99, 987.77]
      : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      const t = now + i * 0.085;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
      o.connect(g);
      this.routeOut(g, true);
      o.start(t);
      o.stop(t + 0.58);
    });
  }

  public playPickup(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(660, now);
    o.frequency.setValueAtTime(990, now + 0.055);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    o.connect(g);
    this.routeOut(g, false);
    o.start(now);
    o.stop(now + 0.2);
  }

  public playCommandPing(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, now);
    o.frequency.setValueAtTime(1180, now + 0.045);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    o.connect(g);
    this.routeOut(g, false);
    o.start(now);
    o.stop(now + 0.13);
  }

  public playCoverBreak(): void {
    if (!this.ctx || !this.noiseBuffer || !this.enabled) return;
    const now = this.ctx.currentTime;
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(700, now);
    f.frequency.exponentialRampToValueAtTime(180, now + 0.24);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    n.connect(f);
    f.connect(g);
    this.routeOut(g, true);
    n.start(now, 0, 0.26);
  }

  public playGateOpen(): void {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, now);
    o.frequency.linearRampToValueAtTime(220, now + 0.45);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    o.connect(g);
    this.routeOut(g, true);
    o.start(now);
    o.stop(now + 0.55);
  }
}

export const audio = new AudioEngine();
