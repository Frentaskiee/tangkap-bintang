import type { BulletKind } from "./types.js";
import { levelColor } from "./draw.js";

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
    bullet: "Gelembung",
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
    name: "Hiu",
    role: "Pencegat cepat, badan kecil",
    bullet: "Harpun",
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
    name: "Paus",
    role: "Kapal berat, pelan",
    bullet: "Gelembung besar tembus",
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
    role: "Senyap, torpedo pelacak",
    bullet: "Torpedo pelacak",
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
    name: "Belut",
    role: "Sengatan listrik melebar",
    bullet: "Sengatan listrik",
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
      const mk = (dx: number, vx = 0): Shot => ({ dx, vx, vy: -520, r, kind: "bubble" });
      if (L === 1) return [mk(0)];
      if (L === 2) return [mk(-8), mk(8)];
      return [mk(0), mk(-8, -90), mk(8, 90)];
    }
  }
}

// ---------- Gambar kapal selam (tampak atas) ----------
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
  ctx.save();
  ctx.translate(x, y);
  if (ghost) ctx.globalAlpha = 0.4;
  switch (id) {
    case "elang":
      drawHiu(ctx, t, lv);
      break;
    case "badai":
      drawPaus(ctx, t, lv);
      break;
    case "siluman":
      drawSiluman(ctx, t, lv);
      break;
    case "petir":
      drawBelut(ctx, t, lv);
      break;
    default:
      drawKolibri(ctx, t, lv);
  }
  ctx.restore();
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

// Jejak gelembung di belakang kapal (pengganti api mesin).
function wake(ctx: Ctx, t: number, x: number, y: number, n: number, spread = 3): void {
  ctx.fillStyle = "rgba(207, 250, 254, 0.55)";
  for (let i = 0; i < n; i++) {
    const k = (t * 2.2 + i / n) % 1;
    ctx.beginPath();
    ctx.arc(x + Math.sin(t * 9 + i * 2.1) * spread, y + k * 26, 1.2 + (1 - k) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function propeller(ctx: Ctx, t: number, x: number, y: number, size: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  const a = t * 30;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * size, y - Math.sin(a) * size * 0.35);
  ctx.lineTo(x + Math.cos(a) * size, y + Math.sin(a) * size * 0.35);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 1.6, 0, Math.PI * 2);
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

// Lambung berbentuk cerutu: hidung di y = -nose, ekor di y = tail.
function hullPath(ctx: Ctx, w: number, nose: number, tail: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -nose);
  ctx.bezierCurveTo(w, -nose + 8, w, tail - 14, w * 0.55, tail);
  ctx.lineTo(-w * 0.55, tail);
  ctx.bezierCurveTo(-w, tail - 14, -w, -nose + 8, 0, -nose);
  ctx.closePath();
}

// Kolibri: kapal selam seimbang, sirip selam lebar yang mengepak.
// Lv2 + tabung torpedo samping, Lv3 + moncong meriam, Lv4 + sirip kedua dan aura.
function drawKolibri(ctx: Ctx, t: number, lv: number): void {
  const core = levelColor(lv);
  if (lv >= 4) aura(ctx, "rgba(34, 211, 238, 0.3)", 40 + Math.sin(t * 5) * 3);
  wake(ctx, t, 0, 22, 5 + lv);

  // sirip selam (flap pelan)
  const flap = Math.sin(t * 6) * 0.08;
  const span = 22 + lv * 4;
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < (lv >= 4 ? 2 : 1); layer++) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate(flap);
      const yy = layer === 0 ? -4 : 8;
      const sp = layer === 0 ? span : span * 0.72;
      ctx.fillStyle = layer === 0 ? "#0e7490" : "#0891b2";
      ctx.strokeStyle = "#67e8f9";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(5, yy - 5);
      ctx.lineTo(sp, yy + 3);
      ctx.lineTo(sp - 5, yy + 9);
      ctx.lineTo(5, yy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // tabung torpedo samping (Lv2+), sejajar peluru ganda
  if (lv >= 2) {
    for (const px of [-8, 8]) {
      ctx.fillStyle = "#082f49";
      ctx.strokeStyle = core;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(px - 2.5, -26, 5, 22, 2.5);
      ctx.fill();
      ctx.stroke();
    }
  }

  // lambung
  const bg = ctx.createLinearGradient(-9, 0, 9, 0);
  bg.addColorStop(0, "#0c4a6e");
  bg.addColorStop(0.5, "#22a4c8");
  bg.addColorStop(1, "#0c4a6e");
  ctx.fillStyle = bg;
  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 2;
  hullPath(ctx, 9, 28, 20);
  ctx.fill();
  ctx.stroke();

  // sirip ekor + baling-baling
  ctx.fillStyle = "#0e7490";
  ctx.beginPath();
  ctx.moveTo(-5, 16);
  ctx.lineTo(-12, 24);
  ctx.lineTo(-3, 21);
  ctx.moveTo(5, 16);
  ctx.lineTo(12, 24);
  ctx.lineTo(3, 21);
  ctx.fill();
  propeller(ctx, t, 0, 22, 6, "#a5f3fc");

  // moncong meriam (Lv3+) dan periskop
  ctx.strokeStyle = lv >= 3 ? core : "#e0f2fe";
  ctx.lineWidth = lv >= 3 ? 2.5 : 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(0, -34);
  ctx.stroke();

  // menara + kaca depan menyala
  ctx.fillStyle = "#075985";
  ctx.strokeStyle = "#7dd3fc";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-4.5, -9, 9, 15, 4);
  ctx.fill();
  ctx.stroke();
  const pulse = 2.4 + lv * 0.3 + Math.sin(t * 6) * 0.6;
  ctx.shadowColor = core;
  ctx.shadowBlur = 10 + lv * 2;
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, -4, pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  levelDots(ctx, lv, 11, core);
}

