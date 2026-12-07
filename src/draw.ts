import type {
  Banner,
  Boss,
  Bullet,
  Enemy,
  EnemyBullet,
  FloatText,
  Particle,
  PowerUp,
  Star,
} from "./types.js";

type Ctx = CanvasRenderingContext2D;

export const LEVEL_COLORS = ["#22d3ee", "#a3e635", "#fbbf24", "#e879f9"];

export function levelColor(level: number): string {
  const i = Math.min(Math.max(level, 1), 4) - 1;
  return LEVEL_COLORS[i] ?? "#22d3ee";
}

// ---------- Latar ----------
// Latar sengaja redup dan abu-kebiruan: tanpa garis memanjang, tanpa warna
// jenuh. Jadi nggak ada yang mirip peluru (yang terang dan berwarna).
let nebula: HTMLCanvasElement | null = null;

export function drawBackground(ctx: Ctx, w: number, h: number): void {
  if (!nebula) {
    nebula = document.createElement("canvas");
    nebula.width = w;
    nebula.height = h;
    const n = nebula.getContext("2d");
    if (n) {
      const blobs: [number, number, number, string][] = [
        [80, 120, 230, "rgba(79, 70, 229, 0.10)"],
        [300, 380, 250, "rgba(30, 64, 175, 0.09)"],
        [170, 540, 210, "rgba(91, 33, 182, 0.08)"],
      ];
      for (const [x, y, r, c] of blobs) {
        const g = n.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, c);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        n.fillStyle = g;
        n.fillRect(0, 0, w, h);
      }
    }
  }
  ctx.drawImage(nebula, 0, 0, w, h);
}

export function drawStars(ctx: Ctx, stars: Star[]): void {
  for (const s of stars) {
    // makin cepat = makin dekat = sedikit lebih terang, tapi tetap redup
    const a = 0.08 + Math.min(s.speed / 80, 1) * 0.2;
    ctx.fillStyle = `rgba(148, 163, 184, ${a})`;
    ctx.fillRect(s.x, s.y, s.size, s.size);
  }
}

