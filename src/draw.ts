import type { Bullet, Enemy, Particle, PowerUp, Star } from "./types.js";

type Ctx = CanvasRenderingContext2D;

export const LEVEL_COLORS = ["#22d3ee", "#a3e635", "#fbbf24", "#e879f9"];

export function levelColor(level: number): string {
  const i = Math.min(Math.max(level, 1), 4) - 1;
  return LEVEL_COLORS[i] ?? "#22d3ee";
}

// ---------- Latar ----------
export function drawStars(ctx: Ctx, stars: Star[]): void {
  for (const s of stars) {
    ctx.fillStyle = `rgba(186, 230, 253, ${0.15 + s.size * 0.25})`;
    ctx.fillRect(s.x, s.y, s.size, s.size * (1 + s.speed / 90));
  }
}

// ---------- Pesawat: Kolibri ----------
export function drawPlayer(
  ctx: Ctx,
  x: number,
  y: number,
  t: number,
  level: number,
  ghost: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (ghost) ctx.globalAlpha = 0.4;

  const flap = Math.sin(t * 14) * 0.22;
  const core = levelColor(level);

  // api mesin
  const flame = 10 + Math.sin(t * 40) * 4;
  ctx.fillStyle = "#fbbf24";
  ctx.beginPath();
  ctx.moveTo(-4, 16);
  ctx.lineTo(0, 16 + flame);
  ctx.lineTo(4, 16);
  ctx.closePath();
  ctx.fill();

  // sayap kiri dan kanan
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.rotate(flap);
    ctx.fillStyle = "#0e7490";
    ctx.strokeStyle = "#67e8f9";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.quadraticCurveTo(22, -14, 30, 6);
    ctx.quadraticCurveTo(18, 2, 4, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // badan
  ctx.fillStyle = "#164e63";
  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.quadraticCurveTo(10, -6, 5, 12);
  ctx.lineTo(0, 18);
  ctx.lineTo(-5, 12);
  ctx.quadraticCurveTo(-10, -6, 0, -24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // paruh cahaya
  ctx.strokeStyle = "#e0f2fe";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(0, -32);
  ctx.stroke();

  // inti cahaya (warna ikut level senjata)
  const pulse = 3 + Math.sin(t * 6) * 0.8;
  ctx.fillStyle = core;
  ctx.shadowColor = core;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(0, -2, pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// ---------- Musuh ----------
export function drawEnemy(ctx: Ctx, e: Enemy, t: number): void {
  ctx.save();
  ctx.translate(e.x, e.y);
  const hit = e.flash > 0;
  if (e.kind === 2) drawNautilus(ctx, e, t, hit);
  else if (e.kind === 1) drawUbur(ctx, e, t, hit);
  else drawSerpihan(ctx, e, t, hit);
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
export function drawBullet(ctx: Ctx, b: Bullet): void {
  const c = levelColor(b.level);
  ctx.save();
  ctx.shadowColor = c;
  ctx.shadowBlur = 10;
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, b.r, b.r * 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, b.r * 0.4, b.r * 1.4, 0, 0, Math.PI * 2);
  ctx.fill();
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
    ctx.globalAlpha = Math.max(p.life * 2, 0);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 3, 3);
  }
  ctx.globalAlpha = 1;
}