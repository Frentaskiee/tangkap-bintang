// Data musuh dan level. Semua angka keseimbangan game ada di sini.

export interface EnemyDef {
  name: string;
  r: number;
  hp: number;
  points: number;
  speed: number; // pengali kecepatan turun
  color: string;
  drop: number; // peluang menjatuhkan power-up
}

// 0 serpihan, 1 ubur-ubur, 2 nautilus (tank), 3 pemancing (penembak),
// 4 barakuda (menyerang lurus), 5 cumi (tembakan tiga arah), 6 ranjau (meledak)
export const ENEMIES: Record<number, EnemyDef> = {
  0: { name: "Serpihan", r: 13, hp: 1, points: 10, speed: 1, color: "#a78bfa", drop: 0.1 },
  1: { name: "Ubur", r: 16, hp: 2, points: 20, speed: 0.8, color: "#f472b6", drop: 0.12 },
  2: { name: "Nautilus", r: 24, hp: 4, points: 40, speed: 0.5, color: "#fbbf24", drop: 1 },
  3: { name: "Pemancing", r: 15, hp: 3, points: 35, speed: 0.7, color: "#f87171", drop: 0.25 },
  4: { name: "Barakuda", r: 13, hp: 1, points: 15, speed: 0.9, color: "#60a5fa", drop: 0.1 },
  5: { name: "Cumi", r: 16, hp: 3, points: 40, speed: 0.6, color: "#818cf8", drop: 0.25 },
  6: { name: "Ranjau", r: 17, hp: 3, points: 30, speed: 0.55, color: "#94a3b8", drop: 0.2 },
};

export const SHOOTER_KINDS = [3, 5];

export interface LevelCfg {
  name: string;
  goal: number; // poin yang dikumpulkan untuk menamatkan level
  weights: [kind: number, weight: number][];
  speed: number; // pengali kecepatan musuh
  interval: number; // jeda antar kemunculan (detik)
  formation: number; // peluang formasi scout (0..1)
  shooters: number; // batas penembak di layar
  boss: boolean;
}

export const LEVELS: LevelCfg[] = [
  {
    name: "Perairan Dangkal",
    goal: 100,
    weights: [[0, 1]],
    speed: 0.85,
    interval: 1.2,
    formation: 0,
    shooters: 0,
    boss: false,
  },
  {
    name: "Terumbu Karang",
    goal: 200,
    weights: [[0, 3], [1, 2]],
    speed: 0.9,
    interval: 1.1,
    formation: 0.1,
    shooters: 0,
    boss: false,
  },
  {
    name: "Arus Deras",
    goal: 300,
    weights: [[0, 3], [1, 2], [4, 3]],
    speed: 1,
    interval: 1,
    formation: 0.2,
    shooters: 0,
    boss: false,
  },
  {
    name: "Palung Gelap",
    goal: 400,
    weights: [[0, 2], [1, 2], [4, 2], [3, 2]],
    speed: 1,
    interval: 0.95,
    formation: 0.2,
    shooters: 1,
    boss: true,
  },
  {
    name: "Ladang Ranjau",
    goal: 450,
    weights: [[0, 2], [1, 1], [4, 2], [6, 3]],
    speed: 1.05,
    interval: 0.95,
    formation: 0.25,
    shooters: 1,
    boss: false,
  },
  {
    name: "Gua Cangkang",
    goal: 520,
    weights: [[0, 1], [1, 2], [2, 3], [3, 1], [5, 2]],
    speed: 1.1,
    interval: 0.95,
    formation: 0.25,
    shooters: 2,
    boss: false,
  },
  {
    name: "Badai Kosmik",
    goal: 600,
    weights: [[0, 2], [1, 2], [2, 1], [4, 3], [5, 2], [6, 2]],
    speed: 1.15,
    interval: 0.9,
    formation: 0.35,
    shooters: 2,
    boss: false,
  },
  {
    name: "Sarang Kraken",
    goal: 700,
    weights: [[0, 2], [1, 2], [2, 1], [3, 1], [4, 2], [5, 2], [6, 2]],
    speed: 1.2,
    interval: 0.85,
    formation: 0.35,
    shooters: 2,
    boss: true,
  },
];

export const LEVEL_COUNT = LEVELS.length;

// Level di atas daftar: pakai level terakhir yang makin berat, bos tiap 4 level.
export function levelCfg(n: number): LevelCfg {
  const fixed = LEVELS[n - 1];
  if (fixed) return fixed;
  const extra = n - LEVEL_COUNT;
  const base = LEVELS[LEVEL_COUNT - 2];
  return {
    name: `Zona ${n}`,
    goal: 700 + extra * 80,
    weights: base.weights,
    speed: Math.min(1.2 + extra * 0.05, 1.6),
    interval: Math.max(0.85 - extra * 0.03, 0.55),
    formation: 0.4,
    shooters: 3,
    boss: n % 4 === 0,
  };
}

// Jumlah bos yang sudah dilewati sebelum level n (menentukan HP bos berikutnya).
export function bossesBefore(n: number): number {
  let c = 0;
  for (let i = 1; i < n; i++) if (levelCfg(i).boss) c++;
  return c;
}

// Pilih jenis musuh menurut bobot level. roll 0..1.
export function pickKind(cfg: LevelCfg, roll: number): number {
  const total = cfg.weights.reduce((a, [, w]) => a + w, 0);
  let t = roll * total;
  for (const [kind, w] of cfg.weights) {
    t -= w;
    if (t < 0) return kind;
  }
  return cfg.weights[0][0];
}