// ---------- Pesawat: Kolibri ----------
// Bentuk berubah tiap level senjata:
//  Lv1  kolibri ramping, satu meriam
//  Lv2  + dua pod meriam di sisi (sesuai tembakan ganda)
//  Lv3  + meriam tengah, sayap lebih lebar, api mesin kembar
//  Lv4  + aura bercahaya, sayap tiga lapis, ekor panjang
export function drawPlayer(
  ctx: Ctx,
  x: number,
  y: number,
  t: number,
  level: number,
  ghost: boolean,
): void {
  const lv = Math.min(Math.max(Math.round(level), 1), 4);
  const core = levelColor(lv);

  ctx.save();
  ctx.translate(x, y);
  if (ghost) ctx.globalAlpha = 0.4;

  // aura (hanya Lv4)
  if (lv >= 4) {
    const r = 40 + Math.sin(t * 5) * 3;
    const g = ctx.createRadialGradient(0, -4, 6, 0, -4, r);
    g.addColorStop(0, "rgba(232, 121, 249, 0.35)");
    g.addColorStop(1, "rgba(232, 121, 249, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -4, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // api mesin
  const flicker = Math.sin(t * 40) * 4;
  const flameLen = 12 + lv * 2 + flicker;
  const flames = lv >= 3 ? [-5, 5] : [0];
  for (const fx of flames) {
    const fg = ctx.createLinearGradient(0, 16, 0, 16 + flameLen);
    fg.addColorStop(0, "#fef3c7");
    fg.addColorStop(0.4, "#fbbf24");
    fg.addColorStop(1, "rgba(244, 63, 94, 0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(fx - 3.5, 16);
    ctx.lineTo(fx, 16 + flameLen);
    ctx.lineTo(fx + 3.5, 16);
    ctx.closePath();
    ctx.fill();
  }

  // sayap: makin lebar dan berlapis tiap level
  const flap = Math.sin(t * 14) * (0.2 - lv * 0.02);
  const span = 24 + lv * 4;
  const layers = lv >= 4 ? 2 : 1;
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < layers; layer++) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.translate(4, -2);
      ctx.rotate(flap * (layer === 0 ? 1 : 0.6));
      ctx.translate(-4, 2);
      const s = layer === 0 ? 1 : 0.72;
      const wg = ctx.createLinearGradient(4, 0, span, 0);
      wg.addColorStop(0, layer === 0 ? "#155e75" : "#0891b2");
      wg.addColorStop(1, layer === 0 ? "#0e7490" : "#67e8f9");
      ctx.fillStyle = wg;
      ctx.strokeStyle = layer === 0 ? "#67e8f9" : "#cffafe";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(4, -8);
      ctx.quadraticCurveTo(span * 0.6 * s, -24 * s, span * s, -6 * s);
      ctx.lineTo((span - 6) * s, 1 * s);
      ctx.lineTo(span * 0.78 * s, 7 * s);
      ctx.lineTo(span * 0.55 * s, 4 * s);
      ctx.lineTo(span * 0.42 * s, 13 * s);
      ctx.lineTo(4, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // pod meriam samping (Lv2+), sejajar dengan peluru ganda di x = +-8
  if (lv >= 2) {
    for (const px of [-8, 8]) {
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = core;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(px - 2.5, -26, 5, 22, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = core;
      ctx.fillRect(px - 1.2, -27, 2.4, 3);
    }
  }

  // badan
  const bg = ctx.createLinearGradient(-8, 0, 8, 0);
  bg.addColorStop(0, "#0f3b4c");
  bg.addColorStop(0.5, "#1e7a99");
  bg.addColorStop(1, "#0f3b4c");
  ctx.fillStyle = bg;
  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 2;
  const tail = 18 + (lv >= 4 ? 4 : 0);
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(9, -10, 6, 8);
  ctx.lineTo(3, tail);
  ctx.lineTo(0, tail - 4);
  ctx.lineTo(-3, tail);
  ctx.lineTo(-6, 8);
  ctx.quadraticCurveTo(-9, -10, 0, -26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // paruh panjang kolibri (jadi meriam tengah di Lv3+)
  ctx.strokeStyle = lv >= 3 ? core : "#e0f2fe";
  ctx.lineWidth = lv >= 3 ? 2.5 : 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(0, -34);
  ctx.stroke();

  // inti cahaya (warna ikut level senjata)
  const pulse = 3 + lv * 0.4 + Math.sin(t * 6) * 0.8;
  ctx.fillStyle = core;
  ctx.shadowColor = core;
  ctx.shadowBlur = 12 + lv * 2;
  ctx.beginPath();
  ctx.arc(0, -4, pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // titik indikator level di ekor
  for (let i = 0; i < lv; i++) {
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc((i - (lv - 1) / 2) * 5, 9, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// ---------- Efek naik level ----------
// p: 0 (baru ambil power-up) sampai 1 (efek selesai)
export function drawLevelUp(
  ctx: Ctx,
  x: number,
  y: number,
  p: number,
  level: number,
): void {
  const color = levelColor(level);
  const ease = 1 - Math.pow(1 - p, 3);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.max(0, 1 - p);
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;

  ctx.lineWidth = 4 * (1 - p) + 1;
  ctx.beginPath();
  ctx.arc(0, -4, 16 + ease * 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const r0 = 22 + ease * 30;
    const r1 = r0 + 10 * (1 - p);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, -4 + Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, -4 + Math.sin(a) * r1);
    ctx.stroke();
  }

  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  ctx.font = "700 14px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`SENJATA Lv ${level}`, 0, -46 - ease * 18);
  ctx.restore();
}

// ---------- Musuh ----------
export function drawEnemy(ctx: Ctx, e: Enemy, t: number): void {
  ctx.save();
  ctx.translate(e.x, e.y);
  const hit = e.flash > 0;
  if (e.kind === 6) drawRanjau(ctx, e, t, hit);
  else if (e.kind === 5) drawCumi(ctx, e, t, hit);
  else if (e.kind === 4) drawBarakuda(ctx, e, t, hit);
  else if (e.kind === 3) drawPemancing(ctx, e, t, hit);
  else if (e.kind === 2) drawNautilus(ctx, e, t, hit);
  else if (e.kind === 1) drawUbur(ctx, e, t, hit);
  else drawSerpihan(ctx, e, t, hit);
  ctx.restore();
  drawHpBar(ctx, e);
}

// Bar HP: muncul kalau musuh sudah kena tembak (musuh tank selalu tampil).
function drawHpBar(ctx: Ctx, e: Enemy): void {
  if (e.maxHp <= 1) return;
  if (e.hp >= e.maxHp && e.kind !== 2) return;
  const ratio = Math.max(0, e.hp / e.maxHp);
  const w = Math.max(e.r * 2, 24);
  const h = 4;
  const x = e.x - w / 2;
  const y = e.y - e.r - 12;
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = ratio > 0.5 ? "#4ade80" : ratio > 0.25 ? "#fbbf24" : "#f43f5e";
  ctx.fillRect(x, y, w * ratio, h);
  ctx.restore();
}

function drawSerpihan(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  ctx.rotate(t * 2.4 + e.phase);
  ctx.shadowColor = "#a78bfa";
  ctx.shadowBlur = 10;
  ctx.fillStyle = hit ? "#ffffff" : "#6d28d9";
  ctx.strokeStyle = "#c4b5fd";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.7, -r * 0.1);
  ctx.lineTo(0, r * 1.2);
  ctx.lineTo(-r * 0.7, -r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r * 1.2);
  ctx.moveTo(-r * 0.7, -r * 0.1);
  ctx.lineTo(r * 0.7, -r * 0.1);
  ctx.stroke();
}

function drawUbur(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  ctx.shadowColor = "#f472b6";
  ctx.shadowBlur = 14;

  // tentakel
  ctx.strokeStyle = hit ? "#ffffff" : "#f9a8d4";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let i = -1; i <= 1; i++) {
    const sx = i * r * 0.5;
    const sway = Math.sin(t * 5 + i * 1.3 + e.phase) * 6;
    ctx.beginPath();
    ctx.moveTo(sx, 2);
    ctx.quadraticCurveTo(sx + sway, r * 0.8, sx - sway * 0.5, r * 1.7);
    ctx.stroke();
  }

  // kubah
  ctx.fillStyle = hit ? "#ffffff" : "#be185d";
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0);
  ctx.quadraticCurveTo(0, r * 0.5, -r, 0);
  ctx.closePath();
  ctx.fill();

  // mata
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fdf2f8";
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(r * 0.35, -r * 0.3, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

// Pemancing: ikan laut dalam. Umpan di bawahnya menyala terang sesaat
// sebelum dia menembak, jadi pemain bisa membaca kapan harus menghindar.
function drawPemancing(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const charge = e.fireCd > 0 && e.fireCd < 0.6 ? 1 - e.fireCd / 0.6 : 0;
  ctx.shadowColor = "#f87171";
  ctx.shadowBlur = 14;

  // sirip samping
  ctx.fillStyle = hit ? "#ffffff" : "#b91c1c";
  ctx.strokeStyle = "#fca5a5";
  ctx.lineWidth = 1.5;
  for (const side of [-1, 1]) {
    const wave = Math.sin(t * 8 + e.phase) * 3;
    ctx.beginPath();
    ctx.moveTo(side * r * 0.8, -r * 0.2);
    ctx.lineTo(side * (r * 1.7), -r * 0.7 + wave);
    ctx.lineTo(side * (r * 1.5), r * 0.5 + wave);
    ctx.lineTo(side * r * 0.8, r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // tangkai umpan
  const sway = Math.sin(t * 4 + e.phase) * 3;
  ctx.strokeStyle = "#fca5a5";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, r * 0.6);
  ctx.quadraticCurveTo(sway, r * 1.0, 0, r * 1.4);
  ctx.stroke();

  // badan
  ctx.fillStyle = hit ? "#ffffff" : "#7f1d1d";
  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // mulut bergigi di bawah
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fee2e2";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) {
    const px = i * r * 0.2;
    ctx.moveTo(px, r * 0.45);
    ctx.lineTo(px + r * 0.08, r * 0.7);
    ctx.lineTo(px + r * 0.16, r * 0.45);
  }
  ctx.stroke();

  // mata
  ctx.fillStyle = "#fde047";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.4, -r * 0.2, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // umpan menyala
  const glow = 0.35 + charge * 0.65;
  ctx.shadowColor = "#fecaca";
  ctx.shadowBlur = 8 + charge * 22;
  ctx.fillStyle = `rgba(254, 226, 226, ${glow})`;
  ctx.beginPath();
  ctx.arc(0, r * 1.4, 3 + charge * 3, 0, Math.PI * 2);
  ctx.fill();
}

// Barakuda: ikan pemburu. Berhenti sebentar dan matanya berkedip merah, lalu
// menyambar lurus ke arah pemain. Menghindar ke samping saat dia membidik.
function drawBarakuda(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  if (e.mode === 2) ctx.rotate(Math.atan2(-e.vx, e.vy));
  const lock = e.mode === 1;
  const blink = lock && Math.sin(t * 34) > 0;

  if (e.mode === 2) {
    const tg = ctx.createLinearGradient(0, 0, 0, -r * 5);
    tg.addColorStop(0, "rgba(147, 197, 253, 0.5)");
    tg.addColorStop(1, "rgba(147, 197, 253, 0)");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, 0);
    ctx.lineTo(0, -r * 5);
    ctx.lineTo(r * 0.5, 0);
    ctx.fill();
  }

  ctx.shadowColor = lock ? "#f87171" : "#60a5fa";
  ctx.shadowBlur = lock ? 16 : 10;
  ctx.fillStyle = hit ? "#ffffff" : "#1e3a8a";
  ctx.strokeStyle = "#93c5fd";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, r * 1.7);
  ctx.quadraticCurveTo(r * 0.9, r * 0.4, r * 0.35, -r * 0.7);
  ctx.lineTo(r * 0.9, -r * 1.4);
  ctx.lineTo(0, -r * 1.0);
  ctx.lineTo(-r * 0.9, -r * 1.4);
  ctx.lineTo(-r * 0.35, -r * 0.7);
  ctx.quadraticCurveTo(-r * 0.9, r * 0.4, 0, r * 1.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(191, 219, 254, 0.6)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, r * 1.3);
  ctx.lineTo(0, -r * 0.6);
  ctx.stroke();

  ctx.fillStyle = blink || e.mode === 2 ? "#f87171" : "#fde047";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.28, r * 0.55, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Cumi: penembak tiga arah. Ujung tentakel menyala sebelum menembak.
function drawCumi(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const charge = e.fireCd > 0 && e.fireCd < 0.6 ? 1 - e.fireCd / 0.6 : 0;
  ctx.shadowColor = "#818cf8";
  ctx.shadowBlur = 14;

  // tentakel
  ctx.strokeStyle = hit ? "#ffffff" : "#6366f1";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    const sx = i * r * 0.26;
    const sway = Math.sin(t * 4 + i * 1.1 + e.phase) * 4;
    ctx.beginPath();
    ctx.moveTo(sx, r * 0.5);
    ctx.quadraticCurveTo(sx + sway, r * 1.1, sx * 1.6 + sway * 0.5, r * 1.6);
    ctx.stroke();
  }

  // sirip atas
  ctx.fillStyle = hit ? "#ffffff" : "#4338ca";
  ctx.strokeStyle = "#a5b4fc";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.9);
  ctx.lineTo(r * 0.9, -r * 0.7);
  ctx.lineTo(-r * 0.9, -r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // mantel
  ctx.fillStyle = hit ? "#ffffff" : "#312e81";
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.2, r * 0.7, r * 1.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#67e8f9";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.3, -r * 0.1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // tiga titik bidik menyala
  if (charge > 0) {
    ctx.shadowColor = "#a5f3fc";
    ctx.shadowBlur = 12;
    ctx.fillStyle = `rgba(207, 250, 254, ${0.3 + charge * 0.7})`;
    for (const k of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.arc(k * r * 0.55, r * 1.55, 2 + charge * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Ranjau: bola berduri yang meledak jadi cincin peluru saat dihancurkan.
function drawRanjau(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const on = Math.sin(t * 6 + e.phase) > 0;

  // rantai pendek di atas
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, -r - 10);
  ctx.stroke();

  ctx.save();
  ctx.rotate(t * 0.8 + e.phase);
  ctx.fillStyle = hit ? "#ffffff" : "#94a3b8";
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-3.2, -r + 1);
    ctx.lineTo(0, -r - 7);
    ctx.lineTo(3.2, -r + 1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  g.addColorStop(0, hit ? "#ffffff" : "#64748b");
  g.addColorStop(1, hit ? "#ffffff" : "#1e293b");
  ctx.fillStyle = g;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowColor = "#f43f5e";
  ctx.shadowBlur = on ? 14 : 2;
  ctx.fillStyle = on ? "#fb7185" : "#7f1d1d";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawNautilus(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const damage = 1 - e.hp / e.maxHp;
  ctx.shadowColor = "#f59e0b";
  ctx.shadowBlur = 16;

  // tentakel pendek di bawah
  ctx.strokeStyle = hit ? "#ffffff" : "#d97706";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    const sx = i * r * 0.28;
    const sway = Math.sin(t * 3 + i + e.phase) * 4;
    ctx.beginPath();
    ctx.moveTo(sx, r * 0.6);
    ctx.lineTo(sx + sway, r * 1.3);
    ctx.stroke();
  }

  // cangkang
  ctx.fillStyle = hit ? "#ffffff" : "#78350f";
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // spiral yang pelan-pelan berputar
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fcd34d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const turns = Math.PI * 5;
  for (let a = 0; a <= turns; a += 0.2) {
    const rr = (a / turns) * r * 0.85;
    const px = Math.cos(a + t * 0.5) * rr;
    const py = Math.sin(a + t * 0.5) * rr;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // retakan bertambah tiap kena tembak
  const cracks = Math.floor(damage * 4);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 2;
  for (let i = 0; i < cracks; i++) {
    const a = i * 2.1 + 0.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
    ctx.lineTo(Math.cos(a + 0.2) * r * 0.7, Math.sin(a + 0.2) * r * 0.7);
    ctx.lineTo(Math.cos(a - 0.1) * r, Math.sin(a - 0.1) * r);
    ctx.stroke();
  }
}

// ---------- Peluru, power-up, partikel ----------
// Peluru pemain: ujungnya selalu mengarah ke arah geraknya (peluru Lv3+
// menyebar miring), dengan ekor cahaya. Bentuk berubah tiap level:
//  Lv1 anak panah, Lv2 kapsul, Lv3 bilah plasma, Lv4 komet.
export function drawBullet(ctx: Ctx, b: Bullet): void {
  if (b.kind === "needle") drawNeedle(ctx, b);
  else if (b.kind === "plasma") drawPlasma(ctx, b, performance.now() / 1000);
  else if (b.kind === "missile") drawMissile(ctx, b);
  else if (b.kind === "bolt") drawBolt(ctx, b);
  else drawArrow(ctx, b);
}

function drawArrow(ctx: Ctx, b: Bullet): void {
  const c = levelColor(b.level);
  const r = b.r;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.vx, -b.vy));

  // ekor
  const tail = 12 + b.level * 7;
  const tg = ctx.createLinearGradient(0, 0, 0, tail);
  tg.addColorStop(0, c);
  tg.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(-r * 0.7, 0);
  ctx.lineTo(0, tail);
  ctx.lineTo(r * 0.7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // badan
  ctx.shadowColor = c;
  ctx.shadowBlur = 8 + b.level * 3;
  ctx.fillStyle = c;
  ctx.beginPath();
  if (b.level <= 1) {
    ctx.moveTo(0, -r * 2.8);
    ctx.lineTo(r * 0.95, r * 0.8);
    ctx.lineTo(0, r * 0.2);
    ctx.lineTo(-r * 0.95, r * 0.8);
  } else if (b.level === 2) {
    ctx.roundRect(-r * 0.8, -r * 2.4, r * 1.6, r * 3.6, r * 0.8);
  } else if (b.level === 3) {
    ctx.moveTo(0, -r * 3);
    ctx.lineTo(r * 1.1, -r * 0.4);
    ctx.lineTo(r * 0.5, r * 1.2);
    ctx.lineTo(0, r * 0.5);
    ctx.lineTo(-r * 0.5, r * 1.2);
    ctx.lineTo(-r * 1.1, -r * 0.4);
  } else {
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.moveTo(-r * 0.6, -r * 0.4);
    ctx.lineTo(0, -r * 3.2);
    ctx.lineTo(r * 0.6, -r * 0.4);
  }
  ctx.closePath();
  ctx.fill();

  // inti putih
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.4, r * 0.35, r * 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Jarum (Elang): tipis dan sangat cepat, ekornya panjang.
function drawNeedle(ctx: Ctx, b: Bullet): void {
  const r = b.r;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.vx, -b.vy));
  const tg = ctx.createLinearGradient(0, 0, 0, 30);
  tg.addColorStop(0, b.accent);
  tg.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = tg;
  ctx.fillRect(-r * 0.45, 0, r * 0.9, 30);
  ctx.globalAlpha = 1;
  ctx.shadowColor = b.accent;
  ctx.shadowBlur = 8;
  ctx.fillStyle = b.accent;
  ctx.beginPath();
  ctx.moveTo(0, -r * 5);
  ctx.lineTo(r * 0.8, 0);
  ctx.lineTo(0, r * 2);
  ctx.lineTo(-r * 0.8, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-r * 0.25, -r * 3, r * 0.5, r * 4);
  ctx.restore();
}

// Plasma (Badai): bola besar berpijar dengan cincin berputar.
function drawPlasma(ctx: Ctx, b: Bullet, t: number): void {
  const r = b.r;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.shadowColor = b.accent;
  ctx.shadowBlur = 16;
  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.5);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.35, "#fed7aa");
  g.addColorStop(0.7, b.accent);
  g.addColorStop(1, "rgba(251, 146, 60, 0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 237, 213, 0.85)";
  ctx.lineWidth = 1.4;
  ctx.rotate(t * 8);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.1, 0, Math.PI * 1.4);
  ctx.stroke();
  // peluru yang bisa menembus punya cincin luar
  if (b.pierce > 0) {
    ctx.rotate(-t * 14);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, Math.PI, Math.PI * 2.4);
    ctx.stroke();
  }
  ctx.restore();
}

// Rudal (Siluman): badan kecil dengan sirip dan asap, menghadap arah geraknya.
function drawMissile(ctx: Ctx, b: Bullet): void {
  const r = b.r;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.vx, -b.vy));
  const tg = ctx.createLinearGradient(0, 0, 0, 26);
  tg.addColorStop(0, "rgba(233, 213, 255, 0.8)");
  tg.addColorStop(1, "rgba(192, 132, 252, 0)");
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(-r * 0.6, r * 2);
  ctx.lineTo(0, 26);
  ctx.lineTo(r * 0.6, r * 2);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = b.accent;
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#f5f3ff";
  ctx.beginPath();
  ctx.moveTo(0, -r * 3);
  ctx.lineTo(r * 0.8, -r);
  ctx.lineTo(r * 0.8, r * 2);
  ctx.lineTo(-r * 0.8, r * 2);
  ctx.lineTo(-r * 0.8, -r);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = b.accent;
  ctx.beginPath();
  ctx.moveTo(-r * 0.8, r * 0.6);
  ctx.lineTo(-r * 2, r * 2.4);
  ctx.lineTo(-r * 0.8, r * 2);
  ctx.moveTo(r * 0.8, r * 0.6);
  ctx.lineTo(r * 2, r * 2.4);
  ctx.lineTo(r * 0.8, r * 2);
  ctx.fill();
  ctx.fillRect(-r * 0.8, -r, r * 1.6, r * 0.7);
  ctx.restore();
}

// Petir (Petir): garis zigzag bercahaya.
function drawBolt(ctx: Ctx, b: Bullet): void {
  const r = b.r;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.vx, -b.vy));
  const pts: [number, number][] = [
    [0, -r * 3.4],
    [r * 0.9, -r * 1.6],
    [-r * 0.9, -r * 0.2],
    [r * 0.8, r * 1.4],
    [0, r * 3.2],
  ];
  const line = (): void => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  };
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = b.accent;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = b.accent;
  ctx.lineWidth = r * 1.1;
  line();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fffbeb";
  ctx.lineWidth = r * 0.4;
  line();
  ctx.stroke();
  ctx.restore();
}

