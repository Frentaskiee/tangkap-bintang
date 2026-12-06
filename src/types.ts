export interface Enemy {
  kind: number;
  x: number;
  y: number;
  baseX: number;
  r: number;
  vy: number;
  hp: number;
  maxHp: number;
  phase: number;
  flash: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  level: number;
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