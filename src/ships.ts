import type { BulletKind } from "./types.js";
import { drawPlayer, levelColor } from "./draw.js";

type Ctx = CanvasRenderingContext2D;

// Satu tembakan dari pola senjata. dx = jarak dari tengah pesawat.
export interface Shot {
  dx: number;
  vx: number;
  vy: number;
  r: number;
  kind: BulletKind;
  pierce?: number;
  homing?: boolean;
  wave?: number;
  phase?: number;
}

export interface ShipDef {
  id: string;
  name: string;
  role: string;
  bullet: string; // nama peluru
  accent: string;
  lives: number;
  hit: number; // radius hitbox
  rate: number; // pengali jeda tembak (kecil = cepat)
  dmg: number; // pengali damage
  agility: number; // seberapa cepat pesawat menyusul jari/kursor
  power: number; // 1..5, hanya untuk tampilan menu
  agile: number;
  hull: number;
}

export const SHIPS: ShipDef[] = [
  {
    id: "kolibri",
    name: "Kolibri",
    role: "Seimbang",
    bullet: "Panah",
    accent: "#22d3ee",
    lives: 3,
    hit: 11,
    rate: 1,
    dmg: 1,
    agility: 22,
    power: 3,
    agile: 3,
    hull: 3,
  },
  {
    id: "elang",
    name: "Elang",
    role: "Pencegat cepat, badan kecil",
    bullet: "Jarum",
    accent: "#34d399",
    lives: 3,
    hit: 8,
    rate: 0.7,
    dmg: 0.5,
    agility: 32,
    power: 3,
    agile: 5,
    hull: 3,
  },
  {
    id: "badai",
    name: "Badai",
    role: "Kapal berat, pelan",
    bullet: "Plasma tembus",
    accent: "#fb923c",
    lives: 4,
    hit: 14,
    rate: 1.5,
    dmg: 2,
    agility: 14,
    power: 5,
    agile: 1,
    hull: 5,
  },
  {
    id: "siluman",
    name: "Siluman",
    role: "Sayap terbang senyap",
    bullet: "Rudal pelacak",
    accent: "#c084fc",
    lives: 3,
    hit: 10,
    rate: 1.2,
    dmg: 1,
    agility: 22,
    power: 3,
    agile: 3,
    hull: 3,
  },
  {
    id: "petir",
    name: "Petir",
    role: "Sayap maju, tembak zigzag",
    bullet: "Petir gelombang",
    accent: "#facc15",
    lives: 3,
    hit: 10,
    rate: 1.1,
    dmg: 0.5,
    agility: 27,
    power: 4,
    agile: 4,
    hull: 3,
  },
];

export function shipIndex(id: string | null): number {
  const i = SHIPS.findIndex((s) => s.id === id);
  return i < 0 ? 0 : i;
}

// ---------- Pola tembakan tiap pesawat ----------
export function pattern(id: string, lv: number): Shot[] {
  const L = Math.min(Math.max(lv, 1), 4);
  switch (id) {
    case "elang": {
      const mk = (dx: number, vx = 0): Shot => ({ dx, vx, vy: -740, r: 2.2, kind: "needle" });
      if (L === 1) return [mk(0)];
      if (L === 2) return [mk(-5), mk(5)];
      if (L === 3) return [mk(0), mk(-8, -20), mk(8, 20)];
      return [mk(-4), mk(4), mk(-11, -40), mk(11, 40)];
    }
    case "badai": {
      const r = 6 + L * 0.8;
      const pierce = L >= 4 ? 2 : L >= 3 ? 1 : 0;
      const mk = (dx: number, vx = 0): Shot => ({ dx, vx, vy: -390, r, kind: "plasma", pierce });
      if (L === 1) return [mk(0)];
      if (L === 2) return [mk(-10), mk(10)];
      return [mk(0), mk(-14, -45), mk(14, 45)];
    }
    case "siluman": {
      const mk = (dx: number, vx: number): Shot => ({
        dx,
        vx,
        vy: -300,
        r: 4,
        kind: "missile",
        homing: true,
      });
      if (L === 1) return [mk(0, 0)];
      if (L === 2) return [mk(-8, -60), mk(8, 60)];
      if (L === 3) return [mk(0, 0), mk(-10, -110), mk(10, 110)];
      return [mk(-6, -50), mk(6, 50), mk(-14, -150), mk(14, 150)];
    }
    case "petir": {
      const wave = (amp: number, phase: number): Shot => ({
        dx: 0,
        vx: 0,
        vy: -520,
        r: 3.2,
        kind: "bolt",
        wave: amp,
        phase,
      });
      const straight = (dx: number): Shot => ({ dx, vx: 0, vy: -560, r: 3, kind: "bolt", wave: 0 });
      if (L === 1) return [wave(14, 0), wave(14, Math.PI)];
      if (L === 2) return [wave(14, 0), wave(14, Math.PI), straight(0)];
      if (L === 3) return [wave(12, 0), wave(12, Math.PI), wave(24, 0), wave(24, Math.PI)];
      return [wave(12, 0), wave(12, Math.PI), wave(24, 0), wave(24, Math.PI), straight(-6), straight(6)];
    }
    default: {
      const r = L >= 4 ? 5 : 3.5;
      const mk = (dx: number, vx = 0): Shot => ({ dx, vx, vy: -520, r, kind: "arrow" });
      if (L === 1) return [mk(0)];
      if (L === 2) return [mk(-8), mk(8)];
      return [mk(0), mk(-8, -90), mk(8, 90)];
    }
  }
}

