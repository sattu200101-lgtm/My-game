export type MusicMood = 'EXPLORATION' | 'MYSTERY' | 'HORROR' | 'BOSS' | 'ESCAPE' | 'SILENT';

class JungleAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;

  private masterVol = 0.8;
  private musicVol = 0.65;
  private sfxVol = 0.85;
  private muted = false;
  private initialized = false;
  private currentMood: MusicMood = 'EXPLORATION';

  private musicTimer: number | null = null;
  private stepIdx = 0;
  private rainGain: GainNode | null = null;

  public init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.ambientGain.connect(this.sfxGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumes();
      this.startAmbientLoop();
      this.startMusicSequencer();
      this.initialized = true;
    } catch {
      // Ignore if AudioContext blocked
    }
  }

  public setVolumes(master: number, music: number, sfx: number, muted: boolean) {
    this.masterVol = master;
    this.musicVol = music;
    this.sfxVol = sfx;
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes() {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.05);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.45, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.05);
  }

  public setMood(mood: MusicMood) {
    this.currentMood = mood;
  }

  public setRainIntensity(intensity: number) {
    if (!this.ctx || !this.rainGain) return;
    this.rainGain.gain.setTargetAtTime(Math.max(0, Math.min(0.28, intensity * 0.25)), this.ctx.currentTime, 0.5);
  }

  private startAmbientLoop() {
    if (!this.ctx || !this.ambientGain) return;
    // Continuous filtered pink-ish noise for wind/rain/jungle rustle
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.03) * 0.35;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.7;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.06;

    noise.connect(filter);
    filter.connect(this.rainGain);
    this.rainGain.connect(this.ambientGain);
    noise.start();
  }

  private startMusicSequencer() {
    if (this.musicTimer !== null) return;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.ctx.state !== 'running' || this.muted) return;
      this.playMusicBeat();
    }, 520);
  }

  private playMusicBeat() {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const step = this.stepIdx++;

    if (this.currentMood === 'SILENT') return;

    if (this.currentMood === 'EXPLORATION') {
      const scale = [146.83, 174.61, 196.0, 220.0, 261.63, 293.66]; // D minor pentatonic
      if (step % 4 === 0) {
        this.synthPad(scale[0] * 0.5, 2.2, 0.14, 'triangle');
      }
      if (step % 3 === 0) {
        const note = scale[(step * 3) % scale.length];
        this.synthPluck(note, 0.9, 0.08);
      }
    } else if (this.currentMood === 'MYSTERY') {
      const notes = [110.0, 116.54, 146.83, 164.81, 207.65];
      if (step % 4 === 0) {
        this.synthPad(73.42, 2.4, 0.18, 'sine');
      }
      if (step % 2 === 0 && Math.random() > 0.35) {
        this.synthPluck(notes[step % notes.length] * 2, 1.4, 0.07);
      }
    } else if (this.currentMood === 'HORROR') {
      // Heartbeat + dissonant stinger
      if (step % 2 === 0) {
        this.synthDrum(52, 0.24, 0.28);
        setTimeout(() => this.synthDrum(46, 0.2, 0.2), 160);
      }
      if (step % 4 === 1) {
        this.synthPad(155.56, 1.5, 0.14, 'sawtooth', 500);
      }
    } else if (this.currentMood === 'BOSS') {
      // Heavy tribal war drums & brassy synth
      this.synthDrum(step % 2 === 0 ? 64 : 88, 0.25, 0.32);
      if (step % 4 === 0) {
        this.synthPad(73.42, 1.6, 0.24, 'sawtooth', 720);
        this.synthPad(110.0, 1.6, 0.16, 'sawtooth', 900);
      }
      if (step % 2 === 1) {
        const bossNotes = [146.83, 155.56, 174.61, 220.0];
        this.synthPluck(bossNotes[step % bossNotes.length], 0.45, 0.16);
      }
    } else if (this.currentMood === 'ESCAPE') {
      // Emotional hopeful chords (D major / A / G)
      const chords = [146.83, 220.0, 293.66, 369.99, 196.0, 246.94];
      if (step % 4 === 0) {
        this.synthPad(146.83, 2.2, 0.22, 'triangle');
        this.synthPad(220.0, 2.2, 0.15, 'sine');
      }
      this.synthPluck(chords[step % chords.length], 0.85, 0.12);
    }
  }

  private synthPad(
    freq: number,
    dur: number,
    vol: number,
    type: OscillatorType,
    cutoff = 650,
  ) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + dur * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  private synthPluck(freq: number, dur: number, vol: number) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  private synthDrum(freq: number, dur: number, vol: number) {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.6, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // 3D Positional SFX helper (pan + distance attenuation)
  public playPositional(
    sound:
      | 'footstep'
      | 'melee'
      | 'gunshot'
      | 'shotgun'
      | 'bow'
      | 'hit'
      | 'growl'
      | 'roar'
      | 'spit'
      | 'explosion'
      | 'thunder'
      | 'pickup'
      | 'craft'
      | 'radio'
      | 'puzzle'
      | 'bird'
      | 'ui',
    distance = 0,
    pan = 0,
  ) {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    const distAtten = 1 / (1 + distance * 0.09);
    if (distAtten < 0.04) return;

    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    const gain = this.ctx.createGain();
    gain.gain.value = distAtten;
    panner.connect(gain);
    gain.connect(this.sfxGain);

    switch (sound) {
      case 'footstep': {
        this.noiseBurst(panner, 0.07, 450 + Math.random() * 180, 0.14);
        break;
      }
      case 'melee': {
        this.sweepOsc(panner, 'triangle', 320, 95, 0.16, 0.25);
        this.noiseBurst(panner, 0.11, 1400, 0.18);
        break;
      }
      case 'bow': {
        this.sweepOsc(panner, 'triangle', 480, 180, 0.14, 0.22);
        this.noiseBurst(panner, 0.06, 2200, 0.12);
        break;
      }
      case 'gunshot': {
        this.noiseBurst(panner, 0.2, 1600, 0.55);
        this.sweepOsc(panner, 'sawtooth', 260, 48, 0.18, 0.45);
        break;
      }
      case 'shotgun': {
        this.noiseBurst(panner, 0.32, 1100, 0.72);
        this.sweepOsc(panner, 'sawtooth', 180, 34, 0.26, 0.55);
        break;
      }
      case 'hit': {
        this.sweepOsc(panner, 'sine', 160, 42, 0.14, 0.4);
        this.noiseBurst(panner, 0.08, 800, 0.26);
        break;
      }
      case 'growl': {
        this.sweepOsc(panner, 'sawtooth', 110, 62, 0.55, 0.28, 320);
        break;
      }
      case 'roar': {
        this.sweepOsc(panner, 'sawtooth', 165, 52, 0.95, 0.45, 520);
        this.noiseBurst(panner, 0.7, 420, 0.35);
        break;
      }
      case 'spit': {
        this.sweepOsc(panner, 'sine', 620, 220, 0.18, 0.22);
        this.noiseBurst(panner, 0.12, 2400, 0.15);
        break;
      }
      case 'explosion': {
        this.noiseBurst(panner, 0.9, 260, 0.8);
        this.sweepOsc(panner, 'sine', 120, 24, 0.85, 0.65);
        break;
      }
      case 'thunder': {
        this.noiseBurst(panner, 1.8, 190, 0.45);
        this.sweepOsc(panner, 'triangle', 75, 28, 1.4, 0.35);
        break;
      }
      case 'pickup': {
        this.tone(panner, 'sine', 520, 0.08, 0.18, now);
        this.tone(panner, 'sine', 780, 0.14, 0.18, now + 0.07);
        break;
      }
      case 'craft': {
        this.tone(panner, 'triangle', 360, 0.09, 0.22, now);
        this.tone(panner, 'triangle', 540, 0.15, 0.22, now + 0.08);
        this.tone(panner, 'sine', 720, 0.18, 0.18, now + 0.16);
        break;
      }
      case 'radio': {
        this.noiseBurst(panner, 0.35, 2200, 0.18);
        this.tone(panner, 'square', 1080, 0.12, 0.12, now + 0.06);
        this.tone(panner, 'square', 1080, 0.12, 0.12, now + 0.24);
        break;
      }
      case 'puzzle': {
        this.sweepOsc(panner, 'triangle', 180, 320, 0.4, 0.26);
        this.tone(panner, 'sine', 440, 0.45, 0.2, now + 0.15);
        break;
      }
      case 'bird': {
        this.sweepOsc(panner, 'sine', 1900, 2600, 0.11, 0.08);
        break;
      }
      case 'ui': {
        this.tone(panner, 'sine', 640, 0.06, 0.12, now);
        break;
      }
    }
  }

  private tone(
    dest: AudioNode,
    type: OscillatorType,
    freq: number,
    dur: number,
    vol: number,
    startTime: number,
  ) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private sweepOsc(
    dest: AudioNode,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    dur: number,
    vol: number,
    filterFreq?: number,
  ) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    if (filterFreq) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      osc.connect(filter);
      filter.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noiseBurst(dest: AudioNode, dur: number, freq: number, vol: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(now);
  }
}

export const audioEngine = new JungleAudioEngine();
