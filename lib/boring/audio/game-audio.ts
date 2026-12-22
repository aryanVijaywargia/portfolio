import type { SimEvent, VehicleKind } from "lib/boring/sim/types";

const ENGINES: Record<VehicleKind, { base: number; span: number; wave: OscillatorType } | null> = {
  hatchback: { base: 46, span: 70, wave: "sawtooth" },
  auto: { base: 62, span: 85, wave: "square" },
  scooter: { base: 78, span: 110, wave: "sawtooth" },
  bus: { base: 32, span: 40, wave: "sawtooth" },
  bicycle: null,
};

const CHIMES = {
  namaste: [392, 523],
  ready: [523, 659, 784],
  goodwill: [659, 880],
  recovered: [440, 330],
  phone: [988, 784, 988, 784],
  checkpoint: [587, 880],
  done: [392, 494, 587, 784],
  fact: [784, 1175],
};

/**
 * Every sound is synthesised here, so there are no audio files to license. Nothing exists until
 * `setMuted(false)` is called from a click or key press, as browsers require.
 */
export class GameAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private engine: { tone: OscillatorNode; gain: GainNode } | null = null;
  private muted = true;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (!muted && !this.context) this.start();
    if (this.context && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.context.currentTime, 0.05);
      void (muted ? this.context.suspend() : this.context.resume());
    }
  }

  /** Every cue here has a caption or a visible change to go with it. */
  onEvent(event: SimEvent) {
    if (event.type === "namaste") this.chime(CHIMES.namaste);
    if (event.type === "ride" && event.phase === "ready") this.chime(CHIMES.ready);
    if (event.type === "goodwill") this.chime(CHIMES.goodwill);
    if (event.type === "recovered") this.chime(CHIMES.recovered);
    if (event.type === "mission") {
      const { phase } = event;
      this.chime(CHIMES[phase === "started" ? "phone" : phase]);
    }
    if (event.type === "fact") this.chime(CHIMES.fact);
    if (event.type === "bump") this.thud(event.strength);
  }

  /** Follows the vehicle being driven; null when on foot or paused. */
  drive(kind: VehicleKind | null, speed: number) {
    if (!this.context || !this.engine || this.muted) return;
    const voice = kind && ENGINES[kind];
    const now = this.context.currentTime;
    this.engine.gain.gain.setTargetAtTime(voice ? 0.05 : 0, now, 0.12);
    if (!voice) return;
    this.engine.tone.type = voice.wave;
    const pitch = voice.base + voice.span * Math.min(1, Math.abs(speed) / 22);
    this.engine.tone.frequency.setTargetAtTime(pitch, now, 0.08);
  }

  dispose() {
    void this.context?.close();
    this.context = null;
    this.master = null;
    this.engine = null;
  }

  private start() {
    const context = new AudioContext();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);

    const tone = context.createOscillator();
    const muffle = context.createBiquadFilter();
    muffle.type = "lowpass";
    muffle.frequency.value = 340;
    const gain = context.createGain();
    gain.gain.value = 0;
    tone.connect(muffle).connect(gain).connect(master);
    tone.start();

    // Soft city air: looped noise with everything bright filtered out.
    const noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    const air = context.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    const hush = context.createBiquadFilter();
    hush.type = "lowpass";
    hush.frequency.value = 260;
    const airGain = context.createGain();
    airGain.gain.value = 0.06;
    air.connect(hush).connect(airGain).connect(master);
    air.start();

    this.context = context;
    this.master = master;
    this.engine = { tone, gain };
  }

  private chime(notes: number[]) {
    notes.forEach((frequency, index) => this.note(frequency, index * 0.11, 0.5, "sine", 0.16));
  }

  private thud(strength: number) {
    this.note(70, 0, 0.16, "triangle", 0.12 + 0.2 * Math.min(1, strength));
  }

  private note(
    frequency: number,
    delay: number,
    length: number,
    type: OscillatorType,
    peak: number
  ) {
    if (!this.context || !this.master || this.muted) return;
    const at = this.context.currentTime + delay;
    const tone = this.context.createOscillator();
    const gain = this.context.createGain();
    tone.type = type;
    tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    tone.connect(gain).connect(this.master);
    tone.start(at);
    tone.stop(at + length);
  }
}
