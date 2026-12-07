// Suara game, disintesis langsung lewat Web Audio (tanpa file audio).
// Semua method aman dipanggil kapan saja: kalau audio belum aktif atau
// sedang dimatikan, method-nya diam saja.

type Wave = OscillatorType;

// Progresi musik: Am - F - C - G, 8 langkah per akor.
const BASS_ROOT = [55, 43.65, 65.41, 49];
const CHORDS = [
  [220, 261.63, 329.63],
  [174.61, 220, 261.63],
  [261.63, 329.63, 392],
  [196, 246.94, 293.66],
];

export class Sfx {
  muted: boolean;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastAt: Record<string, number> = {};
  private musicOn = false;
  private musicTimer: number | null = null;
  private nextNote = 0;
  private step = 0;
  private bpm = 104;

  constructor(muted: boolean) {
    this.muted = muted;
  }

  // Harus dipanggil dari aksi pengguna (klik / tekan tombol) supaya browser
  // mengizinkan audio. Aman dipanggil berulang.
  unlock(): void {
    if (!this.ctx) {
      try {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        const ctx = new Ctor();
        const master = ctx.createGain();
        master.gain.value = 0.7;
        master.connect(ctx.destination);

        const len = Math.floor(ctx.sampleRate * 0.8);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

        this.ctx = ctx;
        this.master = master;
        this.noiseBuf = buf;
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
  }

  // ---------- Bahan dasar ----------
  private toneAt(
    t0: number,
    freq: number,
    dur: number,
    type: Wave,
    vol: number,
    slideTo?: number,
  ): void {
    const c = this.ctx;
    const m = this.master;
    if (!c || !m) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) {
      o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(m);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  private tone(
    freq: number,
    dur: number,
    type: Wave,
    vol: number,
    slideTo?: number,
    delay = 0,
  ): void {
    const c = this.ctx;
    if (!c || this.muted) return;
    this.toneAt(c.currentTime + delay, freq, dur, type, vol, slideTo);
  }

  private noise(dur: number, vol: number, fromHz: number, toHz: number, delay = 0): void {
    const c = this.ctx;
    const m = this.master;
    if (!c || !m || !this.noiseBuf || this.muted) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(fromHz, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(m);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  // Batasi frekuensi suara yang sering berulang supaya tidak berisik.
  private gate(key: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.lastAt[key] ?? 0) < ms) return false;
    this.lastAt[key] = now;
    return true;
  }

  // ---------- Efek ----------
  shoot(level: number, kind = "bubble"): void {
    if (!this.gate("shoot", 70)) return;
    if (kind === "needle") this.tone(1500 - level * 40, 0.04, "square", 0.012, 900);
    else if (kind === "plasma") this.tone(200, 0.14, "sawtooth", 0.025, 90);
    else if (kind === "missile") this.tone(420, 0.12, "triangle", 0.03, 760);
    else if (kind === "bolt") this.tone(1100, 0.06, "sawtooth", 0.014, 300);
    else this.tone(900 - level * 50, 0.07, "square", 0.016, 320);
  }

  hit(): void {
    if (!this.gate("hit", 50)) return;
    this.tone(240, 0.05, "square", 0.028, 120);
  }

  explode(big: boolean): void {
    this.noise(big ? 0.55 : 0.25, big ? 0.14 : 0.08, 2600, 180);
    this.tone(big ? 95 : 150, big ? 0.35 : 0.2, "sawtooth", big ? 0.06 : 0.04, 40);
  }

  pickup(): void {
    this.tone(660, 0.08, "triangle", 0.07);
    this.tone(990, 0.12, "triangle", 0.07, undefined, 0.07);
  }

  levelUp(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.12, "triangle", 0.07, undefined, i * 0.07);
    });
  }

  hurt(): void {
    this.noise(0.35, 0.16, 1400, 100);
    this.tone(200, 0.4, "sawtooth", 0.08, 50);
  }

  enemyShot(): void {
    if (!this.gate("enemyShot", 80)) return;
    this.tone(520, 0.12, "sawtooth", 0.028, 180);
  }

  bossShot(): void {
    if (!this.gate("bossShot", 120)) return;
    this.tone(170, 0.2, "sawtooth", 0.05, 70);
  }

  warning(): void {
    for (let i = 0; i < 3; i++) this.tone(440, 0.4, "sawtooth", 0.06, 700, i * 0.55);
  }

  bossDie(): void {
    this.noise(1.1, 0.22, 3200, 80);
    this.tone(120, 0.9, "sawtooth", 0.1, 30);
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone(f, 0.18, "triangle", 0.07, undefined, 0.7 + i * 0.09);
    });
  }

  start(): void {
    [392, 523.25, 659.25].forEach((f, i) => {
      this.tone(f, 0.12, "triangle", 0.07, undefined, i * 0.08);
    });
  }

  over(): void {
    [392, 329.63, 261.63, 196].forEach((f, i) => {
      this.tone(f, 0.22, "triangle", 0.07, undefined, i * 0.14);
    });
  }

  pause(): void {
    this.tone(330, 0.09, "sine", 0.06);
  }

  resume(): void {
    this.tone(494, 0.09, "sine", 0.06);
  }

  // ---------- Musik latar ----------
  setIntense(on: boolean): void {
    this.bpm = on ? 132 : 104;
  }

  startMusic(): void {
    if (this.musicOn || !this.ctx) return;
    this.musicOn = true;
    this.nextNote = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.musicTimer = window.setInterval(() => this.schedule(), 90);
  }

  stopMusic(): void {
    this.musicOn = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private schedule(): void {
    const c = this.ctx;
    if (!c || !this.musicOn) return;
    const dur = 60 / this.bpm / 2;
    while (this.nextNote < c.currentTime + 0.3) {
      if (!this.muted) this.playStep(this.step, this.nextNote, dur);
      this.nextNote += dur;
      this.step = (this.step + 1) % 32;
    }
  }

  private playStep(step: number, t: number, dur: number): void {
    const bar = Math.floor(step / 8);
    const inBar = step % 8;
    const root = BASS_ROOT[bar] ?? 55;
    const chord = CHORDS[bar] ?? CHORDS[0] ?? [220, 261.63, 329.63];
    if (inBar === 0 || inBar === 4) this.toneAt(t, root, dur * 1.8, "triangle", 0.04);
    if (inBar === 3 || inBar === 6) this.toneAt(t, root * 1.5, dur * 1.2, "triangle", 0.03);
    const note = chord[(inBar * 2) % chord.length] ?? 220;
    this.toneAt(t, note * (inBar % 2 === 0 ? 1 : 2), dur * 0.9, "sine", 0.013);
  }
}
