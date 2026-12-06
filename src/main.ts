import { fetchScores, submitScore } from "./api.js";
import { Sfx } from "./audio.js";
import {
  PAUSE_BTN,
  SOUND_BTN,
  drawBackground,
  drawBanner,
  drawBoss,
  drawBossBar,
  drawBullet,
  drawCombo,
  drawEnemy,
  drawEnemyBullet,
  drawFloatTexts,
  drawHudButtons,
  drawLevelUp,
  drawParticles,
  drawPlayer,
  drawPowerUp,
  drawStars,
  levelColor,
} from "./draw.js";
import type {
  Banner,
  Boss,
  Bullet,
  Enemy,
  EnemyBullet,
  FloatText,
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
const NAME_KEY = "kolibri-kosmik-name";
const SOUND_KEY = "kolibri-kosmik-sound";
const COMBO_WINDOW = 3; // detik untuk menyambung kombo
const MAX_SHOOTERS = 2; // batas penembak yang tampil bersamaan
const MAX_EBULLETS = 160; // batas peluru musuh di layar
const PLAYER_MIN_Y = H * 0.45; // pesawat boleh naik sampai separuh layar
const PLAYER_MAX_Y = H - 36;
const TOUCH_SENS = 1.35; // geser jari sedikit, pesawat bergerak lebih jauh
const FIRST_BOSS_SCORE = 500;

type GameState = "ready" | "playing" | "paused" | "over";
type Mode = "ready" | "paused" | "over";
type Rect = { x: number; y: number; w: number; h: number };

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* localStorage diblok, abaikan */
    }
  },
};

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

function inRect(px: number, py: number, r: Rect, pad = 6): boolean {
  return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemen #${id} tidak ada`);
  return node as T;
}

// Elemen tambahan: kalau tidak ada di HTML, fiturnya dilewati, bukan error.
function opt<T extends HTMLElement = HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

async function loadWasm(): Promise<WasmApi> {
  const url = "../pkg/game_core.js";
  const mod = (await import(url)) as WasmApi;
  await mod.default();
  return mod;
}

function enemyColor(kind: number): string {
  if (kind === 3) return "#f87171";
  if (kind === 2) return "#fbbf24";
  if (kind === 1) return "#f472b6";
  return "#a78bfa";
}

// Pengali skor: x1 di awal, +1 tiap 5 kombo, maksimal x5.
function comboMultiplier(combo: number): number {
  return Math.min(1 + Math.floor(combo / 5), 5);
}

function vibrate(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* tidak didukung */
  }
}

