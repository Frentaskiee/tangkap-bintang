import { fetchScores, submitScore } from "./api.js";
import type { Item, ItemKind, Particle, ScoreRow, WasmApi } from "./types.js";

const W = 360;
const H = 560;
const MAX_LIVES = 3;
const BEST_KEY = "tangkap-bintang-best";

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

async function main(): Promise<void> {
  const wasm = await loadWasm();
  const rng = new wasm.Rng(Date.now() >>> 0);

  // ---------- Canvas ----------
  const canvas = el<HTMLCanvasElement>("game");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  // ---------- Elemen UI ----------
  const $score = el("score");
  const $best = el("best");
  const $lives = el("lives");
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
  let items: Item[] = [];
  let particles: Particle[] = [];
  let spawnTimer = 0;
  let elapsed = 0;
  let last = 0;
  let submitted = false;

  const player = { x: W / 2, y: H - 46, w: 76, h: 30 };
  const keys = { left: false, right: false };

  // ---------- Helper UI ----------
  function updateHud(): void {
    $score.textContent = String(score);
    $lives.textContent = "❤".repeat(lives) + "♡".repeat(MAX_LIVES - lives);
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
    items = [];
    particles = [];
    spawnTimer = 0.5;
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

  // ---------- Spawn & efek ----------
  function spawn(): void {
    const roll = rng.next_f32();
    let kind: ItemKind = "star";
    if (roll < wasm.bomb_chance(score)) kind = "bomb";
    else if (roll > 0.95) kind = "gold";

    const r = 13;
    items.push({
      kind,
      x: r + rng.next_f32() * (W - r * 2),
      y: -r,
      r,
      vy: wasm.next_speed(score) * (0.85 + rng.next_f32() * 0.4),
      spin: rng.next_f32() * Math.PI,
    });
  }

  function burst(x: number, y: number, color: string): void {
    for (let i = 0; i < 10; i++) {
      const a = rng.next_f32() * Math.PI * 2;
      const s = 40 + rng.next_f32() * 120;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, color });
    }
  }

  // ---------- Update ----------
  function update(dt: number): void {
    elapsed += dt;

    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    player.x += dir * 360 * dt;
    player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x));

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawn();
      spawnTimer = Math.max(0.3, 0.85 - score * 0.008);
    }

    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.y += it.vy * dt;
      it.spin += dt * 3;

      const hit = wasm.collide(it.x, it.y, it.r, player.x, player.y, player.w, player.h);

      if (hit) {
        if (it.kind === "bomb") {
          lives--;
          burst(it.x, it.y, "#f43f5e");
        } else {
          score += it.kind === "gold" ? 5 : 1;
          burst(it.x, it.y, it.kind === "gold" ? "#fde047" : "#fbbf24");
        }
        items.splice(i, 1);
        updateHud();
        if (lives <= 0) {
          endGame();
          return;
        }
      } else if (it.y - it.r > H) {
        items.splice(i, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  // ---------- Gambar ----------
  function starPath(x: number, y: number, r: number, rot: number): void {
    ctx!.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = rot + (Math.PI / 5) * i - Math.PI / 2;
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad;
      if (i === 0) ctx!.moveTo(px, py);
      else ctx!.lineTo(px, py);
    }
    ctx!.closePath();
  }

  function draw(): void {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);

    // bintang latar
    ctx.fillStyle = "rgba(148,163,184,.35)";
    for (let i = 0; i < 30; i++) {
      const x = (i * 97) % W;
      const y = (i * 53 + elapsed * 8 * ((i % 3) + 1)) % H;
      ctx.fillRect(x, y, 2, 2);
    }

    for (const it of items) {
      if (it.kind === "bomb") {
        ctx.fillStyle = "#1f2937";
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = "#fb923c";
        ctx.beginPath();
        ctx.moveTo(it.x + it.r * 0.5, it.y - it.r * 0.8);
        ctx.lineTo(it.x + it.r * 0.9, it.y - it.r * 1.4);
        ctx.stroke();

        ctx.fillStyle = "#f43f5e";
        ctx.beginPath();
        ctx.arc(it.x + it.r * 0.9, it.y - it.r * 1.4, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = it.kind === "gold" ? "#fde047" : "#fbbf24";
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = it.kind === "gold" ? 16 : 8;
        starPath(it.x, it.y, it.r, it.spin * 0.3);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }

    for (const p of particles) {
      ctx.globalAlpha = Math.max(p.life * 2, 0);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 3, 3);
    }
    ctx.globalAlpha = 1;

    // keranjang
    const bx = player.x - player.w / 2;
    const by = player.y - player.h / 2;
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.roundRect(bx, by, player.w, player.h, 10);
    ctx.fill();
    ctx.fillStyle = "#0ea5e9";
    ctx.fillRect(bx + 6, by + 6, player.w - 12, 4);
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