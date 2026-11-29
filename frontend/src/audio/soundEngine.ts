// A local, original procedural score. No recordings, downloads or external requests.
export type MusicStyle = "ambient" | "cinematic" | "focus";
const SCORES = {
  ambient: { bpm: 72, notes: [0, 7, 12, 14, 7, 3, 10, 7], gain: 0.12, duration: 1.8 },
  cinematic: { bpm: 100, notes: [0, 7, 12, 3, 10, 7, 14, 12], gain: 0.16, duration: 0.9 },
  focus: { bpm: 84, notes: [0, 3, 7, 10, 12, 7, 3, 7], gain: 0.10, duration: 1.1 },
};
class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private effects: GainNode | null = null;
  private pad: GainNode | null = null;
  private tension: GainNode | null = null;
  private voices: OscillatorNode[] = [];
  private sequence: ReturnType<typeof setInterval> | null = null;
  private pulse = false;
  private crisis = false;
  private step = 0;
  private nextNote = 0;
  private muted = true;
  private level = 0.35;
  private effectsEnabled = true;
  private style: MusicStyle = "ambient";

  async unlock() {
    if (!this.context || this.context.state === "closed") {
      this.context = new AudioContext();
      const c = this.context;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -16;
      limiter.ratio.value = 8;
      this.master.connect(limiter);
      limiter.connect(c.destination);
      this.music = c.createGain();
      this.music.gain.value = this.level;
      this.music.connect(this.master);
      this.effects = c.createGain();
      this.effects.gain.value = this.effectsEnabled ? 0.5 : 0;
      this.effects.connect(this.master);
      this.buildScore();
    }
    if (this.context.state === "suspended") await this.context.resume();
    if (this.context.state !== "running") throw new Error("Your browser paused audio. Press Enable music to try again.");
  }
  private buildScore() {
    const c = this.context!;
    this.pad = c.createGain();
    this.pad.gain.value = 0.13;
    this.pad.connect(this.music!);
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 650;
    filter.Q.value = 0.35;
    filter.connect(this.pad);
    this.voices = [73.416, 110, 146.832].map(frequency => {
      const osc = c.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = frequency;
      osc.connect(filter);
      osc.start();
      return osc;
    });
    const lfo = c.createOscillator(), amount = c.createGain();
    lfo.frequency.value = 0.045;
    amount.gain.value = 180;
    lfo.connect(amount); amount.connect(filter.frequency); lfo.start();
    this.tension = c.createGain();
    this.tension.gain.value = this.crisis ? 0.035 : 0;
    this.tension.connect(this.music!);
    const swell = c.createOscillator();
    swell.type = "sine"; swell.frequency.value = 55;
    swell.connect(this.tension); swell.start();
    this.nextNote = c.currentTime;
    this.sequence = setInterval(() => this.schedule(), 100);
  }
  private schedule() {
    const c = this.context;
    if (!c || c.state !== "running" || this.muted) return;
    if (this.nextNote < c.currentTime) this.nextNote = c.currentTime + 0.04;
    const score = SCORES[this.style];
    while (this.nextNote < c.currentTime + 0.2) {
      const chord = [0, -2, 3, -5][Math.floor(this.step / 16) % 4];
      const root = 146.832 * 2 ** (chord / 12);
      const note = root * 2 ** (score.notes[this.step % score.notes.length] / 12);
      const delay = this.nextNote - c.currentTime;
      this.tone(note, score.duration, score.gain, "sine", delay, true);
      // Chords and a slow bass create a complete score even while the map is paused.
      if (this.step % 16 === 0) {
        this.voices.forEach((osc, i) => osc.frequency.setTargetAtTime(root / 2 * [1, 1.5, 2][i], this.nextNote, 1.3));
      }
      if (this.step % 4 === 0) this.tone(root / 2, 1.6, 0.14, "sine", delay, true);
      if (this.pulse && this.style === "cinematic" && this.step % 2 === 0)
        this.tone(55, 0.16, 0.16, "triangle", delay, true);
      this.step++;
      this.nextNote += 60 / score.bpm / 2;
    }
  }
  private tone(hz: number, duration: number, gain: number, type: OscillatorType = "sine", delay = 0, musical = false) {
    const c = this.context, bus = musical ? this.music : this.effects;
    if (!c || !bus || (!musical && !this.effectsEnabled)) return;
    const start = c.currentTime + Math.max(0, delay);
    const osc = c.createOscillator(), envelope = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(hz, start);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + (musical ? 0.08 : 0.015));
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(envelope); envelope.connect(bus);
    osc.onended = () => { osc.disconnect(); envelope.disconnect(); };
    osc.start(start); osc.stop(start + duration + 0.03);
  }
  setMuted(value: boolean) {
    this.muted = value;
    if (this.context && this.master) this.master.gain.setTargetAtTime(value ? 0 : 0.7, this.context.currentTime, 0.15);
  }
  setVolume(value: number) {
    this.level = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.35;
    if (this.context && this.music) this.music.gain.setTargetAtTime(this.level, this.context.currentTime, 0.15);
  }
  setStyle(style: MusicStyle) { this.style = style; }
  setEffects(enabled: boolean) {
    this.effectsEnabled = enabled;
    if (this.context && this.effects) this.effects.gain.setTargetAtTime(enabled ? 0.5 : 0, this.context.currentTime, 0.1);
  }
  adapt(day: number, trap: boolean, moving: boolean) {
    this.pulse = moving;
    this.crisis = trap || [2, 4, 6, 7].includes(day);
    if (this.context && this.tension) this.tension.gain.setTargetAtTime(this.crisis ? 0.035 : 0, this.context.currentTime, 1.4);
  }
  playClick() { this.tone(880, 0.045, 0.07); }
  playCrateLoad() { this.tone(64, 0.2, 0.14, "triangle"); this.tone(587.33, 0.2, 0.06, "sine", 0.08); }
  playDispatchHorn() { this.tone(146.83, 0.7, 0.08, "triangle"); this.tone(220, 0.65, 0.06, "triangle", 0.08); }
  playRadioBeep() { this.tone(1200, 0.075, 0.06); this.tone(1800, 0.075, 0.05, "sine", 0.085); }
  playCriticalAlarm() { for (let i = 0; i < 3; i++) { this.tone(440, 0.16, 0.055, "triangle", i * 0.3); this.tone(554.37, 0.15, 0.045, "sine", i * 0.3 + 0.13); } }
  playVerifiedChime() { [293.66, 369.99, 440].forEach((f, i) => this.tone(f, 0.6, 0.06, "sine", i * 0.08)); }
  dispose() {
    if (this.sequence) clearInterval(this.sequence);
    this.sequence = null;
    void this.context?.close();
    this.context = null; this.master = null; this.music = null; this.effects = null;
    this.pad = null; this.tension = null; this.voices = []; this.step = 0;
  }
}
export const soundEngine = new SoundEngine();