async function main(): Promise<void> {
  // ---------- Elemen UI ----------
  const $score = el("score");
  const $best = el("best");
  const $lives = el("lives");
  const $level = el("level");
  const $overlay = el("overlay");
  const $title = el("ov-title");
  const $text = el("ov-text");
  const $btn = el<HTMLButtonElement>("ov-btn");
  const $form = el<HTMLFormElement>("score-form");
  const $name = el<HTMLInputElement>("name");
  const $board = el("board");
  const $sound = opt<HTMLButtonElement>("ov-sound");
  const $boardWrap = opt<HTMLDetailsElement>("board-wrap");

  // Tombol dikunci sampai game selesai dimuat, jadi tidak ada klik yang "hilang".
  $btn.disabled = true;
  $btn.textContent = "Memuat…";

  const wasm = await loadWasm();
  const rng = new wasm.Rng(Date.now() >>> 0);
  const sfx = new Sfx(store.get(SOUND_KEY) === "off");

  // ---------- Canvas ----------
  const canvas = el<HTMLCanvasElement>("game");
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) throw new Error("Canvas tidak didukung");
  const ctx: CanvasRenderingContext2D = maybeCtx;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  // ---------- State ----------
  let best = parseInt(store.get(BEST_KEY) ?? "0", 10) || 0;
  $best.textContent = String(best);
  $name.value = store.get(NAME_KEY) ?? "";

  let state: GameState = "ready";
  let score = 0;
  let lives = MAX_LIVES;
  let level = 1;
  let enemies: Enemy[] = [];
  let bullets: Bullet[] = [];
  let eBullets: EnemyBullet[] = [];
  let powerups: PowerUp[] = [];
  let particles: Particle[] = [];
  let floats: FloatText[] = [];
  let combo = 0;
  let comboTimer = 0;
  let spawnTimer = 0;
  let fireTimer = 0;
  let invuln = 0;
  let upFlash = 0; // sisa durasi efek naik level (detik)
  let shake = 0; // sisa getar layar (detik)
  let elapsed = 0;
  let last = performance.now();
  let submitted = false;

  let boss: Boss | null = null;
  let bossesDefeated = 0;
  let nextBossScore = FIRST_BOSS_SCORE;
  let bossWarn = 0; // hitung mundur peringatan sebelum boss muncul
  let banner: Banner | null = null;

  const player = { x: W / 2, y: H - 70, r: 11, tx: W / 2, ty: H - 70 };
  const keys = { left: false, right: false, up: false, down: false };

  // Bintang latar: titik kecil, makin lambat makin jauh dan makin redup.
  const stars: Star[] = [];
  for (let i = 0; i < 70; i++) {
    stars.push({
      x: rng.next_f32() * W,
      y: rng.next_f32() * H,
      speed: 14 + rng.next_f32() * 60,
      size: 0.7 + rng.next_f32() * 1.2,
    });
  }

  // ---------- Helper UI ----------
  function updateHud(): void {
    $score.textContent = String(score);
    $lives.textContent =
      "❤".repeat(Math.max(0, lives)) + "♡".repeat(Math.max(0, MAX_LIVES - lives));
    $level.textContent = String(level);
  }

  function setMode(mode: Mode): void {
    $overlay.dataset.mode = mode;
  }

  function syncSoundUi(): void {
    if ($sound) $sound.textContent = sfx.muted ? "🔇 Suara: mati" : "🔊 Suara: nyala";
  }

  function toggleSound(): void {
    sfx.unlock();
    sfx.setMuted(!sfx.muted);
    store.set(SOUND_KEY, sfx.muted ? "off" : "on");
    syncSoundUi();
    if (!sfx.muted) sfx.pickup();
  }

  function renderBoard(rows: ScoreRow[]): void {
    $board.innerHTML = "";
    if (rows.length === 0) {
      const li = document.createElement("li");
      li.textContent = "Belum ada skor. Jadilah yang pertama!";
      $board.appendChild(li);
      return;
    }
    const me = ($name.value || store.get(NAME_KEY) || "").trim().toLowerCase();
    for (const row of rows) {
      const li = document.createElement("li");
      li.textContent = `${row.name} — ${row.score}`;
      if (me && row.name.toLowerCase() === me) li.className = "me";
      $board.appendChild(li);
    }
  }

  async function refreshBoard(): Promise<void> {
    renderBoard(await fetchScores());
  }

  function showBanner(text: string, sub: string, color: string, life = 2.4): void {
    banner = { text, sub, life, total: life, color };
  }

  // ---------- Alur game ----------
  function reset(): void {
    score = 0;
    lives = MAX_LIVES;
    level = 1;
    enemies = [];
    bullets = [];
    eBullets = [];
    powerups = [];
    particles = [];
    floats = [];
    combo = 0;
    comboTimer = 0;
    boss = null;
    bossesDefeated = 0;
    nextBossScore = FIRST_BOSS_SCORE;
    bossWarn = 0;
    banner = null;
    spawnTimer = 0.8;
    fireTimer = 0;
    invuln = 1;
    upFlash = 0;
    shake = 0;
    elapsed = 0;
    player.x = player.tx = W / 2;
    player.y = player.ty = H - 70;
    sfx.setIntense(false);
    updateHud();
  }

  function start(): void {
    sfx.unlock();
    reset();
    state = "playing";
    $overlay.classList.add("hidden");
    sfx.start();
    sfx.startMusic();
  }

  function pause(): void {
    if (state !== "playing") return;
    state = "paused";
    keys.left = keys.right = keys.up = keys.down = false;
    sfx.stopMusic();
    sfx.pause();
    $title.textContent = "Dijeda";
    $text.textContent = "Santai dulu. Lanjut kapan aja, nggak ada yang ketinggalan.";
    $btn.textContent = "▶ Lanjut";
    $form.classList.add("hidden");
    setMode("paused");
    $overlay.classList.remove("hidden");
  }

  function resume(): void {
    state = "playing";
    invuln = Math.max(invuln, 1.2); // jeda napas sebelum musuh kembali berbahaya
    $overlay.classList.add("hidden");
    sfx.resume();
    sfx.startMusic();
  }

  function onPrimary(): void {
    if (state === "playing") return;
    if (state === "paused") resume();
    else start();
  }

  function endGame(): void {
    state = "over";
    sfx.stopMusic();
    sfx.over();
    if (score > best) {
      best = score;
      $best.textContent = String(best);
      store.set(BEST_KEY, String(best));
    }
    submitted = false;
    $title.textContent = "Game Over";
    $text.textContent =
      score > 0 && score >= best
        ? `Rekor baru: ${score}! 🎉`
        : `Skor lu: ${score} · Rekor: ${best}`;
    $btn.textContent = "Main lagi";
    $form.classList.toggle("hidden", score === 0);
    setMode("over");
    if ($boardWrap) $boardWrap.open = true;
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

  function popup(x: number, y: number, text: string, color: string): void {
    floats.push({ x, y, text, life: 0.9, color });
  }

  // Tambah skor dengan pengali kombo, lalu perpanjang kombo.
  function award(basePoints: number, x: number, y: number, color: string): void {
    const mult = comboMultiplier(combo);
    const gained = basePoints * mult;
    score += gained;
    combo++;
    comboTimer = COMBO_WINDOW;
    popup(x, y - 14, mult > 1 ? `+${gained} x${mult}` : `+${gained}`, color);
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
    sfx.shoot(level);
  }

  // Peluru musuh. angle diukur dari arah lurus ke bawah (0 = bawah).
  function spawnEBullet(x: number, y: number, angle: number, speed: number, r = 5): void {
    if (eBullets.length >= MAX_EBULLETS) return;
    eBullets.push({ x, y, vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed, r });
  }

  function aimAngle(sx: number, sy: number): number {
    return Math.atan2(player.x - sx, player.y - sy);
  }

  // ---------- Musuh biasa ----------
  function makeEnemy(kind: number, x: number, y: number, vy?: number, vx = 0): Enemy {
    const r = kind === 3 ? 15 : kind === 2 ? 24 : kind === 1 ? 16 : 13;
    const hp = wasm.enemy_hp(kind);
    const speedMul = kind === 3 ? 0.7 : kind === 2 ? 0.5 : kind === 1 ? 0.8 : 1;
    const e: Enemy = {
      kind,
      x,
      y,
      baseX: x,
      r,
      vy: vy ?? wasm.enemy_speed(score) * speedMul * (0.9 + rng.next_f32() * 0.2),
      vx,
      hp,
      maxHp: hp,
      phase: rng.next_f32() * Math.PI * 2,
      flash: 0,
      fireCd: 0.9,
      holdY: 70 + rng.next_f32() * 70,
      dwell: 6 + rng.next_f32() * 2,
    };
    enemies.push(e);
    return e;
  }

  function spawnEnemy(): void {
    let kind = wasm.enemy_kind(score, rng.next_f32());
    // jangan sampai layar penuh penembak
    if (kind === 3 && enemies.filter((en) => en.kind === 3).length >= MAX_SHOOTERS) {
      kind = 0;
    }
    const r = kind === 3 ? 15 : kind === 2 ? 24 : kind === 1 ? 16 : 13;
    const margin = r + 30;
    makeEnemy(kind, margin + rng.next_f32() * (W - margin * 2), -r);
  }

  // Formasi: sekelompok scout datang bersamaan dengan pola tertentu.
  function formationVy(): number {
    return wasm.enemy_speed(score) * 0.85;
  }

  function spawnV(): void {
    const cx = 100 + rng.next_f32() * (W - 200);
    const vy = formationVy();
    for (let i = -2; i <= 2; i++) makeEnemy(0, cx + i * 38, -13 - Math.abs(i) * 26, vy);
  }

  function spawnRow(): void {
    const vy = formationVy();
    const gap = Math.floor(rng.next_f32() * 6); // satu celah buat lewat
    for (let i = 0; i < 6; i++) {
      if (i === gap) continue;
      makeEnemy(0, 36 + i * ((W - 72) / 5), -13, vy);
    }
  }

  function spawnSnake(): void {
    const cx = 90 + rng.next_f32() * (W - 180);
    const vy = formationVy();
    for (let i = 0; i < 6; i++) makeEnemy(0, cx + Math.sin(i * 0.9) * 50, -13 - i * 34, vy);
  }

  function spawnSweep(): void {
    const fromLeft = rng.next_f32() < 0.5;
    const vy = wasm.enemy_speed(score) * 0.7;
    const vx = fromLeft ? 70 : -70;
    const x0 = fromLeft ? 30 : W - 30;
    for (let i = 0; i < 5; i++) makeEnemy(0, x0, -13 - i * 34, vy, vx);
  }

  function spawnWave(): void {
    const pFormation = score < 80 ? 0 : Math.min(0.25 + score * 0.0004, 0.5);
    if (rng.next_f32() < pFormation) {
      const pick = Math.floor(rng.next_f32() * 4);
      if (pick === 0) spawnV();
      else if (pick === 1) spawnRow();
      else if (pick === 2) spawnSnake();
      else spawnSweep();
      spawnTimer = wasm.spawn_interval(score) * 2.2; // formasi besar, jeda lebih panjang
    } else {
      spawnEnemy();
      spawnTimer = wasm.spawn_interval(score);
    }
  }

  // Penembak membidik posisi pemain saat umpannya menyala.
  function fireEnemy(e: Enemy): void {
    const sx = e.x;
    const sy = e.y + e.r * 1.4;
    spawnEBullet(sx, sy, aimAngle(sx, sy), Math.min(170 + score * 0.02, 250));
    burst(sx, sy, "#f87171", 4);
    sfx.enemyShot();
  }

  function dropPowerUp(e: { kind: number; x: number; y: number }): void {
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
    combo = 0; // kena tembak memutus kombo
    comboTimer = 0;
    level = Math.max(1, level - 1);
    invuln = 1.6;
    shake = 0.3;
    burst(player.x, player.y, "#f43f5e", 18);
    sfx.hurt();
    vibrate(60);
    updateHud();
    if (lives <= 0) endGame();
  }

  // ---------- Boss ----------
  function spawnBoss(): void {
    const hp = 120 + bossesDefeated * 60;
    boss = {
      x: W / 2,
      y: -60,
      r: 44,
      hp,
      maxHp: hp,
      phase: 1,
      t: 0,
      flash: 0,
      entering: true,
      fireCd: 1.6,
      ringCd: 3,
      minionCd: 4,
      ringTurn: 0,
    };
    sfx.setIntense(true);
  }

  function bossAimed(b: Boss): void {
    const sy = b.y + b.r * 0.7;
    const base = aimAngle(b.x, sy);
    const offsets =
      b.phase === 2 ? [-0.45, -0.22, 0, 0.22, 0.45] : b.phase === 3 ? [-0.3, 0, 0.3] : [-0.22, 0, 0.22];
    const speed = 175 + b.phase * 15;
    for (const o of offsets) spawnEBullet(b.x, sy, base + o, speed, 5.5);
    sfx.bossShot();
  }

  function bossRing(b: Boss): void {
    const n = b.phase === 2 ? 12 : 16;
    b.ringTurn += 0.35;
    for (let i = 0; i < n; i++) {
      spawnEBullet(b.x, b.y + 20, (i / n) * Math.PI * 2 + b.ringTurn, 125, 4.5);
    }
    sfx.bossShot();
  }

  function updateBoss(b: Boss, dt: number): void {
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    const ratio = b.hp / b.maxHp;
    const phase = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (phase !== b.phase) {
      b.phase = phase;
      showBanner(phase === 2 ? "FASE 2" : "FASE 3", "Kraken makin marah!", "#fb923c", 1.6);
      burst(b.x, b.y, "#fb923c", 30);
      shake = 0.35;
    }
    if (b.entering) {
      b.y += 70 * dt;
      if (b.y >= 92) {
        b.y = 92;
        b.entering = false;
      }
      return;
    }
    const sway = b.phase === 3 ? 1.25 : 0.8;
    b.x = W / 2 + Math.sin(b.t * sway) * (W / 2 - 70);
    b.y = 92 + Math.sin(b.t * 1.7) * 8;

    b.fireCd -= dt;
    b.ringCd -= dt;
    if (b.fireCd <= 0) {
      bossAimed(b);
      b.fireCd = b.phase === 1 ? 1.5 : b.phase === 2 ? 1.25 : 0.95;
    }
    if (b.phase >= 2 && b.ringCd <= 0) {
      bossRing(b);
      b.ringCd = b.phase === 2 ? 3.4 : 2.7;
    }
    if (b.phase === 3) {
      b.minionCd -= dt;
      if (b.minionCd <= 0) {
        makeEnemy(0, clamp(b.x - 50, 20, W - 20), b.y + 30);
        makeEnemy(0, clamp(b.x + 50, 20, W - 20), b.y + 30);
        b.minionCd = 4.5;
      }
    }
  }

  function killBoss(b: Boss): void {
    boss = null;
    bossesDefeated++;
    award(500, b.x, b.y, "#fbbf24");
    for (let i = 0; i < 6; i++) {
      burst(b.x + (rng.next_f32() - 0.5) * 80, b.y + (rng.next_f32() - 0.5) * 50, "#fbbf24", 24);
    }
    burst(b.x, b.y, "#ffffff", 30);
    // peluru yang tersisa berubah jadi percikan, jadi aman setelah menang
    for (const eb of eBullets) burst(eb.x, eb.y, "#fda4af", 2);
    eBullets = [];
    dropPowerUp({ kind: 2, x: b.x - 24, y: b.y });
    dropPowerUp({ kind: 2, x: b.x + 24, y: b.y });
    if (lives < MAX_LIVES) {
      lives++;
      popup(player.x, player.y - 30, "+1 NYAWA", "#4ade80");
      updateHud();
    }
    nextBossScore = score + 600 + bossesDefeated * 300;
    shake = 0.7;
    sfx.bossDie();
    sfx.setIntense(false);
    vibrate(150);
    showBanner("KRAKEN TUMBANG!", "Bonus +500 dan satu nyawa", "#fbbf24", 3);
  }

  // ---------- Update ----------
  function clampTarget(): void {
    player.tx = clamp(player.tx, 24, W - 24);
    player.ty = clamp(player.ty, PLAYER_MIN_Y, PLAYER_MAX_Y);
  }

  function scrollStars(dt: number): void {
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > H) {
        s.y = -4;
        s.x = rng.next_f32() * W;
      }
    }
  }

  function decayEffects(dt: number): void {
    shake = Math.max(0, shake - dt);
    if (banner) {
      banner.life -= dt;
      if (banner.life <= 0) banner = null;
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt;
      f.y -= 36 * dt;
      if (f.life <= 0) floats.splice(i, 1);
    }
  }

  // Dipakai saat layar sambutan / game over: latar tetap hidup.
  function idle(dt: number): void {
    elapsed += dt;
    scrollStars(dt);
    decayEffects(dt);
  }

  function update(dt: number): void {
    elapsed += dt;
    invuln = Math.max(0, invuln - dt);
    upFlash = Math.max(0, upFlash - dt);
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }

    // gerak pesawat: keyboard menggeser target, lalu pesawat menyusul halus
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      player.tx += dx * 340 * dt;
      player.ty += dy * 300 * dt;
      clampTarget();
    }
    const follow = 1 - Math.exp(-dt * 22);
    player.x += (player.tx - player.x) * follow;
    player.y += (player.ty - player.y) * follow;

    scrollStars(dt);

    // tembak otomatis
    fireTimer -= dt;
    if (fireTimer <= 0) {
      shoot();
      fireTimer = wasm.fire_interval(level);
    }

    // jadwal boss
    if (!boss && bossWarn <= 0 && score >= nextBossScore) {
      bossWarn = 2.6;
      showBanner("PERINGATAN!", "Kraken Kosmik mendekat", "#f43f5e", 2.6);
      sfx.warning();
    }
    if (bossWarn > 0) {
      bossWarn -= dt;
      if (bossWarn <= 0) spawnBoss();
    }

    // munculin musuh
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      if (bossWarn > 0) {
        spawnTimer = 0.5; // tunggu boss
      } else if (boss) {
        // selama boss, musuh biasa cuma sesekali
        if (enemies.length < 3) makeEnemy(0, 30 + rng.next_f32() * (W - 60), -13);
        spawnTimer = 2.4;
      } else {
        spawnWave();
      }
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
      e.flash = Math.max(0, e.flash - dt);
      if (e.kind === 3) {
        // turun sampai holdY, bertahan sambil menembak, lalu pergi
        if (e.y < e.holdY) {
          e.y += e.vy * dt;
        } else if (e.dwell > 0) {
          e.dwell -= dt;
          e.x = e.baseX + Math.sin(elapsed * 1.4 + e.phase) * 36;
          e.x = Math.max(e.r, Math.min(W - e.r, e.x));
          e.fireCd -= dt;
          if (e.fireCd <= 0) {
            fireEnemy(e);
            e.fireCd = Math.max(0.9, 1.7 - score * 0.0004);
          }
        } else {
          e.y += 150 * dt;
        }
      } else {
        e.y += e.vy * dt;
        e.x += e.vx * dt;
      }
      if (e.kind === 1) {
        e.x = e.baseX + Math.sin(elapsed * 2.2 + e.phase) * 50;
        e.x = Math.max(e.r, Math.min(W - e.r, e.x));
      }
      if (e.y - e.r * 2 > H || e.x < -50 || e.x > W + 50) enemies.splice(i, 1);
    }

    if (boss) updateBoss(boss, dt);

    // peluru kena boss / musuh
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];

      if (boss && wasm.circles_hit(b.x, b.y, b.r, boss.x, boss.y, boss.r)) {
        boss.hp -= b.dmg;
        boss.flash = 0.06;
        bullets.splice(i, 1);
        sfx.hit();
        if (boss.hp <= 0) killBoss(boss);
        continue;
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (!wasm.circles_hit(b.x, b.y, b.r, e.x, e.y, e.r)) continue;

        e.hp -= b.dmg;
        e.flash = 0.08;
        bullets.splice(i, 1);
        sfx.hit();

        if (e.hp <= 0) {
          award(wasm.enemy_points(e.kind), e.x, e.y, enemyColor(e.kind));
          burst(e.x, e.y, enemyColor(e.kind), e.kind === 2 ? 28 : 12);
          sfx.explode(e.kind === 2);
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

    // boss nabrak pesawat
    if (boss && invuln <= 0 && wasm.circles_hit(player.x, player.y, player.r, boss.x, boss.y, boss.r * 0.8)) {
      hurtPlayer();
      if (lives <= 0) return;
    }

    // peluru musuh
    for (let i = eBullets.length - 1; i >= 0; i--) {
      const b = eBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > H + 20 || b.y < -30 || b.x < -20 || b.x > W + 20) {
        eBullets.splice(i, 1);
        continue;
      }
      if (invuln <= 0 && wasm.circles_hit(player.x, player.y, player.r * 0.8, b.x, b.y, b.r)) {
        burst(b.x, b.y, "#f87171", 10);
        eBullets.splice(i, 1);
        hurtPlayer();
        if (lives <= 0) return;
      }
    }

    // power-up
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      p.y += p.vy * dt;
      if (wasm.circles_hit(player.x, player.y, player.r + 8, p.x, p.y, p.r)) {
        if (level < MAX_LEVEL) {
          level++;
          upFlash = 0.8;
          sfx.levelUp();
        } else {
          score += 25;
          popup(p.x, p.y - 12, "+25", "#bef264");
          sfx.pickup();
        }
        burst(p.x, p.y, levelColor(level), 14);
        powerups.splice(i, 1);
        updateHud();
      } else if (p.y - p.r > H) {
        powerups.splice(i, 1);
      }
    }

    decayEffects(dt);
  }

  // ---------- Gambar ----------
  function draw(): void {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shake > 0) {
      const m = Math.min(shake, 0.5) * 14;
      ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
    }

    drawBackground(ctx, W, H);
    drawStars(ctx, stars);
    for (const p of powerups) drawPowerUp(ctx, p, elapsed);
    for (const e of enemies) drawEnemy(ctx, e, elapsed);
    if (boss) drawBoss(ctx, boss, elapsed);
    // percikan di bawah peluru, supaya peluru selalu paling jelas
    drawParticles(ctx, particles);
    for (const b of bullets) drawBullet(ctx, b);
    for (const b of eBullets) drawEnemyBullet(ctx, b, elapsed);

    const ghost = invuln > 0 && Math.floor(elapsed * 16) % 2 === 0;
    const idleBob = state === "ready" || state === "over" ? Math.sin(elapsed * 2) * 5 : 0;
    drawPlayer(ctx, player.x, player.y + idleBob, elapsed, level, ghost);
    if (upFlash > 0) drawLevelUp(ctx, player.x, player.y, 1 - upFlash / 0.8, level);
    drawFloatTexts(ctx, floats);
    ctx.restore();

    // lapisan HUD tidak ikut bergetar
    drawCombo(ctx, W, combo, comboMultiplier(combo), comboTimer / COMBO_WINDOW);
    if (boss) drawBossBar(ctx, boss);
    if (banner) drawBanner(ctx, W, H, banner);
    if (state === "playing") drawHudButtons(ctx, !sfx.muted);
  }

  // Satu loop untuk semua keadaan, jadi nggak ada loop ganda.
  function frame(now: number): void {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (state === "playing") update(dt);
    else if (state !== "paused") idle(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- Input: sentuh dan mouse ----------
  function toLogical(e: PointerEvent): { x: number; y: number } {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    };
  }

  // Sentuh: geser jari = geser pesawat (relatif), jadi jari nggak menutupi
  // pesawat dan nggak ada lompatan saat jari menyentuh layar.
  // Mouse: pesawat mengikuti kursor tanpa perlu klik.
  let drag: { id: number; sx: number; sy: number; tx0: number; ty0: number } | null = null;

  canvas.addEventListener("pointerdown", (e) => {
    const p = toLogical(e);
    sfx.unlock();
    if (state === "playing" && inRect(p.x, p.y, PAUSE_BTN)) {
      pause();
      return;
    }
    if (inRect(p.x, p.y, SOUND_BTN)) {
      toggleSound();
      return;
    }
    if (state !== "playing") return;
    if (e.pointerType === "mouse") {
      player.tx = p.x;
      player.ty = p.y - 28;
      clampTarget();
      return;
    }
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* pointer sudah hilang, abaikan */
    }
    drag = { id: e.pointerId, sx: p.x, sy: p.y, tx0: player.tx, ty0: player.ty };
  });

  canvas.addEventListener("pointermove", (e) => {
    if (state !== "playing") return;
    const p = toLogical(e);
    if (e.pointerType === "mouse") {
      player.tx = p.x;
      player.ty = p.y - 28;
      clampTarget();
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    player.tx = drag.tx0 + (p.x - drag.sx) * TOUCH_SENS;
    player.ty = drag.ty0 + (p.y - drag.sy) * TOUCH_SENS;
    clampTarget();
  });

  const endDrag = (e: PointerEvent): void => {
    if (drag && drag.id === e.pointerId) drag = null;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // ---------- Input: keyboard ----------
  const KEY_MAP: Record<string, keyof typeof keys> = {
    ArrowLeft: "left",
    a: "left",
    A: "left",
    ArrowRight: "right",
    d: "right",
    D: "right",
    ArrowUp: "up",
    w: "up",
    W: "up",
    ArrowDown: "down",
    s: "down",
    S: "down",
  };

  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const dir = KEY_MAP[e.key];
    if (dir) {
      keys[dir] = true;
      if (e.key.startsWith("Arrow")) e.preventDefault();
      return;
    }
    if (e.key === "Escape" || e.key === "p" || e.key === "P") {
      e.preventDefault();
      if (state === "playing") pause();
      else if (state === "paused") resume();
      return;
    }
    if (e.key === "m" || e.key === "M") {
      toggleSound();
      return;
    }
    if ((e.key === " " || e.key === "Enter") && state !== "playing") {
      e.preventDefault();
      onPrimary();
    }
  });

  window.addEventListener("keyup", (e) => {
    const dir = KEY_MAP[e.key];
    if (dir) keys[dir] = false;
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });

  // ---------- Input: layar sambutan ----------
  $btn.addEventListener("click", onPrimary);
  $sound?.addEventListener("click", toggleSound);

  // Ketuk di mana saja pada kartu sambutan / jeda untuk lanjut.
  $overlay.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement;
    if (target.closest("form, details, button, a, input")) return;
    const mode = $overlay.dataset.mode;
    if (mode === "ready" || mode === "paused") onPrimary();
  });

  $form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitted) return;
    const name = $name.value.trim();
    if (!name) return;

    submitted = true;
    store.set(NAME_KEY, name);
    const ok = await submitScore(name, score);
    if (ok) {
      $text.textContent = "Skor terkirim! 🎉";
      $form.classList.add("hidden");
    } else {
      $text.textContent = "Gagal kirim skor, coba lagi.";
      submitted = false;
    }
    await refreshBoard();
  });

  // ---------- Mulai ----------
  reset();
  setMode("ready");
  syncSoundUi();
  $btn.disabled = false;
  $btn.textContent = "Mulai";
  void refreshBoard();
  last = performance.now();
  requestAnimationFrame(frame);
}

main().catch((err) => {
  console.error(err);
  const msg = document.getElementById("ov-text");
  if (msg) msg.textContent = "Gagal memuat game. Coba muat ulang halaman.";
  const btn = document.getElementById("ov-btn") as HTMLButtonElement | null;
  if (btn) {
    btn.disabled = false;
    btn.textContent = "Muat ulang";
    btn.onclick = () => location.reload();
  }
});
