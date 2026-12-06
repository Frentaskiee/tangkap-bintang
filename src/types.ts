export type ItemKind = "star" | "gold" | "bomb";

export interface Item {
  kind: ItemKind;
  x: number;
  y: number;
  r: number;
  vy: number;
  spin: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface ScoreRow {
  name: string;
  score: number;
}

export interface WasmApi {
  default: () => Promise<unknown>;
  collide: (
    itemX: number,
    itemY: number,
    itemR: number,
    basketX: number,
    basketY: number,
    basketW: number,
    basketH: number,
  ) => boolean;
  next_speed: (score: number) => number;
  bomb_chance: (score: number) => number;
  Rng: new (seed: number) => { next_f32(): number };
}