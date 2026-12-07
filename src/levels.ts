// Data musuh, bos, dan level. Semua angka keseimbangan game ada di sini.

export interface EnemyDef {
  name: string;
  r: number;
  hp: number;
  points: number;
  speed: number; // pengali kecepatan turun
  color: string;
  drop: number; // peluang menjatuhkan power-up
}

// 0 teri, 1 ubur, 2 nautilus (tank), 3 pemancing (penembak),
// 4 barakuda (menyerang lurus), 5 cumi (tembakan tiga arah), 6 ranjau (meledak)
export const ENEMIES: Record<number, EnemyDef> = {
  0: { name: "Teri", r: 13, hp: 1, points: 10, speed: 1, color: "#a78bfa", drop: 0.1 },
  1: { name: "Ubur", r: 16, hp: 2, points: 20, speed: 0.8, color: "#f472b6", drop: 0.12 },
  2: { name: "Nautilus", r: 24, hp: 4, points: 40, speed: 0.5, color: "#fbbf24", drop: 1 },
  3: { name: "Pemancing", r: 15, hp: 3, points: 35, speed: 0.7, color: "#f87171", drop: 0.25 },
  4: { name: "Barakuda", r: 13, hp: 1, points: 15, speed: 0.9, color: "#60a5fa", drop: 0.1 },
  5: { name: "Cumi", r: 16, hp: 3, points: 40, speed: 0.6, color: "#818cf8", drop: 0.25 },
  6: { name: "Ranjau", r: 17, hp: 3, points: 30, speed: 0.55, color: "#94a3b8", drop: 0.2 },
};

export const SHOOTER_KINDS = [3, 5];

// Bos: muncul di akhir level 5, 10, 15, lalu berulang tiap 5 level.
export interface BossDef {
  name: string;
  hp: number;
}

export const BOSSES: BossDef[] = [
  { name: "Anomali Ikan", hp: 150 },
  { name: "Anomali Marlin", hp: 240 },
  { name: "Anomali Kraken", hp: 360 },
];

export function bossKind(n: number): number {
  return (Math.floor(n / 5) - 1) % BOSSES.length;
}

// HP bos naik 35% tiap putaran 15 level.
export function bossHp(n: number): number {
  const loop = Math.floor((n - 1) / 15);
  return Math.round(BOSSES[bossKind(n)].hp * (1 + loop * 0.35));
}

export interface LevelCfg {
  name: string;
  goal: number; // poin yang dikumpulkan untuk menamatkan level
  weights: [kind: number, weight: number][];
  speed: number; // pengali kecepatan musuh
  interval: number; // jeda antar kemunculan (detik)
  formation: number; // peluang formasi teri (0..1)
  shooters: number; // batas penembak di layar
  boss: boolean;
}

const lv = (
  name: string,
  goal: number,
  weights: [number, number][],
  speed: number,
  interval: number,
  formation: number,
  shooters: number,
  boss = false,
): LevelCfg => ({ name, goal, weights, speed, interval, formation, shooters, boss });

export const LEVELS: LevelCfg[] = [
  lv("Perairan Dangkal", 100, [[0, 1]], 0.9, 1.2, 0, 0),
  lv("Terumbu Karang", 180, [[0, 3], [1, 2]], 0.95, 1.1, 0.1, 0),
  lv("Hutan Rumput Laut", 260, [[0, 3], [1, 2], [4, 2]], 1, 1, 0.2, 0),
  lv("Arus Deras", 340, [[0, 2], [1, 2], [4, 3], [3, 1]], 1.05, 0.95, 0.2, 1),
  lv("Perairan Anomali", 420, [[0, 2], [1, 2], [4, 2], [3, 2]], 1.1, 0.9, 0.25, 1, true),
  lv("Ladang Ranjau", 480, [[0, 2], [4, 2], [6, 3], [1, 1]], 1.15, 0.9, 0.3, 1),
  lv("Bangkai Kapal", 540, [[1, 2], [2, 3], [5, 2], [3, 1], [0, 1]], 1.2, 0.88, 0.3, 2),
  lv("Palung Gelap", 600, [[0, 2], [1, 2], [4, 3], [5, 2], [6, 2]], 1.25, 0.85, 0.35, 2),
  lv("Gua Cangkang", 660, [[2, 2], [3, 2], [5, 3], [6, 2], [4, 2]], 1.3, 0.82, 0.35, 2),
  lv("Selat Marlin", 720, [[0, 1], [1, 1], [2, 1], [3, 1], [4, 2], [5, 2], [6, 2]], 1.35, 0.8, 0.4, 3, true),
  lv("Badai Laut", 780, [[0, 1], [4, 3], [5, 2], [6, 3], [3, 2], [2, 1]], 1.4, 0.78, 0.4, 3),
  lv("Jurang Maut", 840, [[1, 2], [2, 2], [4, 3], [5, 3], [6, 3], [3, 2]], 1.45, 0.75, 0.45, 3),
  lv("Lautan Merah", 900, [[0, 1], [4, 4], [5, 3], [6, 3], [3, 3], [2, 2]], 1.5, 0.72, 0.45, 3),
  lv("Dasar Samudra", 960, [[1, 2], [2, 2], [4, 4], [5, 3], [6, 4], [3, 3]], 1.55, 0.7, 0.5, 4),
  lv("Sarang Kraken", 1020, [[0, 1], [1, 2], [2, 2], [3, 3], [4, 4], [5, 3], [6, 4]], 1.6, 0.68, 0.5, 4, true),
];

export const LEVEL_COUNT = LEVELS.length;

// Level di atas daftar: pakai level 14 yang makin berat, bos tiap 5 level.
export function levelCfg(n: number): LevelCfg {
  const fixed = LEVELS[n - 1];
  if (fixed) return fixed;
  const extra = n - LEVEL_COUNT;
  const base = LEVELS[LEVEL_COUNT - 2];
  return {
    name: `Zona ${n}`,
    goal: 1020 + extra * 60,
    weights: base.weights,
    speed: Math.min(1.6 + extra * 0.03, 1.9),
    interval: Math.max(0.68 - extra * 0.015, 0.5),
    formation: 0.5,
    shooters: 4,
    boss: n % 5 === 0,
  };
}

// Jumlah bos yang sudah dilewati sebelum level n.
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
