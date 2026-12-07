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
import { BOSSES } from "./levels.js";

type Ctx = CanvasRenderingContext2D;

export const LEVEL_COLORS = ["#22d3ee", "#a3e635", "#fbbf24", "#e879f9"];

export function levelColor(level: number): string {
  const i = Math.min(Math.max(level, 1), 4) - 1;
  return LEVEL_COLORS[i] ?? "#22d3ee";
}

// ---------- Latar ----------
// Laut dalam: gradasi biru-hijau, berkas cahaya dari permukaan, dan bayangan
// gelap di bawah. Semua redup supaya peluru (terang) tetap paling jelas.
let nebula: HTMLCanvasElement | null = null;

export function drawBackground(ctx: Ctx, w: number, h: number): void {
  if (!nebula) {
    nebula = document.createElement("canvas");
    nebula.width = w;
    nebula.height = h;
    const n = nebula.getContext("2d");
    if (n) {
      const sea = n.createLinearGradient(0, 0, 0, h);
      sea.addColorStop(0, "#0b5d7a");
      sea.addColorStop(0.35, "#073d5c");
      sea.addColorStop(1, "#020f1c");
      n.fillStyle = sea;
      n.fillRect(0, 0, w, h);

      // berkas cahaya miring dari permukaan
      const rays: [number, number, number][] = [
        [40, 70, 0.07],
        [150, 50, 0.05],
        [250, 90, 0.06],
        [330, 40, 0.04],
      ];
      for (const [x, wd, a] of rays) {
        const g = n.createLinearGradient(0, 0, 0, h * 0.8);
        g.addColorStop(0, `rgba(165, 243, 252, ${a})`);
        g.addColorStop(1, "rgba(165, 243, 252, 0)");
        n.fillStyle = g;
        n.beginPath();
        n.moveTo(x, 0);
        n.lineTo(x + wd, 0);
        n.lineTo(x + wd - 90, h * 0.8);
        n.lineTo(x - 90, h * 0.8);
        n.closePath();
        n.fill();
      }

      const blobs: [number, number, number, string][] = [
        [80, 200, 220, "rgba(20, 184, 166, 0.10)"],
        [300, 420, 240, "rgba(14, 116, 144, 0.14)"],
        [170, 560, 200, "rgba(2, 6, 23, 0.35)"],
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

// Partikel laut (marine snow): bulatan pucat yang pelan-pelan tenggelam.
export function drawStars(ctx: Ctx, stars: Star[]): void {
  for (const s of stars) {
    const a = 0.08 + Math.min(s.speed / 80, 1) * 0.22;
    ctx.fillStyle = `rgba(186, 230, 253, ${a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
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

// Teri: ikan kecil bergerombol. Menghadap ke bawah, ekor bergoyang.
function drawSerpihan(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const wag = Math.sin(t * 12 + e.phase) * r * 0.3;
  ctx.shadowColor = "#a78bfa";
  ctx.shadowBlur = 8;
  ctx.fillStyle = hit ? "#ffffff" : "#6d28d9";
  ctx.strokeStyle = "#c4b5fd";
  ctx.lineWidth = 1.8;
  // ekor
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.6);
  ctx.lineTo(wag - r * 0.7, -r * 1.5);
  ctx.lineTo(wag + r * 0.7, -r * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // badan
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.62, r * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  // sirip samping dan garis sisik
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.4);
  ctx.lineTo(-r * 0.3, r * 0.5);
  ctx.moveTo(r * 0.3, -r * 0.4);
  ctx.lineTo(r * 0.3, r * 0.5);
  ctx.stroke();
  ctx.fillStyle = "#fef08a";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.28, r * 0.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }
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
  else drawBubble(ctx, b);
}

// Gelembung (Kolibri): bola bening berkilap, ekornya gelembung kecil.
function drawBubble(ctx: Ctx, b: Bullet): void {
  const c = levelColor(b.level);
  const r = b.r * 1.5;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.vx, -b.vy));

  // gelembung kecil yang tertinggal di belakang
  ctx.fillStyle = "rgba(207, 250, 254, 0.45)";
  for (let i = 1; i <= 2 + (b.level >= 3 ? 1 : 0); i++) {
    ctx.beginPath();
    ctx.arc(Math.sin(b.age * 20 + i * 2) * 1.5, r + i * 7, Math.max(1, r * (0.45 - i * 0.1)), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowColor = c;
  ctx.shadowBlur = 8 + b.level * 2;
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  g.addColorStop(0.45, "rgba(207, 250, 254, 0.45)");
  g.addColorStop(1, "rgba(34, 211, 238, 0.2)");
  ctx.fillStyle = g;
  ctx.strokeStyle = c;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, Math.PI * 1.1, Math.PI * 1.55);
  ctx.stroke();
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

// Gelembung besar (Paus): bening dengan inti hangat. Yang bisa menembus
// punya cincin luar yang berputar.
function drawPlasma(ctx: Ctx, b: Bullet, t: number): void {
  const r = b.r;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.shadowColor = b.accent;
  ctx.shadowBlur = 14;
  const g = ctx.createRadialGradient(-r * 0.4, -r * 0.4, 1, 0, 0, r * 1.5);
  g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  g.addColorStop(0.35, "rgba(254, 215, 170, 0.5)");
  g.addColorStop(0.8, "rgba(251, 146, 60, 0.35)");
  g.addColorStop(1, "rgba(251, 146, 60, 0.85)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 237, 213, 0.9)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(t * 5);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.0, Math.PI * 1.1, Math.PI * 1.7);
  ctx.stroke();
  if (b.pierce > 0) {
    ctx.rotate(-t * 11);
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// Torpedo (Siluman): badan logam dengan baling-baling dan jejak gelembung.
function drawMissile(ctx: Ctx, b: Bullet): void {
  const r = b.r;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.vx, -b.vy));

  ctx.fillStyle = "rgba(207, 250, 254, 0.5)";
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(Math.sin(b.age * 25 + i * 1.7) * 2, r * 2 + i * 6, Math.max(0.8, 2.6 - i * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowColor = b.accent;
  ctx.shadowBlur = 10;
  const g = ctx.createLinearGradient(-r, 0, r, 0);
  g.addColorStop(0, "#6b7280");
  g.addColorStop(0.5, "#e5e7eb");
  g.addColorStop(1, "#6b7280");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -r * 3.4);
  ctx.quadraticCurveTo(r * 1.1, -r * 2.2, r * 1.0, -r * 0.4);
  ctx.lineTo(r * 1.0, r * 1.8);
  ctx.lineTo(-r * 1.0, r * 1.8);
  ctx.lineTo(-r * 1.0, -r * 0.4);
  ctx.quadraticCurveTo(-r * 1.1, -r * 2.2, 0, -r * 3.4);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = b.accent;
  ctx.fillRect(-r * 1.0, -r * 0.9, r * 2, r * 0.7);
  // sirip ekor dan baling-baling
  ctx.beginPath();
  ctx.moveTo(-r * 1.0, r * 1.0);
  ctx.lineTo(-r * 2.1, r * 2.3);
  ctx.lineTo(-r * 1.0, r * 1.8);
  ctx.moveTo(r * 1.0, r * 1.0);
  ctx.lineTo(r * 2.1, r * 2.3);
  ctx.lineTo(r * 1.0, r * 1.8);
  ctx.fill();
  ctx.strokeStyle = "#f5f3ff";
  ctx.lineWidth = 1.2;
  const sp = Math.sin(b.age * 40) * r * 1.2;
  ctx.beginPath();
  ctx.moveTo(-sp, r * 1.9);
  ctx.lineTo(sp, r * 1.9);
  ctx.stroke();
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
// ---------- Bos ----------
// Warna berubah tiap fase. Bagian yang menyerang menyala terang sesaat sebelum
// menembak, jadi pemain bisa membaca serangannya.
export function drawBoss(ctx: Ctx, b: Boss, t: number): void {
  if (b.kind === 0) drawBossFish(ctx, b, t);
  else if (b.kind === 1) drawBossMarlin(ctx, b, t);
  else drawKraken(ctx, b, t);
}

// Anomali Ikan: ikan raksasa bermutasi dengan bintik cahaya, mata tak sama,
// dan mulut bergigi. Menyambar ke bawah saat mulutnya berkedip.
function drawBossFish(ctx: Ctx, b: Boss, t: number): void {
  const hit = b.flash > 0;
  const col = b.phase === 1 ? "#2dd4bf" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  const dark = b.phase === 1 ? "#042f2e" : b.phase === 2 ? "#431407" : "#450a0a";
  const r = b.r;
  const charge = b.fireCd > 0 && b.fireCd < 0.5 ? 1 - b.fireCd / 0.5 : 0;
  const warn = b.mode === 1 ? (Math.sin(t * 36) > 0 ? 1 : 0.2) : 0;

  ctx.save();
  ctx.translate(b.x, b.y);

  if (b.mode === 2) {
    const tg = ctx.createLinearGradient(0, 0, 0, -r * 3);
    tg.addColorStop(0, "rgba(94, 234, 212, 0.45)");
    tg.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = tg;
    ctx.fillRect(-r * 0.8, -r * 3, r * 1.6, r * 3);
  }

  ctx.shadowColor = col;
  ctx.shadowBlur = 22;

  // ekor besar di atas
  const wag = Math.sin(t * 4) * r * 0.25;
  ctx.fillStyle = hit ? "#ffffff" : dark;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.8);
  ctx.lineTo(wag - r * 1.0, -r * 1.9);
  ctx.lineTo(wag, -r * 1.55);
  ctx.lineTo(wag + r * 1.0, -r * 1.9);
  ctx.lineTo(r * 0.3, -r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // sirip samping bergerigi
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.9, -r * 0.5);
    ctx.lineTo(side * r * 1.7, -r * 0.1 + Math.sin(t * 3 + side) * 5);
    ctx.lineTo(side * r * 1.35, r * 0.15);
    ctx.lineTo(side * r * 1.8, r * 0.5);
    ctx.lineTo(side * r * 0.95, r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // badan
  ctx.fillStyle = hit ? "#ffffff" : dark;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.05, r * 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // bintik anomali yang berdenyut
  ctx.shadowBlur = 0;
  const spots: [number, number, number][] = [
    [-0.5, -0.5, 6],
    [0.45, -0.35, 8],
    [-0.15, -0.9, 5],
    [0.6, 0.1, 5],
    [-0.65, 0.05, 7],
  ];
  spots.forEach(([sx, sy, sr], i) => {
    ctx.globalAlpha = 0.35 + Math.sin(t * 3 + i * 1.3) * 0.25;
    ctx.fillStyle = i % 2 ? "#a3e635" : col;
    ctx.beginPath();
    ctx.arc(sx * r, sy * r, sr, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // mulut bergigi di bawah
  const open = 0.15 + Math.max(charge, warn) * 0.35;
  ctx.fillStyle = `rgba(254, 240, 138, ${0.15 + Math.max(charge, warn) * 0.8})`;
  ctx.shadowColor = "#fde047";
  ctx.shadowBlur = Math.max(charge, warn) * 24;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.82, r * 0.62, r * open + 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fefce8";
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * r * 0.17 - 4, r * 0.7);
    ctx.lineTo(i * r * 0.17, r * 0.7 + 9 + (i % 2 ? 3 : 0));
    ctx.lineTo(i * r * 0.17 + 4, r * 0.7);
    ctx.fill();
  }

  // mata tak sama besar
  ctx.fillStyle = "#fef9c3";
  ctx.beginPath();
  ctx.arc(-r * 0.4, r * 0.18, r * 0.2, 0, Math.PI * 2);
  ctx.arc(r * 0.42, r * 0.22, r * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(-r * 0.42, r * 0.04, 3, r * 0.28);
  ctx.fillRect(r * 0.4, r * 0.12, 2.4, r * 0.2);
  ctx.restore();
}

// Anomali Marlin: ikan pedang raksasa. Pedang di bawah menyala sebelum menusuk.
function drawBossMarlin(ctx: Ctx, b: Boss, t: number): void {
  const hit = b.flash > 0;
  const col = b.phase === 1 ? "#60a5fa" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  const dark = b.phase === 1 ? "#172554" : b.phase === 2 ? "#431407" : "#450a0a";
  const r = b.r;
  const warn = b.mode === 1 ? (Math.sin(t * 40) > 0 ? 1 : 0.25) : 0;
  const swordLen = r * 1.7;

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.shadowColor = col;
  ctx.shadowBlur = 20;

  if (b.mode === 2) {
    const tg = ctx.createLinearGradient(0, 0, 0, -r * 4);
    tg.addColorStop(0, "rgba(147, 197, 253, 0.5)");
    tg.addColorStop(1, "rgba(147, 197, 253, 0)");
    ctx.fillStyle = tg;
    ctx.fillRect(-r * 0.6, -r * 4, r * 1.2, r * 4);
  }

  // ekor bercabang di atas
  const wag = Math.sin(t * 5) * r * 0.2;
  ctx.fillStyle = hit ? "#ffffff" : dark;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.15, -r * 1.3);
  ctx.lineTo(wag - r * 0.95, -r * 2.1);
  ctx.lineTo(wag - r * 0.25, -r * 1.7);
  ctx.lineTo(wag, -r * 1.95);
  ctx.lineTo(wag + r * 0.25, -r * 1.7);
  ctx.lineTo(wag + r * 0.95, -r * 2.1);
  ctx.lineTo(r * 0.15, -r * 1.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // sirip dada menyapu ke belakang
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.35, r * 0.2);
    ctx.lineTo(side * r * 1.5, -r * 0.55 + Math.sin(t * 6 + side) * 4);
    ctx.lineTo(side * r * 0.5, -r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // pedang
  const sg = ctx.createLinearGradient(0, r * 0.9, 0, r * 0.9 + swordLen);
  sg.addColorStop(0, hit ? "#ffffff" : "#e2e8f0");
  sg.addColorStop(1, warn > 0 ? "#ffffff" : col);
  ctx.fillStyle = sg;
  ctx.shadowBlur = 10 + warn * 26;
  ctx.shadowColor = warn > 0 ? "#fef08a" : col;
  ctx.beginPath();
  ctx.moveTo(-r * 0.14, r * 0.85);
  ctx.lineTo(0, r * 0.9 + swordLen);
  ctx.lineTo(r * 0.14, r * 0.85);
  ctx.closePath();
  ctx.fill();

  // badan memanjang
  ctx.shadowColor = col;
  ctx.shadowBlur = 20;
  const bg = ctx.createLinearGradient(-r * 0.7, 0, r * 0.7, 0);
  bg.addColorStop(0, dark);
  bg.addColorStop(0.5, hit ? "#ffffff" : col);
  bg.addColorStop(1, dark);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.1, r * 0.7, r * 1.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // garis belang
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const y = -r * 0.9 + i * r * 0.4;
    const w = r * 0.6 * Math.sqrt(Math.max(0, 1 - ((y + r * 0.1) / (r * 1.35)) ** 2));
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // mata
  ctx.fillStyle = warn > 0 ? "#fef08a" : "#fde047";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.4, r * 0.7, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- Boss: Kraken Kosmik ----------
// Warna berubah tiap fase (ungu, oranye, merah). Mata menyala terang sesaat
// sebelum menembak, jadi pemain bisa membaca serangannya.
function drawKraken(ctx: Ctx, b: Boss, t: number): void {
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
  ctx.fillText(BOSSES[b.kind]?.name.toUpperCase() ?? "BOS", x + w / 2, y - 5);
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