// ---------- Gambar pesawat ----------
export function drawShip(
  ctx: Ctx,
  id: string,
  x: number,
  y: number,
  t: number,
  level: number,
  ghost: boolean,
): void {
  const lv = Math.min(Math.max(Math.round(level), 1), 4);
  switch (id) {
    case "elang":
      return drawElang(ctx, x, y, t, lv, ghost);
    case "badai":
      return drawBadai(ctx, x, y, t, lv, ghost);
    case "siluman":
      return drawSiluman(ctx, x, y, t, lv, ghost);
    case "petir":
      return drawPetir(ctx, x, y, t, lv, ghost);
    default:
      return drawPlayer(ctx, x, y, t, lv, ghost);
  }
}

function aura(ctx: Ctx, color: string, r: number): void {
  const g = ctx.createRadialGradient(0, -2, 6, 0, -2, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, -2, r, 0, Math.PI * 2);
  ctx.fill();
}

function flame(ctx: Ctx, x: number, y: number, len: number, w: number, tint = "#fbbf24"): void {
  const g = ctx.createLinearGradient(0, y, 0, y + len);
  g.addColorStop(0, "#fef3c7");
  g.addColorStop(0.4, tint);
  g.addColorStop(1, "rgba(244, 63, 94, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.lineTo(x, y + len);
  ctx.lineTo(x + w, y);
  ctx.closePath();
  ctx.fill();
}

function levelDots(ctx: Ctx, lv: number, y: number, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < lv; i++) {
    ctx.beginPath();
    ctx.arc((i - (lv - 1) / 2) * 5, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Elang: jet delta ramping. Lv2 + sayap canard, Lv3 + pod rudal, Lv4 + dua mesin.
function drawElang(ctx: Ctx, x: number, y: number, t: number, lv: number, ghost: boolean): void {
  const acc = "#34d399";
  ctx.save();
  ctx.translate(x, y);
  if (ghost) ctx.globalAlpha = 0.4;
  if (lv >= 4) aura(ctx, "rgba(52, 211, 153, 0.3)", 38 + Math.sin(t * 5) * 3);

  const fl = 14 + lv * 2 + Math.sin(t * 40) * 4;
  if (lv >= 4) {
    flame(ctx, -3.5, 18, fl, 3);
    flame(ctx, 3.5, 18, fl, 3);
  } else {
    flame(ctx, 0, 18, fl, 3.5);
  }

  const span = 24 + lv * 3;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    // sayap delta
    const wg = ctx.createLinearGradient(3, 0, span, 0);
    wg.addColorStop(0, "#064e3b");
    wg.addColorStop(1, "#10b981");
    ctx.fillStyle = wg;
    ctx.strokeStyle = "#a7f3d0";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(3, -12);
    ctx.lineTo(span, 15);
    ctx.lineTo(span - 7, 20);
    ctx.lineTo(4, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // sirip ekor
    ctx.fillStyle = "#065f46";
    ctx.beginPath();
    ctx.moveTo(4, 8);
    ctx.lineTo(9, 21);
    ctx.lineTo(4, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // canard (Lv2+)
    if (lv >= 2) {
      ctx.fillStyle = "#059669";
      ctx.beginPath();
      ctx.moveTo(3, -17);
      ctx.lineTo(12, -9);
      ctx.lineTo(3, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    // pod rudal di ujung sayap (Lv3+)
    if (lv >= 3) {
      ctx.fillStyle = "#022c22";
      ctx.strokeStyle = acc;
      ctx.beginPath();
      ctx.roundRect(span - 6, 6, 4, 14, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // badan
  const bg = ctx.createLinearGradient(-5, 0, 5, 0);
  bg.addColorStop(0, "#064e3b");
  bg.addColorStop(0.5, "#34d399");
  bg.addColorStop(1, "#064e3b");
  ctx.fillStyle = bg;
  ctx.strokeStyle = "#6ee7b7";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -36);
  ctx.lineTo(4.5, -8);
  ctx.lineTo(3.5, 18);
  ctx.lineTo(-3.5, 18);
  ctx.lineTo(-4.5, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // kanopi
  ctx.fillStyle = "#ecfdf5";
  ctx.beginPath();
  ctx.ellipse(0, -12, 2.2, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = acc;
  ctx.shadowBlur = 8;
  ctx.fillStyle = levelColor(lv);
  ctx.beginPath();
  ctx.arc(0, 3, 2 + lv * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  levelDots(ctx, lv, 12, "#ecfdf5");
  ctx.restore();
}

// Badai: kapal tempur berat, dua nacelle dan meriam di tiap lambung.
function drawBadai(ctx: Ctx, x: number, y: number, t: number, lv: number, ghost: boolean): void {
  const acc = "#fb923c";
  ctx.save();
  ctx.translate(x, y);
  if (ghost) ctx.globalAlpha = 0.4;
  if (lv >= 4) aura(ctx, "rgba(251, 146, 60, 0.32)", 44 + Math.sin(t * 5) * 3);

  const fl = 12 + lv * 2 + Math.sin(t * 35) * 3;
  for (const fx of [-14, 0, 14]) {
    if (fx === 0 && lv < 3) continue;
    flame(ctx, fx, 20, fl, 4, "#fb923c");
  }

  // strut penghubung
  ctx.fillStyle = "#292524";
  ctx.strokeStyle = acc;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-16, -4, 32, 12, 3);
  ctx.fill();
  ctx.stroke();

  // nacelle kiri-kanan
  for (const nx of [-14, 14]) {
    const g = ctx.createLinearGradient(nx - 5, 0, nx + 5, 0);
    g.addColorStop(0, "#1c1917");
    g.addColorStop(0.5, "#57534e");
    g.addColorStop(1, "#1c1917");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(nx - 5, -12);
    ctx.quadraticCurveTo(nx, -20, nx + 5, -12);
    ctx.lineTo(nx + 5.5, 20);
    ctx.lineTo(nx - 5.5, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // meriam nacelle (Lv2+, sejajar peluru ganda)
    if (lv >= 2) {
      ctx.fillStyle = "#0c0a09";
      ctx.beginPath();
      ctx.roundRect(nx - 2, -26, 4, 14, 1.5);
      ctx.fill();
      ctx.stroke();
    }
    // pelat baja (Lv3+)
    if (lv >= 3) {
      ctx.fillStyle = acc;
      ctx.fillRect(nx - 4, 4, 8, 2);
      ctx.fillRect(nx - 4, 10, 8, 2);
    }
  }

  // lambung tengah
  const hg = ctx.createLinearGradient(-8, 0, 8, 0);
  hg.addColorStop(0, "#292524");
  hg.addColorStop(0.5, "#78716c");
  hg.addColorStop(1, "#292524");
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(8, -8);
  ctx.lineTo(8, 16);
  ctx.lineTo(-8, 16);
  ctx.lineTo(-8, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // meriam utama
  ctx.fillStyle = "#0c0a09";
  ctx.beginPath();
  ctx.roundRect(-3, -34, 6, 14, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = lv >= 3 ? levelColor(lv) : acc;
  ctx.fillRect(-2, -35, 4, 3);

  // kokpit
  ctx.shadowColor = acc;
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#fed7aa";
  ctx.beginPath();
  ctx.ellipse(0, -4, 3.5, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  levelDots(ctx, lv, 11, acc);
  ctx.restore();
}

// Siluman: sayap terbang, tepi belakang bergerigi, mesin redup.
function drawSiluman(ctx: Ctx, x: number, y: number, t: number, lv: number, ghost: boolean): void {
  const acc = "#c084fc";
  ctx.save();
  ctx.translate(x, y);
  if (ghost) ctx.globalAlpha = 0.4;
  if (lv >= 4) aura(ctx, "rgba(192, 132, 252, 0.32)", 42 + Math.sin(t * 5) * 3);

  const fl = 7 + lv + Math.sin(t * 30) * 2;
  flame(ctx, -6, 13, fl, 3, "#c084fc");
  flame(ctx, 6, 13, fl, 3, "#c084fc");

  const w = 26 + lv * 2;
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, "#1e1b4b");
  g.addColorStop(0.5, "#4c1d95");
  g.addColorStop(1, "#1e1b4b");
  ctx.fillStyle = g;
  ctx.strokeStyle = acc;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(w, 13);
  ctx.lineTo(w * 0.62, 9);
  ctx.lineTo(w * 0.36, 17);
  ctx.lineTo(0, 11);
  ctx.lineTo(-w * 0.36, 17);
  ctx.lineTo(-w * 0.62, 9);
  ctx.lineTo(-w, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // garis panel
  ctx.strokeStyle = "rgba(216, 180, 254, 0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(0, 8);
  ctx.moveTo(-8, -6);
  ctx.lineTo(-w * 0.7, 9);
  ctx.moveTo(8, -6);
  ctx.lineTo(w * 0.7, 9);
  ctx.stroke();

  // rak rudal di bawah sayap (Lv2+: sejajar rudal ganda)
  if (lv >= 2) {
    ctx.fillStyle = "#0f0a1f";
    ctx.strokeStyle = acc;
    ctx.lineWidth = 1.3;
    const xs = lv >= 4 ? [-6, 6, -14, 14] : lv === 3 ? [-10, 10] : [-8, 8];
    for (const rx of xs) {
      ctx.beginPath();
      ctx.roundRect(rx - 1.8, -12, 3.6, 12, 1.5);
      ctx.fill();
      ctx.stroke();
    }
  }

  // kokpit celah
  ctx.shadowColor = acc;
  ctx.shadowBlur = 10;
  ctx.fillStyle = levelColor(lv);
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(3.5, -9);
  ctx.lineTo(-3.5, -9);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  levelDots(ctx, lv, 5, "#e9d5ff");
  ctx.restore();
}

// Petir: sayap menyapu ke depan, dua boom ekor, kumparan listrik di antaranya.
function drawPetir(ctx: Ctx, x: number, y: number, t: number, lv: number, ghost: boolean): void {
  const acc = "#facc15";
  ctx.save();
  ctx.translate(x, y);
  if (ghost) ctx.globalAlpha = 0.4;
  if (lv >= 4) aura(ctx, "rgba(250, 204, 21, 0.3)", 42 + Math.sin(t * 5) * 3);

  const fl = 12 + lv * 2 + Math.sin(t * 40) * 3;
  flame(ctx, -12, 20, fl, 3);
  flame(ctx, 12, 20, fl, 3);

  const span = 26 + lv * 3;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    // sayap menyapu ke depan
    const wg = ctx.createLinearGradient(4, 0, span, 0);
    wg.addColorStop(0, "#713f12");
    wg.addColorStop(1, "#ca8a04");
    ctx.fillStyle = wg;
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, 10);
    ctx.lineTo(span, -14);
    ctx.lineTo(span + 1, -8);
    ctx.lineTo(10, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // boom ekor
    ctx.fillStyle = "#422006";
    ctx.beginPath();
    ctx.moveTo(12, -16);
    ctx.lineTo(14.5, -8);
    ctx.lineTo(14, 20);
    ctx.lineTo(10, 20);
    ctx.lineTo(9.5, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // elektroda ujung sayap (Lv2+)
    if (lv >= 2) {
      ctx.fillStyle = "#fef9c3";
      ctx.fillRect(span - 1, -19, 2.2, 6);
    }
    ctx.restore();
  }

  // busur listrik antar boom (Lv3+)
  if (lv >= 3) {
    ctx.strokeStyle = `rgba(254, 249, 195, ${0.5 + Math.sin(t * 30) * 0.3})`;
    ctx.shadowColor = acc;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(-5, -14 + Math.sin(t * 25) * 2);
    ctx.lineTo(0, -8 - Math.sin(t * 31) * 2);
    ctx.lineTo(5, -14 + Math.sin(t * 28) * 2);
    ctx.lineTo(10, -10);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // pod tengah
  const bg = ctx.createLinearGradient(-6, 0, 6, 0);
  bg.addColorStop(0, "#713f12");
  bg.addColorStop(0.5, "#eab308");
  bg.addColorStop(1, "#713f12");
  ctx.fillStyle = bg;
  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.quadraticCurveTo(7, -14, 5.5, 8);
  ctx.lineTo(3, 18);
  ctx.lineTo(-3, 18);
  ctx.lineTo(-5.5, 8);
  ctx.quadraticCurveTo(-7, -14, 0, -32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // lambang petir
  ctx.fillStyle = "#422006";
  ctx.beginPath();
  ctx.moveTo(1.5, -12);
  ctx.lineTo(-3, -1);
  ctx.lineTo(0, -1);
  ctx.lineTo(-1.5, 9);
  ctx.lineTo(3.5, -3);
  ctx.lineTo(0.5, -3);
  ctx.closePath();
  ctx.fill();

  levelDots(ctx, lv, 14, "#fef9c3");
  ctx.restore();
}
