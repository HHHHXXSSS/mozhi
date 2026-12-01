/** Tiny Web Audio palette: everything is synthesised, no audio files. */
export class Synth {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  enabled = true;

  unlock() {
    if (this.ac) {
      if (this.ac.state === "suspended") void this.ac.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ac = new Ctor();
    this.master = this.ac.createGain();
    this.master.gain.value = 0.42;
    this.master.connect(this.ac.destination);
    const len = Math.floor(this.ac.sampleRate * 0.4);
    const buf = this.ac.createBuffer(1, len, this.ac.sampleRate);
    const chan = buf.getChannelData(0);
    for (let i = 0; i < len; i++) chan[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }

  private ready(): boolean {
    return this.enabled && !!this.ac && !!this.master;
  }

  private burst(gain: number, freq: number, q: number, dur: number) {
    if (!this.ready() || !this.noise) return;
    const ac = this.ac!;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    const bp = ac.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ac.createGain();
    const t = ac.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.master!);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private tone(freq: number, gain: number, dur: number, type: OscillatorType = "sine", detune = 0, delay = 0) {
    if (!this.ready()) return;
    const ac = this.ac!;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.detune.value = detune;
    const g = ac.createGain();
    const t = ac.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  ink() {
    this.burst(0.16, 1100, 0.9, 0.09);
    this.tone(168, 0.1, 0.12, "sine");
    this.tone(84, 0.06, 0.16, "sine");
  }

  sand() {
    this.burst(0.05, 3400, 2.2, 0.03);
    this.tone(520, 0.02, 0.05, "triangle");
  }

  erase() {
    this.burst(0.05, 1600, 1.4, 0.05);
  }

  wrong() {
    this.tone(196, 0.05, 0.16, "triangle");
    this.tone(147, 0.04, 0.2, "sine", 0, 0.03);
  }

  lineDone() {
    // guqin-ish pluck
    const base = 392;
    this.tone(base, 0.09, 0.7, "triangle");
    this.tone(base * 2, 0.05, 0.45, "sine");
    this.tone(base * 3.01, 0.025, 0.3, "sine");
    this.burst(0.02, 2600, 1.2, 0.05);
  }

  hint() {
    this.tone(523.25, 0.06, 0.6, "triangle");
    this.tone(784, 0.03, 0.5, "sine", 0, 0.05);
  }

  win() {
    const notes = [293.66, 349.23, 440, 523.25, 587.33, 698.46];
    notes.forEach((f, i) => {
      this.tone(f, 0.075, 1.5 - i * 0.12, "triangle", 0, i * 0.13);
      this.tone(f * 2, 0.028, 1.1 - i * 0.1, "sine", 4, i * 0.13);
    });
    this.tone(146.83, 0.05, 2.2, "sine");
  }

  ui() {
    this.burst(0.09, 900, 1.6, 0.05);
    this.tone(330, 0.045, 0.09, "triangle");
  }
}
