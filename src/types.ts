export interface Enemy {
  kind: number;
  x: number;
  y: number;
  baseX: number;
  r: number;
  vy: number;
  vx: number; // geser samping (dipakai formasi arus diagonal)
  hp: number;
  maxHp: number;
  phase: number;
  flash: number;
  // khusus penembak (kind 3 dan 5)
  fireCd: number; // detik sampai tembakan berikutnya
  holdY: number; // ketinggian tempat dia berhenti menembak
  dwell: number; // sisa waktu bertahan sebelum pergi
  // khusus barakuda (kind 4): 0 mendekat, 1 membidik, 2 menyerang
  mode: number;
  timer: number;
}

export interface Boss {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  phase: number; // 1..3, naik saat HP turun
  t: number;
  flash: number;
  entering: boolean;
  fireCd: number;
  ringCd: number;
  minionCd: number;
  ringTurn: number;
  kind: number; // 0 anomali ikan, 1 anomali marlin, 2 anomali kraken
  mode: number; // ikan/marlin: 0 biasa, 1 membidik, 2 menyambar, 3 kembali
  modeT: number;
  tx: number;
  dashCd: number;
}

export interface Banner {
  text: string;
  sub: string;
  life: number;
  total: number;
  color: string;
}

export interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

export type BulletKind = "bubble" | "needle" | "plasma" | "missile" | "bolt";

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  level: number; // level senjata saat ditembakkan
  kind: BulletKind;
  accent: string; // warna utama peluru (ikut pesawat)
  pierce: number; // sisa musuh yang bisa ditembus
  homing: boolean;
  wave: number; // lebar gelombang (peluru petir), 0 = lurus
  phase: number;
  age: number;
  hits: object[]; // musuh yang sudah tertembus, supaya tidak kena dua kali
}

export interface PowerUp {
  x: number;
  y: number;
  r: number;
  vy: number;
  phase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface Star {
  x: number;
  y: number;
  speed: number;
  size: number;
}

export interface ScoreRow {
  name: string;
  score: number;
}

export interface WasmApi {
  default: () => Promise<unknown>;
  circles_hit: (
    ax: number,
    ay: number,
    ar: number,
    bx: number,
    by: number,
    br: number,
  ) => boolean;
  enemy_speed: (score: number) => number;
  spawn_interval: (score: number) => number;
  enemy_kind: (score: number, roll: number) => number;
  enemy_hp: (kind: number) => number;
  enemy_points: (kind: number) => number;
  fire_interval: (level: number) => number;
  bullet_damage: (level: number) => number;
  Rng: new (seed: number) => { next_f32(): number };
}