// Hiu: kapal selam ramping berhidung runcing, sirip dada menyapu ke belakang,
// ekor bercabang. Lv2 + sirip depan, Lv3 + tabung torpedo, Lv4 + aura.
function drawHiu(ctx: Ctx, t: number, lv: number): void {
  const acc = "#34d399";
  if (lv >= 4) aura(ctx, "rgba(52, 211, 153, 0.3)", 38 + Math.sin(t * 5) * 3);
  wake(ctx, t, 0, 24, 4 + lv, 2);

  const span = 22 + lv * 3;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const wg = ctx.createLinearGradient(3, 0, span, 0);
    wg.addColorStop(0, "#064e3b");
    wg.addColorStop(1, "#10b981");
    ctx.fillStyle = wg;
    ctx.strokeStyle = "#a7f3d0";
    ctx.lineWidth = 1.4;
    // sirip dada
    ctx.beginPath();
    ctx.moveTo(3, -10);
    ctx.lineTo(span, 14);
    ctx.lineTo(span - 8, 17);
    ctx.lineTo(4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // ekor bercabang
    ctx.fillStyle = "#065f46";
    ctx.beginPath();
    ctx.moveTo(2, 14);
    ctx.lineTo(11, 28);
    ctx.lineTo(3, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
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
    if (lv >= 3) {
      ctx.fillStyle = "#022c22";
      ctx.strokeStyle = acc;
      ctx.beginPath();
      ctx.roundRect(span - 7, 5, 4, 13, 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  const bg = ctx.createLinearGradient(-5, 0, 5, 0);
  bg.addColorStop(0, "#064e3b");
  bg.addColorStop(0.5, "#34d399");
  bg.addColorStop(1, "#064e3b");
  ctx.fillStyle = bg;
  ctx.strokeStyle = "#6ee7b7";
  ctx.lineWidth = 1.8;
  hullPath(ctx, 5.5, 37, 20);
  ctx.fill();
  ctx.stroke();

  // sirip punggung (menara tipis) dan kaca
  ctx.fillStyle = "#047857";
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(2.6, -2);
  ctx.lineTo(0, 6);
  ctx.lineTo(-2.6, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = acc;
  ctx.shadowBlur = 8;
  ctx.fillStyle = levelColor(lv);
  ctx.beginPath();
  ctx.arc(0, -20, 1.8 + lv * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  propeller(ctx, t, 0, 22, 4.5, "#d1fae5");
  levelDots(ctx, lv, 13, "#ecfdf5");
}

// Paus: kapal selam berat, dua tangki di sisi, menara besar.
// Lv2 + meriam di tangki, Lv3 + pelat baja, Lv4 + aura.
function drawPaus(ctx: Ctx, t: number, lv: number): void {
  const acc = "#fb923c";
  if (lv >= 4) aura(ctx, "rgba(251, 146, 60, 0.3)", 44 + Math.sin(t * 5) * 3);
  wake(ctx, t, -14, 24, 3 + lv, 3);
  wake(ctx, t + 0.3, 14, 24, 3 + lv, 3);

  ctx.strokeStyle = acc;
  ctx.lineWidth = 1.5;
  // palang penghubung
  ctx.fillStyle = "#292524";
  ctx.beginPath();
  ctx.roundRect(-16, -2, 32, 11, 3);
  ctx.fill();
  ctx.stroke();

  for (const nx of [-14, 14]) {
    const g = ctx.createLinearGradient(nx - 5, 0, nx + 5, 0);
    g.addColorStop(0, "#1c1917");
    g.addColorStop(0.5, "#57534e");
    g.addColorStop(1, "#1c1917");
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(nx, 0);
    hullPath(ctx, 5.5, 22, 20);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (lv >= 2) {
      ctx.fillStyle = "#0c0a09";
      ctx.beginPath();
      ctx.roundRect(nx - 2, -28, 4, 14, 1.5);
      ctx.fill();
      ctx.stroke();
    }
    if (lv >= 3) {
      ctx.fillStyle = acc;
      ctx.fillRect(nx - 4, 5, 8, 2);
      ctx.fillRect(nx - 4, 11, 8, 2);
    }
    propeller(ctx, t + nx, nx, 22, 5, "#fed7aa");
  }

  const hg = ctx.createLinearGradient(-9, 0, 9, 0);
  hg.addColorStop(0, "#292524");
  hg.addColorStop(0.5, "#78716c");
  hg.addColorStop(1, "#292524");
  ctx.fillStyle = hg;
  hullPath(ctx, 9, 26, 18);
  ctx.fill();
  ctx.stroke();

  // meriam utama di hidung
  ctx.fillStyle = "#0c0a09";
  ctx.beginPath();
  ctx.roundRect(-3, -36, 6, 13, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = lv >= 3 ? levelColor(lv) : acc;
  ctx.fillRect(-2, -37, 4, 3);

  // menara dengan jendela bulat
  ctx.fillStyle = "#44403c";
  ctx.beginPath();
  ctx.roundRect(-5, -10, 10, 18, 4);
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = acc;
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#fed7aa";
  ctx.beginPath();
  ctx.arc(0, -4, 2.6, 0, Math.PI * 2);
  ctx.arc(0, 3, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  levelDots(ctx, lv, 14, acc);
}

// Siluman: kapal selam pipih seperti pari manta, tepi belakang bergerigi.
// Lv2 + rak torpedo, Lv3 + sayap lebih lebar, Lv4 + aura.
function drawSiluman(ctx: Ctx, t: number, lv: number): void {
  const acc = "#c084fc";
  if (lv >= 4) aura(ctx, "rgba(192, 132, 252, 0.3)", 42 + Math.sin(t * 5) * 3);
  wake(ctx, t, -6, 16, 3 + lv, 2);
  wake(ctx, t + 0.4, 6, 16, 3 + lv, 2);

  const w = 24 + lv * 2;
  const g = ctx.createLinearGradient(-w, 0, w, 0);
  g.addColorStop(0, "#1e1b4b");
  g.addColorStop(0.5, "#4c1d95");
  g.addColorStop(1, "#1e1b4b");
  ctx.fillStyle = g;
  ctx.strokeStyle = acc;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.quadraticCurveTo(w * 0.55, -14, w, 12);
  ctx.lineTo(w * 0.62, 9);
  ctx.lineTo(w * 0.36, 17);
  ctx.lineTo(0, 11);
  ctx.lineTo(-w * 0.36, 17);
  ctx.lineTo(-w * 0.62, 9);
  ctx.lineTo(-w, 12);
  ctx.quadraticCurveTo(-w * 0.55, -14, 0, -30);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // ekor panjang tipis seperti pari
  ctx.strokeStyle = "rgba(216, 180, 254, 0.7)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 11);
  ctx.quadraticCurveTo(Math.sin(t * 4) * 4, 20, Math.sin(t * 4 + 1) * 5, 28);
  ctx.stroke();

  ctx.strokeStyle = "rgba(216, 180, 254, 0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(0, 8);
  ctx.moveTo(-8, -6);
  ctx.lineTo(-w * 0.7, 9);
  ctx.moveTo(8, -6);
  ctx.lineTo(w * 0.7, 9);
  ctx.stroke();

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
}

// Belut: kapal selam panjang bersegmen dengan dua elektroda di hidung.
// Lv2 + sirip, Lv3 + busur listrik di antara elektroda, Lv4 + aura.
function drawBelut(ctx: Ctx, t: number, lv: number): void {
  const acc = "#facc15";
  if (lv >= 4) aura(ctx, "rgba(250, 204, 21, 0.3)", 42 + Math.sin(t * 5) * 3);
  wake(ctx, t, 0, 26, 4 + lv, 3);

  // sirip samping bergelombang (Lv2+)
  if (lv >= 2) {
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#854d0e";
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(side * 5, -2);
      ctx.lineTo(side * (14 + lv * 2), 6 + Math.sin(t * 8 + side) * 2);
      ctx.lineTo(side * 5, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // elektroda hidung
  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 4, -26);
    ctx.lineTo(side * 9, -36);
    ctx.stroke();
    ctx.fillStyle = "#fef9c3";
    ctx.beginPath();
    ctx.arc(side * 9, -36, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (lv >= 3) {
    ctx.strokeStyle = `rgba(254, 249, 195, ${0.6 + Math.sin(t * 30) * 0.3})`;
    ctx.shadowColor = acc;
    ctx.shadowBlur = 8;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-9, -36);
    ctx.lineTo(-4, -39 + Math.sin(t * 25) * 2);
    ctx.lineTo(0, -34 - Math.sin(t * 31) * 2);
    ctx.lineTo(4, -39 + Math.sin(t * 28) * 2);
    ctx.lineTo(9, -36);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // badan panjang bersegmen
  const bg = ctx.createLinearGradient(-6, 0, 6, 0);
  bg.addColorStop(0, "#713f12");
  bg.addColorStop(0.5, "#eab308");
  bg.addColorStop(1, "#713f12");
  ctx.fillStyle = bg;
  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 1.8;
  hullPath(ctx, 6.5, 28, 26);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(66, 32, 6, 0.8)";
  ctx.lineWidth = 1.4;
  for (let y = -18; y <= 20; y += 8) {
    const hw = 5.6 * Math.sqrt(Math.max(0.2, 1 - Math.abs(y + 2) / 34));
    ctx.beginPath();
    ctx.moveTo(-hw, y);
    ctx.lineTo(hw, y);
    ctx.stroke();
  }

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

  propeller(ctx, t, 0, 28, 4.5, "#fef9c3");
  levelDots(ctx, lv, 17, "#fef9c3");
}
