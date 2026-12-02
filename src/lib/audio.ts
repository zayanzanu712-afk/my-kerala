import type { WeatherType } from '../game/types';

export interface RadioTrackInfo {
  playing: boolean;
  trackIndex: number;
  trackName: string;
}

const RADIO_TRACKS = [
  {
    name: 'Malabar Breeze',
    tempoMs: 340,
    notes: [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 349.23, 440.0, 523.25, 440.0, 349.23],
    bass: [130.81, 130.81, 130.81, 130.81, 130.81, 130.81, 146.83, 146.83, 146.83, 146.83, 146.83, 146.83],
  },
  {
    name: 'Backwater Sunset',
    tempoMs: 410,
    notes: [293.66, 369.99, 440.0, 554.37, 440.0, 369.99, 246.94, 329.63, 392.0, 493.88, 392.0, 329.63],
    bass: [146.83, 146.83, 146.83, 146.83, 146.83, 146.83, 123.47, 123.47, 123.47, 123.47, 123.47, 123.47],
  },
  {
    name: 'Monsoon Chaya',
    tempoMs: 300,
    notes: [220.0, 261.63, 329.63, 392.0, 523.25, 392.0, 196.0, 246.94, 293.66, 392.0, 440.0, 329.63],
    bass: [110.0, 110.0, 110.0, 110.0, 110.0, 110.0, 98.0, 98.0, 98.0, 98.0, 98.0, 98.0],
  },
];

class KeralaAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private radioGain: GainNode | null = null;
  private radioFilter: BiquadFilterNode | null = null;
  private initialized = false;
  private muted = false;
  private volume = 0.45;
  private birdTimer: number | null = null;
  private radioTimer: number | null = null;
  private radioPlaying = false;
  private radioTrackIdx = 0;
  private radioStep = 0;
  private radioListeners = new Set<(info: RadioTrackInfo) => void>();
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private tvOsc: OscillatorNode | null = null;
  private tvGain: GainNode | null = null;

  public unlock() {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      // Gentle ocean/backwater breeze noise bed
      const bufferSize = this.ctx.sampleRate * 3;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.96300 * b1 + white * 0.2965164;
        b2 = 0.57000 * b2 + white * 1.0526913;
        output[i] = (b0 + b1 + b2 + white * 0.1848) * 0.06;
      }

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 380;
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.22;
      windSrc.connect(windFilter);
      windFilter.connect(this.ambientGain);
      this.ambientGain.connect(this.masterGain);
      windSrc.start();

      // Monsoon rain layer (silent until weather === 'rainy')
      const rainSrc = this.ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1600;
      rainFilter.Q.value = 0.7;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0.0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      rainSrc.start();

      // Warm vintage radio bus (band-limited warm cabinet tone)
      this.radioFilter = this.ctx.createBiquadFilter();
      this.radioFilter.type = 'lowpass';
      this.radioFilter.frequency.value = 1850;
      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = 0.34;
      this.radioFilter.connect(this.radioGain);
      this.radioGain.connect(this.masterGain);

      // Engine hum bus (kept silent until driving)
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'triangle';
      this.engineOsc.frequency.value = 54;
      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc.start();

      // Villa TV spatial melody bus (kept silent unless nearby and TV is on)
      this.tvOsc = this.ctx.createOscillator();
      this.tvOsc.type = 'sine';
      this.tvOsc.frequency.value = 240;
      const tvFilter = this.ctx.createBiquadFilter();
      tvFilter.type = 'lowpass';
      tvFilter.frequency.value = 1100;
      this.tvGain = this.ctx.createGain();
      this.tvGain.gain.value = 0;
      this.tvOsc.connect(tvFilter);
      tvFilter.connect(this.tvGain);
      this.tvGain.connect(this.masterGain);
      this.tvOsc.start();

      // Occasional tropical birdsong
      this.birdTimer = window.setInterval(() => {
        if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
        if (Math.random() > 0.55) return;
        this.playBirdChirp();
      }, 4500);

      this.initialized = true;
    } catch {
      // AudioContext unavailable
    }
  }

  public getRadioState(): RadioTrackInfo {
    const t = RADIO_TRACKS[this.radioTrackIdx] || RADIO_TRACKS[0];
    return {
      playing: this.radioPlaying,
      trackIndex: this.radioTrackIdx,
      trackName: t.name,
    };
  }

  public subscribeRadio(cb: (info: RadioTrackInfo) => void): () => void {
    this.radioListeners.add(cb);
    cb(this.getRadioState());
    return () => {
      this.radioListeners.delete(cb);
    };
  }

  private emitRadio() {
    const info = this.getRadioState();
    this.radioListeners.forEach((cb) => cb(info));
  }

  private scheduleRadioTick() {
    if (this.radioTimer !== null) {
      window.clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
    const track = RADIO_TRACKS[this.radioTrackIdx] || RADIO_TRACKS[0];
    this.playRadioNote(track);
    this.radioTimer = window.setInterval(() => {
      if (!this.radioPlaying) return;
      this.playRadioNote(RADIO_TRACKS[this.radioTrackIdx] || RADIO_TRACKS[0]);
    }, track.tempoMs);
  }

  private playRadioNote(track: (typeof RADIO_TRACKS)[number]) {
    if (!this.ctx || !this.radioFilter || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const idx = this.radioStep % track.notes.length;
    const melodyFreq = track.notes[idx];
    const bassFreq = track.bass[idx];
    this.radioStep++;

    // Warm plucked marimba/guitar voice
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(melodyFreq, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.001, now + track.tempoMs / 1000 * 0.92);
    osc.connect(g);
    g.connect(this.radioFilter);
    osc.start(now);
    osc.stop(now + track.tempoMs / 1000);

    // Mellow bass pulse on every 3rd step
    if (idx % 3 === 0) {
      const bOsc = this.ctx.createOscillator();
      const bG = this.ctx.createGain();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(bassFreq, now);
      bG.gain.setValueAtTime(0.001, now);
      bG.gain.linearRampToValueAtTime(0.12, now + 0.04);
      bG.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      bOsc.connect(bG);
      bG.connect(this.radioFilter);
      bOsc.start(now);
      bOsc.stop(now + 0.58);
    }
  }

  public startRadio() {
    this.unlock();
    if (this.muted) {
      this.setMuted(false);
    }
    if (this.radioPlaying) return;
    this.radioPlaying = true;
    this.scheduleRadioTick();
    this.emitRadio();
  }

  public stopRadio() {
    this.radioPlaying = false;
    if (this.radioTimer !== null) {
      window.clearInterval(this.radioTimer);
      this.radioTimer = null;
    }
    this.emitRadio();
  }

  public toggleRadio(): boolean {
    if (this.radioPlaying) {
      this.stopRadio();
    } else {
      this.startRadio();
    }
    return this.radioPlaying;
  }

  public nextRadioTrack() {
    this.unlock();
    this.radioTrackIdx = (this.radioTrackIdx + 1) % RADIO_TRACKS.length;
    this.radioStep = 0;
    if (!this.radioPlaying) {
      this.radioPlaying = true;
    }
    this.scheduleRadioTick();
    this.emitRadio();
  }

  public setWeather(weather: WeatherType) {
    if (!this.ctx || !this.rainGain || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    const rainLevel =
      weather === 'thunderstorm' || weather === 'heavy_rain'
        ? 0.56
        : weather === 'rainy' || weather === 'light_rain'
        ? 0.34
        : 0.0;
    const windLevel =
      weather === 'thunderstorm' || weather === 'windy'
        ? 0.42
        : weather === 'misty_morning' || weather === 'foggy' || weather === 'cloudy'
        ? 0.24
        : 0.16;
    this.rainGain.gain.setTargetAtTime(rainLevel, now, 0.6);
    this.ambientGain.gain.setTargetAtTime(windLevel, now, 0.6);
  }

  public setNightAmbience(isNight: boolean) {
    if (!this.ctx || !this.masterGain || this.muted || !isNight) return;
    const now = this.ctx.currentTime;
    // Soft harmonic cricket chirp pulse
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3400, now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.015, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playThunder() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(85, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 1.2);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.45);
  }

  public playSpinTick() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playDiamondWin() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [587.33, 739.99, 880, 1174.66, 1479.98].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      g.gain.setValueAtTime(0.001, now + idx * 0.065);
      g.gain.linearRampToValueAtTime(0.11, now + idx * 0.065 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.42);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.45);
    });
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.1);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.1);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  private playBirdChirp() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1800 + Math.random() * 800;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.35, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.9, now + 0.17);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playCoin() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1318.5].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      g.gain.setValueAtTime(0.001, now + idx * 0.07);
      g.gain.linearRampToValueAtTime(0.14, now + idx * 0.07 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.3);
    });
  }

  public updateEngineSound(active: boolean, speed: number, vehicleId?: string) {
    if (!this.ctx || !this.engineOsc || !this.engineGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const absSpeed = Math.abs(speed);
    if (!active || this.muted || absSpeed < 0.05) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const id = vehicleId || '';
    const isCycle = id === 'veh_free_bike' || id === 'veh_bicycle' || id === 'bicycle';
    if (isCycle) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const isBoat = id.includes('boat');
    const isBike = id.includes('bike') || id.includes('scooter') || id.includes('motor');
    const targetFreq = isBoat
      ? 44 + absSpeed * 3.2
      : isBike
      ? 82 + absSpeed * 7.5
      : 52 + absSpeed * 5.5;
    const targetGain = Math.min(0.085, 0.025 + absSpeed * 0.003);
    this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.08);
  }

  public updateTvAudio(power: boolean, channel: number, volume: number, proximity: number) {
    if (!this.ctx || !this.tvOsc || !this.tvGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (!power || this.muted || proximity <= 0.02 || volume <= 0.01) {
      this.tvGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const channelScales = [
      [261.63, 329.63, 392.0, 523.25],
      [293.66, 369.99, 440.0, 587.33],
      [220.0, 293.66, 329.63, 440.0],
      [246.94, 311.13, 392.0, 493.88],
    ];
    const scale = channelScales[Math.abs(channel) % channelScales.length];
    const step = Math.floor(now * 2.5) % scale.length;
    this.tvOsc.frequency.setTargetAtTime(scale[step], now, 0.06);
    const targetGain = Math.max(0, Math.min(0.055, volume * proximity * 0.045));
    this.tvGain.gain.setTargetAtTime(targetGain, now, 0.12);
  }

  public playSplash() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.24);
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);

    // Filtered noise droplet splash burst
    const len = Math.floor(this.ctx.sampleRate * 0.22);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.masterGain);
    noise.start(now);
  }

  public playChime() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      g.gain.setValueAtTime(0.001, now + idx * 0.06);
      g.gain.linearRampToValueAtTime(0.09, now + idx * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.36);
    });
  }

  public playShutter() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(950, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.07);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public dispose() {
    this.stopRadio();
    if (this.birdTimer !== null) {
      clearInterval(this.birdTimer);
      this.birdTimer = null;
    }
    try {
      this.engineOsc?.stop();
      this.tvOsc?.stop();
    } catch {
      // Already stopped
    }
    this.engineOsc = null;
    this.engineGain = null;
    this.tvOsc = null;
    this.tvGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const audioEngine = new KeralaAudioEngine();
