import {
  applyMute,
  motifIntervalMs,
  musicGainForStyle,
  padCutoffHz,
  windGainForStyle,
  windIntensity,
  type AdaptiveAudioParams,
  type AudioMix,
} from "../core/audioState";
import type { SoundscapeStyle } from "../core/settings";

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private started = false;
  private mix: AudioMix;
  private motifTimer = 0;
  private nextMotif = 0;
  private style: SoundscapeStyle;

  constructor(mix: AudioMix) {
    this.mix = mix;
    this.style = mix.style;
  }

  unlock(): void {
    if (this.started) {
      void this.ctx?.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.windGain = this.ctx.createGain();
    this.padFilter = this.ctx.createBiquadFilter();
    this.padFilter.type = "lowpass";
    this.padFilter.frequency.value = 1400;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = "lowpass";
    this.windFilter.frequency.value = 1400;
    this.windFilter.Q.value = 0.4;

    const delay = this.ctx.createDelay(1.8);
    delay.delayTime.value = 0.42;
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.28;
    this.padFilter.connect(this.musicGain);
    this.padFilter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(this.musicGain);
    this.musicGain.connect(this.master);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);

    this.startPads();
    this.startBass();
    this.startWind();
    this.applyMix();
    this.started = true;
    void this.ctx.resume();
  }

  setMix(mix: AudioMix): void {
    this.mix = mix;
    this.style = mix.style;
    this.applyMix();
  }

  update(dt: number, params: AdaptiveAudioParams): void {
    if (!this.started || !this.ctx || !this.padFilter || !this.windFilter || !this.windGain) return;
    this.padFilter.frequency.setTargetAtTime(padCutoffHz(params), this.ctx.currentTime, 0.4);
    this.windFilter.frequency.setTargetAtTime(900 + params.airspeed * 18, this.ctx.currentTime, 0.35);
    const winds = applyMute(this.mix);
    const wind = windGainForStyle(this.style, winds.wind) * windIntensity(params);
    this.windGain.gain.setTargetAtTime(wind, this.ctx.currentTime, 0.2);

    this.motifTimer += dt * 1000;
    if (this.motifTimer >= this.nextMotif) {
      this.motifTimer = 0;
      this.nextMotif = motifIntervalMs(params, this.style);
      if (this.style !== "pureWind" && !this.mix.muted && !params.paused) this.playMotif(params);
    }
  }

  private applyMix(): void {
    if (!this.musicGain || !this.windGain) return;
    const g = applyMute(this.mix);
    this.musicGain.gain.value = musicGainForStyle(this.style, g.music);
    this.windGain.gain.value = windGainForStyle(this.style, g.wind) * 0.4;
  }

  private startPads(): void {
    if (!this.ctx || !this.padFilter) return;
    const freqs = [196.0, 246.94, 293.66, 392.0, 493.88];
    freqs.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = i % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = freq;
      const gain = this.ctx!.createGain();
      gain.gain.value = 0.045;
      const lfo = this.ctx!.createOscillator();
      lfo.frequency.value = 0.03 + i * 0.011;
      const lfoGain = this.ctx!.createGain();
      lfoGain.gain.value = 0.8 + i * 0.15;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(gain);
      gain.connect(this.padFilter!);
      osc.start();
      lfo.start();
    });
  }

  private startBass(): void {
    if (!this.ctx || !this.padFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 98;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(this.padFilter);
    osc.start();
  }

  private startWind(): void {
    if (!this.ctx || !this.windFilter) return;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.86 + white * 0.14;
      data[i] = last;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const highpass = this.ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 180;
    src.connect(highpass);
    highpass.connect(this.windFilter);
    src.start();
  }

  private playMotif(params: AdaptiveAudioParams): void {
    if (!this.ctx || !this.musicGain) return;
    const scale = params.night > 0.6 ? [392, 440, 493.88, 587.33, 659.25] : [523.25, 587.33, 659.25, 783.99, 880];
    const freq = scale[Math.floor(Math.random() * scale.length)]!;
    const osc = this.ctx.createOscillator();
    osc.type = this.style === "pianoDrift" ? "triangle" : "sine";
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(this.style === "pianoDrift" ? 0.09 : 0.05, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 2.5);
  }
}