// Peluru musuh: bola merah berduri yang berputar. Sengaja beda bentuk dan
// warna dari peluru pemain supaya langsung kebaca sebagai bahaya.
export function drawEnemyBullet(ctx: Ctx, b: EnemyBullet, t: number): void {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.shadowColor = "#f43f5e";
  ctx.shadowBlur = 14;

  ctx.rotate(t * 5);
  ctx.fillStyle = "#fb7185";
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-2, -b.r);
    ctx.lineTo(0, -b.r - 5);
    ctx.lineTo(2, -b.r);
    ctx.closePath();
    ctx.fill();
  }

  const g = ctx.createRadialGradient(0, 0, 1, 0, 0, b.r + 1);
  g.addColorStop(0, "#fff1f2");
  g.addColorStop(0.5, "#fb7185");
  g.addColorStop(1, "#be123c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, b.r, 0, Math.PI * 2);
  ctx.fill();

  // cincin gelap di luar supaya tetap terlihat di atas latar apa pun
  ctx.shadowBlur = 0;
  ctx.rotate(-t * 5);
  ctx.strokeStyle = "rgba(76, 5, 25, 0.9)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, b.r + 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ---------- Skor: teks melayang dan kombo ----------
export function drawFloatTexts(ctx: Ctx, items: FloatText[]): void {
  ctx.save();
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  for (const f of items) {
    ctx.globalAlpha = Math.min(1, f.life * 2.5);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

export function drawCombo(
  ctx: Ctx,
  width: number,
  combo: number,
  mult: number,
  timeLeft: number,
): void {
  if (combo < 2) return;
  ctx.save();
  ctx.textAlign = "right";
  ctx.fillStyle = mult >= 3 ? "#fbbf24" : "#e2e8f0";
  ctx.font = "700 15px system-ui, sans-serif";
  ctx.fillText(`KOMBO ${combo}`, width - 12, 26);
  ctx.font = "700 22px system-ui, sans-serif";
  ctx.fillText(`x${mult}`, width - 12, 48);
  ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
  ctx.fillRect(width - 72, 54, 60, 3);
  ctx.fillStyle = mult >= 3 ? "#fbbf24" : "#67e8f9";
  ctx.fillRect(width - 72, 54, 60 * Math.max(0, Math.min(1, timeLeft)), 3);
  ctx.restore();
}

export function drawPowerUp(ctx: Ctx, p: PowerUp, t: number): void {
  const pulse = p.r + Math.sin(t * 6 + p.phase) * 2;
  ctx.save();
  ctx.shadowColor = "#bef264";
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#65a30d";
  ctx.strokeStyle = "#d9f99d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(p.x - 4, p.y);
  ctx.lineTo(p.x + 4, p.y);
  ctx.moveTo(p.x, p.y - 4);
  ctx.lineTo(p.x, p.y + 4);
  ctx.stroke();
  ctx.restore();
}

export function drawParticles(ctx: Ctx, ps: Particle[]): void {
  for (const p of ps) {
    ctx.globalAlpha = Math.max(p.life * 1.6, 0);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 2, 2);
  }
  ctx.globalAlpha = 1;
}
// ---------- Boss: Kraken Kosmik ----------
// Warna berubah tiap fase (ungu, oranye, merah). Mata menyala terang sesaat
// sebelum menembak, jadi pemain bisa membaca serangannya.
export function drawBoss(ctx: Ctx, b: Boss, t: number): void {
  const hit = b.flash > 0;
  const col = b.phase === 1 ? "#a78bfa" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  const dark = b.phase === 1 ? "#3b0764" : b.phase === 2 ? "#7c2d12" : "#7f1d1d";
  const r = b.r;
  const charge = b.fireCd > 0 && b.fireCd < 0.5 ? 1 - b.fireCd / 0.5 : 0;

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.shadowColor = col;
  ctx.shadowBlur = 22;

  // tentakel
  ctx.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const sx = (i - 3.5) * r * 0.26;
    const sway = Math.sin(t * 2.4 + i * 0.8) * 10;
    ctx.strokeStyle = hit ? "#ffffff" : col;
    ctx.lineWidth = 6 - Math.abs(i - 3.5) * 0.45;
    ctx.beginPath();
    ctx.moveTo(sx, r * 0.35);
    ctx.quadraticCurveTo(sx + sway, r * 1.1, sx - sway * 0.6, r * 1.7);
    ctx.stroke();
  }

  // duri mahkota
  ctx.fillStyle = hit ? "#ffffff" : col;
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + 0.35 + (i / 4) * (Math.PI - 0.7);
    const bx = Math.cos(a) * r * 0.95;
    const by = Math.sin(a) * r * 0.95;
    ctx.beginPath();
    ctx.moveTo(bx - Math.cos(a + 1.57) * 5, by - Math.sin(a + 1.57) * 5);
    ctx.lineTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3);
    ctx.lineTo(bx + Math.cos(a + 1.57) * 5, by + Math.sin(a + 1.57) * 5);
    ctx.closePath();
    ctx.fill();
  }

  // kubah
  ctx.fillStyle = hit ? "#ffffff" : dark;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0);
  ctx.quadraticCurveTo(0, r * 0.7, -r, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // bintik cahaya di kubah
  ctx.shadowBlur = 0;
  ctx.fillStyle = col;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + 0.5 + i * 0.44;
    const pr = r * (0.55 + (i % 2) * 0.2);
    ctx.globalAlpha = 0.35 + Math.sin(t * 3 + i) * 0.2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * pr, Math.sin(a) * pr - r * 0.05, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // mata
  ctx.shadowColor = "#fef08a";
  ctx.shadowBlur = 8 + charge * 22;
  ctx.fillStyle = charge > 0 ? "#fffbeb" : "#fde047";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.38, -r * 0.1, r * (0.14 + charge * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawBossBar(ctx: Ctx, b: Boss): void {
  const x = 96;
  const y = 20;
  const w = 156;
  const h = 8;
  const ratio = Math.max(0, b.hp / b.maxHp);
  const col = b.phase === 1 ? "#a78bfa" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "700 10px system-ui, sans-serif";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("KRAKEN KOSMIK", x + w / 2, y - 5);
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w * ratio, h);
  ctx.strokeStyle = "rgba(226, 232, 240, 0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
  ctx.restore();
}

// ---------- Banner peringatan / pengumuman ----------
export function drawBanner(ctx: Ctx, w: number, h: number, bn: Banner): void {
  const p = 1 - bn.life / bn.total;
  const a = Math.min(p * 6, 1) * Math.min(bn.life * 3, 1);
  if (a <= 0) return;
  const pulse = bn.color === "#f43f5e" ? 0.75 + Math.sin(p * 40) * 0.25 : 1;
  ctx.save();
  ctx.globalAlpha = a * pulse;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.font = "800 28px system-ui, sans-serif";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(15, 23, 42, 0.9)";
  ctx.strokeText(bn.text, w / 2, h * 0.32);
  ctx.fillStyle = bn.color;
  ctx.fillText(bn.text, w / 2, h * 0.32);
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.lineWidth = 4;
  ctx.strokeText(bn.sub, w / 2, h * 0.32 + 24);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(bn.sub, w / 2, h * 0.32 + 24);
  ctx.restore();
}

// ---------- Penanda level dan senjata ----------
export function drawLevelBar(ctx: Ctx, w: number, ratio: number, color: string): void {
  ctx.save();
  ctx.fillStyle = "rgba(148, 163, 184, 0.18)";
  ctx.fillRect(0, 0, w, 3);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w * Math.max(0, Math.min(1, ratio)), 3);
  ctx.restore();
}

