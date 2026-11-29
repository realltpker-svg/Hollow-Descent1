import type { Settings } from '../types';

/** Procedural Web Audio SFX + layered ambience/music. */
export class AudioManager {
  ctx: AudioContext | null = null;
  settings: Settings;
  private ambGain: GainNode | null = null;
  private musGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambNodes: OscillatorNode[] = [];
  private musNodes: OscillatorNode[] = [];
  private started = false;
  private bossMode = false;

  constructor(settings: Settings) {
    this.settings = settings;
  }

  async unlock() {
    if (!this.ctx) this.ctx = new AudioContext();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (!this.started) {
      this.started = true;
      this.sfxGain = this.ctx.createGain();
      this.ambGain = this.ctx.createGain();
      this.musGain = this.ctx.createGain();
      this.sfxGain.connect(this.ctx.destination);
      this.ambGain.connect(this.ctx.destination);
      this.musGain.connect(this.ctx.destination);
      this.applyVolumes();
      this.startAmbience();
      this.startMusic(false);
    }
  }

  applyVolumes() {
    if (!this.sfxGain || !this.ambGain || !this.musGain) return;
    this.sfxGain.gain.value = this.settings.sfx;
    this.ambGain.gain.value = this.settings.ambience;
    this.musGain.gain.value = this.settings.music;
  }

  setSettings(s: Settings) {
    this.settings = s;
    this.applyVolumes();
  }

  private noiseBuffer(duration = 0.2) {
    const ctx = this.ctx!;
    const n = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private tone(
    freq: number, dur: number, type: OscillatorType, vol: number,
    slide?: number, filterFreq?: number,
  ) {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    f.type = 'lowpass';
    f.frequency.value = filterFreq ?? 2400;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }

  private burst(vol: number, dur: number, filter = 1200) {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(dur);
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filter;
    f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxGain);
    src.start(t);
  }

  swing(heavy = false) {
    this.burst(heavy ? 0.22 : 0.12, heavy ? 0.18 : 0.1, heavy ? 600 : 1400);
    this.tone(heavy ? 140 : 220, heavy ? 0.16 : 0.09, 'triangle', heavy ? 0.08 : 0.05, 0.5);
  }

  hit(flesh = true, crit = false) {
    this.burst(crit ? 0.35 : 0.2, crit ? 0.2 : 0.12, flesh ? 800 : 400);
    this.tone(crit ? 90 : 160, 0.12, 'square', crit ? 0.1 : 0.05, 0.4, 900);
    if (crit) this.tone(520, 0.15, 'sine', 0.08, 1.6);
  }

  block() {
    this.burst(0.18, 0.08, 300);
    this.tone(180, 0.08, 'square', 0.06, 0.7, 500);
  }

  parry() {
    this.tone(880, 0.12, 'sine', 0.12, 1.4);
    this.tone(1320, 0.18, 'triangle', 0.08, 1.2);
    this.burst(0.15, 0.1, 2000);
  }

  dodge() {
    this.burst(0.1, 0.12, 900);
    this.tone(260, 0.1, 'sine', 0.04, 0.6);
  }

  footstep() {
    this.burst(0.04, 0.05, 250);
  }

  loot(rarity: 'common' | 'rare' | 'legendary') {
    const base = rarity === 'legendary' ? 520 : rarity === 'rare' ? 400 : 300;
    this.tone(base, 0.12, 'sine', 0.08, 1.5);
    this.tone(base * 1.5, 0.18, 'triangle', 0.06, 1.3);
  }

  levelUp() {
    [440, 554, 659, 880].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.25, 'sine', 0.1, 1.05), i * 90);
    });
  }

  death() {
    this.tone(120, 0.6, 'sawtooth', 0.1, 0.3, 400);
    this.burst(0.25, 0.4, 200);
  }

  forge() {
    this.burst(0.2, 0.15, 500);
    this.tone(200, 0.2, 'triangle', 0.08, 1.8);
  }

  ui() {
    this.tone(660, 0.05, 'sine', 0.04);
  }

  bossRoar() {
    this.tone(60, 0.8, 'sawtooth', 0.14, 0.5, 300);
    this.burst(0.3, 0.5, 180);
  }

  shockwave() {
    this.burst(0.28, 0.35, 120);
    this.tone(70, 0.35, 'sine', 0.1, 0.4);
  }

  private clearNodes(nodes: OscillatorNode[]) {
    for (const n of nodes) {
      try { n.stop(); } catch { /* */ }
    }
    nodes.length = 0;
  }

  private startAmbience() {
    if (!this.ctx || !this.ambGain) return;
    this.clearNodes(this.ambNodes);
    const freqs = [55, 82, 110, 146];
    for (const f of freqs) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const filt = this.ctx.createBiquadFilter();
      o.type = 'sine';
      o.frequency.value = f;
      filt.type = 'lowpass';
      filt.frequency.value = 400;
      g.gain.value = 0.03;
      o.connect(filt); filt.connect(g); g.connect(this.ambGain);
      o.start();
      this.ambNodes.push(o);
    }
    // Soft noise bed
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(2);
    src.loop = true;
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 400;
    g.gain.value = 0.015;
    src.connect(f); f.connect(g); g.connect(this.ambGain);
    src.start();
  }

  startMusic(boss: boolean) {
    if (!this.ctx || !this.musGain) return;
    this.bossMode = boss;
    this.clearNodes(this.musNodes);
    const base = boss ? [48, 60, 72, 96] : [65, 82, 98, 130];
    const types: OscillatorType[] = boss
      ? ['sawtooth', 'square', 'triangle', 'sine']
      : ['triangle', 'sine', 'sine', 'triangle'];
    base.forEach((f, i) => {
      const o = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      const filt = this.ctx!.createBiquadFilter();
      o.type = types[i]!;
      o.frequency.value = f;
      filt.type = 'lowpass';
      filt.frequency.value = boss ? 900 : 600;
      g.gain.value = boss ? 0.035 : 0.022;
      // gentle LFO via periodic gain pulse simulated with setInterval-ish using delay
      o.connect(filt); filt.connect(g); g.connect(this.musGain!);
      o.start();
      this.musNodes.push(o);
      // pulse
      const pulse = () => {
        if (!this.ctx || !this.musNodes.includes(o)) return;
        const t = this.ctx.currentTime;
        const peak = boss ? 0.05 : 0.028;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(peak * 0.4, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.08);
        g.gain.linearRampToValueAtTime(peak * 0.35, t + (boss ? 0.45 : 0.9));
        setTimeout(pulse, boss ? 480 : 920);
      };
      setTimeout(pulse, 50 + i * 40);
    });
  }

  setBossMusic(on: boolean) {
    if (on === this.bossMode) return;
    this.startMusic(on);
  }
}
