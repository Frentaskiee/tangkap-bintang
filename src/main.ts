import { fetchScores, submitScore } from "./api.js";
import {
  drawBullet,
  drawEnemy,
  drawParticles,
  drawPlayer,
  drawPowerUp,
  drawStars,
  levelColor,
} from "./draw.js";
import type {
  Bullet,
  Enemy,
  Particle,
  PowerUp,
  ScoreRow,
  Star,
  WasmApi,
} from "./types.js";

const W = 360;
const H = 560;
const MAX_LIVES = 3;
const MAX_LEVEL = 4;
const BEST_KEY = "kolibri-kosmik-best";

type GameState = "ready" | "playing" | "paused" | "over";

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemen #${id} tidak ada`);
  return node as T;
}

async function loadWasm(): Promise<WasmApi> {
  const url = "../pkg/game_core.js";
  const mod = (await import(url)) as WasmApi;
  await mod.default();
  return mod;
}

function enemyColor(kind: number): string {
  if (kind === 2) return "#fbbf24";
  if (kind === 1) return "#f472b6";
  return "#a78bfa";
}

async function main(): Promise<void> {
  const wasm = await loadWasm();
  const rng = new wasm.Rng(Date.now() >>> 0);

  // ---------- Canvas ----------
  const canvas = el<HTMLCanvasElement>("game");
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) throw new Error("Canvas tidak didukung");
  const ctx: CanvasRenderingContext2D = maybeCtx;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  // ---------- Elemen UI ----------
  const $score = el("score");
  const $best = el("best");
  const $lives = el("lives");
  const $level = el("level");
  const $overlay = el("overlay");
  const $title = el("ov-title");
  const $text = el("ov-text");
  const $btn = el("ov-btn");
  const $form = el<HTMLFormElement>("score-form");
  const $name = el<HTMLInputElement>("name");
  const $board = el("board");

  // ---------- State ----------
  let best = 0;
  try {
    best = parseInt(localStorage.getItem(BEST_KEY) ?? "0", 10) || 0;
  } catch {
    /* localStorage diblok, abaikan */
  }
  $best.textContent = String(best);

  let state: GameState = "ready";
  let score = 0;
  let lives = MAX_LIVES;
  let level = 1;
  let enemies: Enemy[] = [];
  let bullets: Bullet[] = [];
  let powerups: PowerUp[] = [];
  let particles: Particle[] = [];
  let spawnTimer = 0;
  let fireTimer = 0;
  let invuln = 0;
  let elapsed = 0;
  let last = 0;
  let submitted = false;

  const player = { x: W / 2, y: H - 70, r: 11 };
  const keys = { left: false, right: false };

  const stars: Star[] = [];
  for (let i = 0; i < 60; i++) {
    stars.push({
      x: rng.next_f32() * W,
      y: rng.next_f32() * H,
      speed: 20 + rng.next_f32() * 90,
      size: 0.6 + rng.next_f32() * 1.6,
    });
  }

  // ---------- Helper UI ----------
  function updateHud(): void {
    $score.textContent = String(score);
    $lives.textContent =
      "❤".repeat(Math.max(0, lives)) + "♡".repeat(Math.max(0, MAX_LIVES - lives));
    $level.textContent = String(level);
  }

  function renderBoard(rows: ScoreRow[]): void {
    $board.innerHTML = "";
    if (rows.length === 0) {
      const li = document.createElement("li");
      li.textContent = "Belum ada skor";
      $board.appendChild(li);
      return;
    }
    for (const row of rows) {
      const li = document.createElement("li");
      li.textContent = `${row.name} — ${row.score}`;
      $board.appendChild(li);
    }
  }

  async function refreshBoard(): Promise<void> {
    renderBoard(await fetchScores());
  }

  // ---------- Alur game ----------
  function reset(): void {
    score = 0;
    lives = MAX_LIVES;
    level = 1;
    enemies = [];
    bullets = [];
    powerups = [];
    particles = [];
    spawnTimer = 0.8;
    fireTimer = 0;
    invuln = 1;
    elapsed = 0;
    player.x = W / 2;
    updateHud();
  }

  function start(): void {
    reset();
    state = "playing";
    $overlay.classList.add("hidden");
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function pause(): void {
    if (state !== "playing") return;
    state = "paused";
    $title.textContent = "Dijeda";
    $text.textContent = "Lanjut main?";
    $btn.textContent = "Lanjut";
    $form.classList.add("hidden");
    $overlay.classList.remove("hidden");
  }

  function resume(): void {
    state = "playing";
    $overlay.classList.add("hidden");
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function onPrimary(): void {
    if (state === "playing") return;
    if (state === "paused") resume();
    else start();
  }

  function endGame(): void {
    state = "over";
    if (score > best) {
      best = score;
      $best.textContent = String(best);
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch {
        /* abaikan */
      }
    }
    submitted = false;
    $title.textContent = "Game Over";
    $text.textContent = `Skor lu: ${score} · Rekor: ${best}`;
    $btn.textContent = "Main lagi";
    $form.classList.toggle("hidden", score === 0);
    $overlay.classList.remove("hidden");
    void refreshBoard();
  }

  // ---------- Aksi dalam game ----------
  function burst(x: number, y: number, color: string, count = 10): void {
    for (let i = 0; i < count; i++) {
      const a = rng.next_f32() * Math.PI * 2;
      const s = 40 + rng.next_f32() * 140;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.5,
        color,
      });
    }
  }

  function shoot(): void {
    const dmg = wasm.bullet_damage(level);
    const r = level >= 4 ? 5 : 3.5;
    const make = (dx: number, vx: number): void => {
      bullets.push({ x: player.x + dx, y: player.y - 26, vx, vy: -520, r, dmg, level });
    };
    if (level === 1) {
      make(0, 0);
    } else if (level === 2) {
      make(-8, 0);
      make(8, 0);
    } else {
      make(0, 0);
      make(-8, -90);
      make(8, 90);
    }
  }

  function spawnEnemy(): void {
    const kind = wasm.enemy_kind(score, rng.next_f32());
    const r = kind === 2 ? 24 : kind === 1 ? 16 : 13;
    const hp = wasm.enemy_hp(kind);
    const margin = r + 10;
    const baseX = margin + rng.next_f32() * (W - margin * 2);
    const speedMul = kind === 2 ? 0.5 : kind === 1 ? 0.8 : 1;
    enemies.push({
      kind,
      x: baseX,
      y: -r,
      baseX,
      r,
      vy: wasm.enemy_speed(score) * speedMul * (0.9 + rng.next_f32() * 0.2),
      hp,
      maxHp: hp,
      phase: rng.next_f32() * Math.PI * 2,
      flash: 0,
    });
  }

  function dropPowerUp(e: Enemy): void {
    const chance = e.kind === 2 ? 1 : 0.12;
    if (rng.next_f32() < chance) {
      powerups.push({
        x: e.x,
        y: e.y,
        r: 9,
        vy: 80,
        phase: rng.next_f32() * Math.PI * 2,
      });
    }
  }

  function hurtPlayer(): void {
    lives--;
    level = Math.max(1, level - 1);
    invuln = 1.6;
    burst(player.x, player.y, "#f43f5e", 18);
    updateHud();
    if (lives <= 0) endGame();
  }

  // ---------- Update ----------
  function update(dt: number): void {
    elapsed += dt;
    invuln = Math.max(0, invuln - dt);

    // gerak pesawat (keyboard)
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    player.x += dir * 340 * dt;
    player.x = Math.max(30, Math.min(W - 30, player.x));

    // bintang latar
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > H) {
        s.y = -4;
        s.x = rng.next_f32() * W;
      }
    }

    // tembak otomatis
    fireTimer -= dt;
    if (fireTimer <= 0) {
      shoot();
      fireTimer = wasm.fire_interval(level);
    }

    // munculin musuh
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnEnemy();
      spawnTimer = wasm.spawn_interval(score);
    }

    // gerak peluru
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -30 || b.x < -20 || b.x > W + 20) bullets.splice(i, 1);
    }

    // gerak musuh
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.y += e.vy * dt;
      e.flash = Math.max(0, e.flash - dt);
      if (e.kind === 1) {
        e.x = e.baseX + Math.sin(elapsed * 2.2 + e.phase) * 50;
        e.x = Math.max(e.r, Math.min(W - e.r, e.x));
      }
      if (e.y - e.r * 2 > H) enemies.splice(i, 1);
    }

    // peluru kena musuh
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (!wasm.circles_hit(b.x, b.y, b.r, e.x, e.y, e.r)) continue;

        e.hp -= b.dmg;
        e.flash = 0.08;
        bullets.splice(i, 1);

        if (e.hp <= 0) {
          score += wasm.enemy_points(e.kind);
          burst(e.x, e.y, enemyColor(e.kind), e.kind === 2 ? 28 : 12);
          dropPowerUp(e);
          enemies.splice(j, 1);
          updateHud();
        }
        break;
      }
    }

    // musuh nabrak pesawat
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (invuln > 0) break;
      if (wasm.circles_hit(player.x, player.y, player.r, e.x, e.y, e.r * 0.8)) {
        burst(e.x, e.y, enemyColor(e.kind), 14);
        enemies.splice(i, 1);
        hurtPlayer();
        if (lives <= 0) return;
      }
    }

    // power-up
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.vy * dt;
      if (wasm.circles_hit(player.x, player.y, player.r + 8, p.x, p.y, p.r)) {
        if (level < MAX_LEVEL) level++;
        else score += 25;
        burst(p.x, p.y, levelColor(level), 14);
        powerups.splice(i, 1);
        updateHud();
      } else if (p.y - p.r > H) {
        powerups.splice(i, 1);
      }
    }

    // partikel
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  // ---------- Gambar ----------
  function draw(): void {
    ctx.clearRect(0, 0, W, H);
    drawStars(ctx, stars);
    for (const p of powerups) drawPowerUp(ctx, p, elapsed);
    for (const e of enemies) drawEnemy(ctx, e, elapsed);
    for (const b of bullets) drawBullet(ctx, b);
    const ghost = invuln > 0 && Math.floor(elapsed * 16) % 2 === 0;
    drawPlayer(ctx, player.x, player.y, elapsed, level, ghost);
    drawParticles(ctx, particles);
  }

  function loop(now: number): void {
    if (state !== "playing") return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    draw();
    if (state === "playing") requestAnimationFrame(loop);
  }

  // ---------- Input ----------
  function pointerToX(e: PointerEvent): number {
    const r = canvas.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * W;
  }

  let dragging = false;
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    if (state === "playing") player.x = pointerToX(e);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (state !== "playing") return;
    if (dragging || e.pointerType === "mouse") player.x = pointerToX(e);
  });
  canvas.addEventListener("pointerup", () => {
    dragging = false;
  });
  canvas.addEventListener("pointercancel", () => {
    dragging = false;
  });

  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = true;
    if ((e.key === " " || e.key === "Enter") && state !== "playing") {
      e.preventDefault();
      onPrimary();
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });

  $btn.addEventListener("click", onPrimary);

  $form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitted) return;
    const name = $name.value.trim();
    if (!name) return;

    submitted = true;
    const ok = await submitScore(name, score);
    if (ok) {
      $text.textContent = "Skor terkirim!";
      $form.classList.add("hidden");
    } else {
      $text.textContent = "Gagal kirim skor, coba lagi.";
      submitted = false;
    }
    await refreshBoard();
  });

  // ---------- Mulai ----------
  reset();
  draw();
  void refreshBoard();
}

main().catch((err) => {
  console.error(err);
  const msg = document.getElementById("ov-text");
  if (msg) msg.textContent = "Gagal memuat game. Cek console browser.";
});