export function drawWeaponPips(ctx: Ctx, h: number, weapon: number): void {
  ctx.save();
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.fillStyle = "rgba(148, 163, 184, 0.8)";
  ctx.fillText("Senjata", 12, h - 24);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < weapon ? levelColor(weapon) : "rgba(148, 163, 184, 0.25)";
    ctx.fillRect(12 + i * 13, h - 18, 10, 4);
  }
  ctx.restore();
}

// ---------- Tombol di layar: pause dan suara ----------
export const PAUSE_BTN = { x: 10, y: 10, w: 36, h: 36 };
export const SOUND_BTN = { x: 52, y: 10, w: 36, h: 36 };

function btnBase(ctx: Ctx, r: { x: number; y: number; w: number; h: number }): void {
  ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
  ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 10);
  ctx.fill();
  ctx.stroke();
}

export function drawHudButtons(ctx: Ctx, soundOn: boolean): void {
  ctx.save();

  // pause
  btnBase(ctx, PAUSE_BTN);
  ctx.fillStyle = "#e2e8f0";
  const px = PAUSE_BTN.x + PAUSE_BTN.w / 2;
  const py = PAUSE_BTN.y + PAUSE_BTN.h / 2;
  ctx.fillRect(px - 6, py - 7, 4, 14);
  ctx.fillRect(px + 2, py - 7, 4, 14);

  // suara
  btnBase(ctx, SOUND_BTN);
  const sx = SOUND_BTN.x + SOUND_BTN.w / 2;
  const sy = SOUND_BTN.y + SOUND_BTN.h / 2;
  ctx.translate(sx - 2, sy);
  ctx.fillStyle = soundOn ? "#e2e8f0" : "#94a3b8";
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-7, -3);
  ctx.lineTo(-3, -3);
  ctx.lineTo(2, -7);
  ctx.lineTo(2, 7);
  ctx.lineTo(-3, 3);
  ctx.lineTo(-7, 3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  if (soundOn) {
    ctx.arc(2, 0, 5, -0.9, 0.9);
    ctx.moveTo(2 + Math.cos(-0.9) * 9, Math.sin(-0.9) * 9);
    ctx.arc(2, 0, 9, -0.9, 0.9);
  } else {
    ctx.moveTo(6, -4);
    ctx.lineTo(12, 4);
    ctx.moveTo(12, -4);
    ctx.lineTo(6, 4);
  }
  ctx.stroke();
  ctx.restore();
}
