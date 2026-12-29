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
  private gustPhase = 0;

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
    this.padFilter.frequency.value = 1800;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 1800;
    this.windFilter.Q.value = 0.55;

    const musicHighpass = this.ctx.createBiquadFilter();
    musicHighpass.type = "highpass";
    musicHighpass.frequency.value = 300;
    musicHighpass.Q.value = 0.7;

    const delay = this.ctx.createDelay(1.8);
    delay.delayTime.value = 0.46;
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.22;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.2;
    this.padFilter.connect(musicHighpass);
    musicHighpass.connect(this.musicGain);
    musicHighpass.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(this.musicGain);
    this.musicGain.connect(this.master);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);

    this.startPads();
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
    this.padFilter.frequency.setTargetAtTime(padCutoffHz(params), this.ctx.currentTime, 0.5);
    this.gustPhase += dt * (0.35 + Math.min(1, params.airspeed / 80) * 0.25);
    const gust = 0.72 + Math.sin(this.gustPhase * 1.7) * 0.16 + Math.sin(this.gustPhase * 0.63 + 1.4) * 0.12;
    this.windFilter.frequency.setTargetAtTime(1500 + gust * 700, this.ctx.currentTime, 0.28);
    const winds = applyMute(this.mix);
    const wind = windGainForStyle(this.style, winds.wind) * windIntensity(params) * gust;
    this.windGain.gain.setTargetAtTime(wind, this.ctx.currentTime, 0.18);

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
    this.windGain.gain.value = windGainForStyle(this.style, g.wind) * 0.28;
  }

  private startPads(): void {
    if (!this.ctx || !this.padFilter) return;
    const freqs = [329.63, 392.0, 493.88, 587.33, 659.25];
    freqs.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const gain = this.ctx!.createGain();
      gain.gain.value = 0.028;
      const lfo = this.ctx!.createOscillator();
      lfo.frequency.value = 0.025 + i * 0.009;
      const lfoGain = this.ctx!.createGain();
      lfoGain.gain.value = 0.35;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(gain);
      gain.connect(this.padFilter!);
      osc.start();
      lfo.start();
    });
  }

  private startWind(): void {
    if (!this.ctx || !this.windFilter) return;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.35 + white * 0.65;
      data[i] = last;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const highpass = this.ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 900;
    highpass.Q.value = 0.6;
    src.connect(highpass);
    highpass.connect(this.windFilter);
    src.start();
  }

  private playMotif(params: AdaptiveAudioParams): void {
    if (!this.ctx || !this.musicGain) return;
    const scale = params.night > 0.6 ? [392, 440, 493.88, 587.33, 659.25] : [523.25, 587.33, 659.25, 783.99, 880];
    const freq = scale[Math.floor(Math.random() * scale.length)]!;
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(this.style === "pianoDrift" ? 0.07 : 0.04, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 2.3);
  }
}
