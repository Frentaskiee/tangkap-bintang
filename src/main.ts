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
  drawLevelBar,
  drawLevelUp,
  drawParticles,
  drawPowerUp,
  drawStars,
  drawWeaponPips,
  levelColor,
} from "./draw.js";
import {
  BOSSES,
  ENEMIES,
  LEVEL_COUNT,
  SHOOTER_KINDS,
  bossHp,
  bossKind,
  bossesBefore,
  levelCfg,
  pickKind,
} from "./levels.js";
import { SHIPS, drawShip, pattern, shipIndex } from "./ships.js";
import type { ShipDef } from "./ships.js";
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
const MAX_WEAPON = 4;
const BEST_KEY = "kolibri-kosmik-best";
const NAME_KEY = "kolibri-kosmik-name";
const SOUND_KEY = "kolibri-kosmik-sound";
const SHIP_KEY = "kolibri-kosmik-ship";
const LEVEL_KEY = "kolibri-kosmik-level";
const UNLOCK_KEY = "kolibri-kosmik-unlocked";
const COMBO_WINDOW = 3; // detik untuk menyambung kombo
const MAX_EBULLETS = 160; // batas peluru musuh di layar
const PLAYER_MIN_Y = H * 0.45; // pesawat boleh naik sampai separuh layar
const PLAYER_MAX_Y = H - 36;
const TOUCH_SENS = 1.35; // geser jari sedikit, pesawat bergerak lebih jauh

// Ukuran kanvas pratinjau di menu pesawat
const PW = 280;
const PH = 170;

type GameState = "menu" | "playing" | "paused" | "over";
type View = "home" | "ships" | "levels" | "scores" | "paused" | "over";
type Phase = "play" | "warn" | "boss" | "clear";
type Rect = { x: number; y: number; w: number; h: number };

const HEART =
  '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 5 6.3 5c2 0 3.5 1.1 5.7 3.3C14.2 6.1 15.7 5 17.7 5 21 5 23.1 8.4 21.6 11.8 19.5 16.4 12 21 12 21z"/></svg>';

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

async function loadWasm(): Promise<WasmApi> {
  const url = "../pkg/game_core.js";
  const mod = (await import(url)) as WasmApi;
  await mod.default();
  return mod;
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

// Bikin peluru dari pola senjata pesawat.
function buildShots(ship: ShipDef, weapon: number, x: number, y: number, baseDmg: number): Bullet[] {
  const dmg = Math.max(1, Math.round(baseDmg * ship.dmg));
  return pattern(ship.id, weapon).map((s) => ({
    x: x + s.dx,
    y: y - 30,
    vx: s.vx,
    vy: s.vy,
    r: s.r,
    dmg,
    level: weapon,
    kind: s.kind,
    accent: ship.accent,
    pierce: s.pierce ?? 0,
    homing: s.homing ?? false,
    wave: s.wave ?? 0,
    phase: s.phase ?? 0,
    age: 0,
    hits: [],
  }));
}

// Gerakkan satu peluru. Peluru pelacak membelok ke musuh terdekat di depannya.
function stepBullet(b: Bullet, dt: number, targets: { x: number; y: number }[]): void {
  b.age += dt;
  if (b.wave > 0) b.vx = Math.cos(b.age * 18 + b.phase) * 18 * b.wave;
  if (b.homing) {
    const sp = Math.min(Math.hypot(b.vx, b.vy) + 520 * dt, 470);
    let a = Math.atan2(b.vx, -b.vy);
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const t of targets) {
      if (t.y < -5 || t.y > b.y) continue;
      const d = (t.x - b.x) ** 2 + (t.y - b.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (best) {
      const want = Math.atan2(best.x - b.x, -(best.y - b.y));
      const diff = Math.atan2(Math.sin(want - a), Math.cos(want - a));
      const turn = 4.2 * dt;
      a += clamp(diff, -turn, turn);
    }
    b.vx = Math.sin(a) * sp;
    b.vy = -Math.cos(a) * sp;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
}

async function main(): Promise<void> {
  // ---------- Elemen UI ----------
  const $score = el("score");
  const $best = el("best");
  const $lives = el("lives");
  const $level = el("level");
  const $overlay = el("overlay");
  const $sub = el("ov-text");
  const $play = el<HTMLButtonElement>("btn-play");
  const $curShip = el("cur-ship");
  const $curLevel = el("cur-level");
  const $sndLabel = el("snd-label");
  const $sndWave = document.getElementById("snd-wave");
  const $pauseSound = el<HTMLButtonElement>("btn-pause-sound");
  const $board = el("board");
  const $form = el<HTMLFormElement>("score-form");
  const $name = el<HTMLInputElement>("name");
  const $overTitle = el("over-title");
  const $overText = el("over-text");

  const $shipPrev = el<HTMLButtonElement>("ship-prev");
  const $shipNext = el<HTMLButtonElement>("ship-next");
  const $shipName = el("ship-name");
  const $shipRole = el("ship-role");
  const $stPower = el("st-power");
  const $stAgile = el("st-agile");
  const $stHull = el("st-hull");
  const $stBullet = el("st-bullet");
  const $pick = el<HTMLButtonElement>("btn-pick");
  const $levelGrid = el("level-grid");
  const $levelInfo = el("level-info");
  const $levelPlay = el<HTMLButtonElement>("btn-level-play");

  // Tombol dikunci sampai game selesai dimuat, jadi tidak ada klik yang "hilang".
  $play.disabled = true;
  $levelPlay.disabled = true;
  $play.textContent = "Memuat…";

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

  const pvCanvas = el<HTMLCanvasElement>("ship-preview");
  const pvMaybe = pvCanvas.getContext("2d");
  if (!pvMaybe) throw new Error("Canvas tidak didukung");
  const pctx: CanvasRenderingContext2D = pvMaybe;
  pvCanvas.width = PW * dpr;
  pvCanvas.height = PH * dpr;
  pctx.scale(dpr, dpr);

  // ---------- State ----------
  let best = parseInt(store.get(BEST_KEY) ?? "0", 10) || 0;
  $best.textContent = String(best);
  $name.value = store.get(NAME_KEY) ?? "";

  let selShip = shipIndex(store.get(SHIP_KEY));
  let unlocked = clamp(parseInt(store.get(UNLOCK_KEY) ?? "1", 10) || 1, 1, LEVEL_COUNT);
  let selLevel = clamp(parseInt(store.get(LEVEL_KEY) ?? "1", 10) || 1, 1, unlocked);
  let shipView = selShip; // pesawat yang sedang dilihat di menu

  let state: GameState = "menu";
  let score = 0;
  let lives = SHIPS[selShip].lives;
  let weapon = 1;
  let level = selLevel;
  let cfg = levelCfg(level);
  let levelScore = 0;
  let phase: Phase = "play";
  let clearTimer = 0;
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
  let upFlash = 0; // sisa durasi efek naik senjata (detik)
  let shake = 0; // sisa getar layar (detik)
  let elapsed = 0;
  let last = performance.now();
  let submitted = false;

  let boss: Boss | null = null;
  let bossesDefeated = 0;
  let bossWarn = 0; // hitung mundur peringatan sebelum boss muncul
  let banner: Banner | null = null;

  const player = { x: W / 2, y: H - 70, r: 11, tx: W / 2, ty: H - 70 };
  const keys = { left: false, right: false, up: false, down: false };
  const pv = { t: 0, fireT: 0, bullets: [] as Bullet[] };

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

  const ship = (): ShipDef => SHIPS[selShip];
  const progress = (): number => Math.min(levelScore / cfg.goal, 1);

  // ---------- Helper UI ----------
  function updateHud(): void {
    $score.textContent = String(score);
    const max = ship().lives;
    let h = "";
    for (let i = 0; i < max; i++) {
      h += i < lives ? HEART : HEART.replace("<svg", '<svg class="off"');
    }
    $lives.innerHTML = h;
    $level.textContent = String(level);
  }

  function renderHome(): void {
    $curShip.textContent = ship().name;
    $curLevel.textContent = String(selLevel);
  }

  function syncSoundUi(): void {
    const on = !sfx.muted;
    $sndLabel.textContent = on ? "Suara nyala" : "Suara mati";
    $pauseSound.textContent = on ? "Suara nyala" : "Suara mati";
    if ($sndWave) $sndWave.style.display = on ? "" : "none";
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
      li.textContent = "Belum ada skor.";
      $board.appendChild(li);
      return;
    }
    const me = ($name.value || store.get(NAME_KEY) || "").trim().toLowerCase();
    for (const row of rows) {
      const li = document.createElement("li");
      li.textContent = `${row.name} · ${row.score}`;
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

  // ---------- Menu: pesawat ----------
  function bars(target: HTMLElement, value: number): void {
    let h = "";
    for (let i = 1; i <= 5; i++) h += i <= value ? '<i class="on"></i>' : "<i></i>";
    target.innerHTML = h;
  }

  function renderShip(): void {
    const s = SHIPS[shipView];
    $shipName.textContent = s.name;
    $shipRole.textContent = s.role;
    bars($stPower, s.power);
    bars($stAgile, s.agile);
    bars($stHull, s.hull);
    $stBullet.textContent = s.bullet;
    ($overlay.querySelector(".stats") as HTMLElement).style.setProperty("--accent", s.accent);
    $pick.textContent = shipView === selShip ? "Dipakai" : "Pilih";
    $pick.disabled = shipView === selShip;
    pv.t = 0;
    pv.fireT = 0;
    pv.bullets = [];
  }

  function moveShip(dir: number): void {
    shipView = (shipView + dir + SHIPS.length) % SHIPS.length;
    sfx.unlock();
    renderShip();
  }

  function pickShip(): void {
    selShip = shipView;
    store.set(SHIP_KEY, SHIPS[selShip].id);
    reset();
    showView("home");
  }

  // Pratinjau: pesawat menembak terus, level senjata berganti tiap beberapa detik.
  function drawPreview(dt: number): void {
    const s = SHIPS[shipView];
    pv.t += dt;
    const lv = (Math.floor(pv.t / 2.2) % MAX_WEAPON) + 1;
    const py = PH - 30;

    pctx.clearRect(0, 0, PW, PH);
    pv.fireT -= dt;
    if (pv.fireT <= 0) {
      pv.bullets.push(...buildShots(s, lv, PW / 2, py, wasm.bullet_damage(lv)));
      pv.fireT = wasm.fire_interval(lv) * s.rate;
    }
    for (let i = pv.bullets.length - 1; i >= 0; i--) {
      const b = pv.bullets[i];
      stepBullet(b, dt, []);
      if (b.y < -20 || b.x < -20 || b.x > PW + 20 || b.age > 4) pv.bullets.splice(i, 1);
      else drawBullet(pctx, b);
    }
    drawShip(pctx, s.id, PW / 2, py + Math.sin(pv.t * 2) * 3, pv.t, lv, false);

    pctx.fillStyle = "rgba(148, 163, 184, 0.9)";
    pctx.font = "600 11px system-ui, sans-serif";
    pctx.textAlign = "left";
    pctx.fillText(`Senjata ${lv}`, 10, 18);
  }

  // ---------- Menu: level ----------
  function renderLevels(): void {
    $levelGrid.innerHTML = "";
    for (let i = 1; i <= LEVEL_COUNT; i++) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = String(i);
      b.dataset.level = String(i);
      b.disabled = i > unlocked;
      if (i === selLevel) b.classList.add("sel");
      if (levelCfg(i).boss) b.classList.add("boss");
      $levelGrid.appendChild(b);
    }
    const c = levelCfg(selLevel);
    $levelInfo.textContent = `Level ${selLevel} · ${c.name}${c.boss ? " · Bos" : ""}`;
  }

  function selectLevel(n: number): void {
    selLevel = clamp(n, 1, unlocked);
    store.set(LEVEL_KEY, String(selLevel));
    reset();
    renderLevels();
  }

  // ---------- Pindah layar menu ----------
  function showView(v: View): void {
    if (v === "home" || v === "ships" || v === "levels" || v === "scores") {
      if (state !== "playing" && state !== "paused") state = "menu";
    }
    if (v === "home" && (enemies.length > 0 || eBullets.length > 0 || boss)) reset();
    $overlay.dataset.view = v;
    $overlay.classList.remove("hidden");
    if (v === "home") renderHome();
    if (v === "ships") {
      shipView = selShip;
      renderShip();
    }
    if (v === "levels") renderLevels();
    if (v === "scores") void refreshBoard();
  }

  // ---------- Alur game ----------
  function reset(): void {
    score = 0;
    lives = ship().lives;
    weapon = 1;
    level = selLevel;
    cfg = levelCfg(level);
    levelScore = 0;
    phase = "play";
    clearTimer = 0;
    enemies = [];
    bullets = [];
    eBullets = [];
    powerups = [];
    particles = [];
    floats = [];
    combo = 0;
    comboTimer = 0;
    boss = null;
    bossesDefeated = bossesBefore(level);
    bossWarn = 0;
    banner = null;
    spawnTimer = 0.8;
    fireTimer = 0;
    invuln = 1;
    upFlash = 0;
    shake = 0;
    elapsed = 0;
    player.r = ship().hit;
    player.x = player.tx = W / 2;
    player.y = player.ty = H - 70;
    sfx.setIntense(false);
    updateHud();
  }

  function startLevel(n: number): void {
    level = n;
    cfg = levelCfg(n);
    levelScore = 0;
    phase = "play";
    spawnTimer = 1.2;
    showBanner(`LEVEL ${n}`, cfg.name, "#67e8f9", 2.2);
    updateHud();
  }

  function start(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    sfx.unlock();
    reset();
    state = "playing";
    $overlay.classList.add("hidden");
    startLevel(selLevel);
    sfx.start();
    sfx.startMusic();
  }

  function pause(): void {
    if (state !== "playing") return;
    state = "paused";
    keys.left = keys.right = keys.up = keys.down = false;
    sfx.stopMusic();
    sfx.pause();
    showView("paused");
  }

  function resume(): void {
    state = "playing";
    invuln = Math.max(invuln, 1.2); // jeda napas sebelum musuh kembali berbahaya
    $overlay.classList.add("hidden");
    sfx.resume();
    sfx.startMusic();
  }

  function toMenu(): void {
    state = "menu";
    sfx.stopMusic();
    reset();
    showView("home");
  }

  function endGame(): void {
    state = "over";
    sfx.stopMusic();
    sfx.over();
    const record = score > 0 && score > best;
    if (record) {
      best = score;
      $best.textContent = String(best);
      store.set(BEST_KEY, String(best));
    }
    submitted = false;
    $overTitle.textContent = "Game over";
    $overText.textContent = record
      ? `Rekor baru: ${score} · Level ${level}`
      : `Skor ${score} · Rekor ${best} · Level ${level}`;
    $form.classList.toggle("hidden", score === 0);
    showView("over");
  }

  // ---------- Aksi dalam game ----------
  function burst(x: number, y: number, color: string, count = 10): void {
    for (let i = 0; i < count; i++) {
      const a = rng.next_f32() * Math.PI * 2;
      const s = 40 + rng.next_f32() * 140;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, color });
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
    levelScore += gained;
    combo++;
    comboTimer = COMBO_WINDOW;
    popup(x, y - 14, mult > 1 ? `+${gained} x${mult}` : `+${gained}`, color);
  }

  function shoot(): void {
    const shots = buildShots(ship(), weapon, player.x, player.y, wasm.bullet_damage(weapon));
    for (const b of shots) bullets.push(b);
    sfx.shoot(weapon, shots[0]?.kind);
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
  function enemySpeed(): number {
    return Math.min((95 + (level - 1) * 6 + progress() * 25) * cfg.speed, 320);
  }

  function spawnInterval(): number {
    return cfg.interval * (1 - progress() * 0.15);
  }

  function makeEnemy(kind: number, x: number, y: number, vy?: number, vx = 0): Enemy {
    const def = ENEMIES[kind];
    // musuh makin tebal tiap 5 level (teri tetap sekali tembak)
    const hp = def.hp + (kind > 0 ? Math.floor((level - 1) / 5) : 0);
    const e: Enemy = {
      kind,
      x,
      y,
      baseX: x,
      r: def.r,
      vy: vy ?? enemySpeed() * def.speed * (0.9 + rng.next_f32() * 0.2),
      vx,
      hp,
      maxHp: hp,
      phase: rng.next_f32() * Math.PI * 2,
      flash: 0,
      fireCd: 0.9,
      holdY: kind === 4 ? 50 + rng.next_f32() * 80 : 70 + rng.next_f32() * 70,
      dwell: 6 + rng.next_f32() * 2,
      mode: 0,
      timer: 0,
    };
    enemies.push(e);
    return e;
  }

  function spawnEnemy(): void {
    let kind = pickKind(cfg, rng.next_f32());
    // jangan sampai layar penuh penembak
    if (SHOOTER_KINDS.includes(kind)) {
      const n = enemies.filter((en) => SHOOTER_KINDS.includes(en.kind)).length;
      if (n >= cfg.shooters) kind = 0;
    }
    const r = ENEMIES[kind].r;
    const margin = r + 30;
    makeEnemy(kind, margin + rng.next_f32() * (W - margin * 2), -r);
  }

  // Formasi: sekelompok scout datang bersamaan dengan pola tertentu.
  function formationVy(): number {
    return enemySpeed() * 0.85;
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
    const vy = enemySpeed() * 0.7;
    const vx = fromLeft ? 70 : -70;
    const x0 = fromLeft ? 30 : W - 30;
    for (let i = 0; i < 5; i++) makeEnemy(0, x0, -13 - i * 34, vy, vx);
  }

  function spawnWave(): void {
    if (rng.next_f32() < cfg.formation) {
      const pick = Math.floor(rng.next_f32() * 4);
      if (pick === 0) spawnV();
      else if (pick === 1) spawnRow();
      else if (pick === 2) spawnSnake();
      else spawnSweep();
      spawnTimer = spawnInterval() * 2.2; // formasi besar, jeda lebih panjang
    } else {
      spawnEnemy();
      spawnTimer = spawnInterval();
    }
  }

  // Penembak membidik posisi pemain. Cumi menembak tiga arah sekaligus.
  function fireEnemy(e: Enemy): void {
    const sx = e.x;
    const sy = e.y + e.r * 1.4;
    const base = aimAngle(sx, sy);
    const speed = Math.min(170 + (level - 1) * 10, 300);
    if (e.kind === 5) {
      for (const o of [-0.35, 0, 0.35]) spawnEBullet(sx, sy, base + o, speed * 0.9, 4.5);
    } else {
      spawnEBullet(sx, sy, base, speed);
    }
    burst(sx, sy, ENEMIES[e.kind].color, 4);
    sfx.enemyShot();
  }

  // Ranjau pecah jadi cincin peluru saat ditembak hancur.
  function ranjauBlast(e: Enemy): void {
    const n = 8 + Math.floor(level / 5) * 2;
    const turn = rng.next_f32() * Math.PI;
    for (let i = 0; i < n; i++) {
      spawnEBullet(e.x, e.y, (i / n) * Math.PI * 2 + turn, 115, 4.5);
    }
    burst(e.x, e.y, "#fb7185", 22);
    shake = Math.max(shake, 0.12);
  }

  function dropPowerUp(e: { kind: number; x: number; y: number }): void {
    const chance = ENEMIES[e.kind]?.drop ?? 0.12;
    if (rng.next_f32() < chance) {
      powerups.push({ x: e.x, y: e.y, r: 9, vy: 80, phase: rng.next_f32() * Math.PI * 2 });
    }
  }

  function killEnemy(e: Enemy, idx: number): void {
    const def = ENEMIES[e.kind];
    award(def.points, e.x, e.y, def.color);
    burst(e.x, e.y, def.color, e.kind === 2 ? 28 : 12);
    sfx.explode(e.kind === 2 || e.kind === 6);
    dropPowerUp(e);
    enemies.splice(idx, 1);
    if (e.kind === 6) ranjauBlast(e);
    updateHud();
  }

  function hurtPlayer(): void {
    lives--;
    combo = 0; // kena tembak memutus kombo
    comboTimer = 0;
    weapon = Math.max(1, weapon - 1);
    invuln = 1.6;
    shake = 0.3;
    burst(player.x, player.y, "#f43f5e", 18);
    sfx.hurt();
    vibrate(60);
    updateHud();
    if (lives <= 0) endGame();
  }

  // ---------- Level ----------
  function completeLevel(bossName?: string): void {
    phase = "clear";
    clearTimer = 3;
    const bonus = 50 * level;
    score += bonus;
    if (level + 1 > unlocked && level < LEVEL_COUNT) {
      unlocked = level + 1;
      store.set(UNLOCK_KEY, String(unlocked));
    }
    for (const eb of eBullets) burst(eb.x, eb.y, "#fda4af", 2);
    eBullets = [];
    invuln = Math.max(invuln, 2);
    showBanner(
      `LEVEL ${level} SELESAI`,
      bossName ? `${bossName} tumbang. Bonus +${bonus}` : `Bonus +${bonus}`,
      "#4ade80",
      3,
    );
    sfx.levelUp();
    updateHud();
  }

  // ---------- Boss ----------
  // 0 Anomali Ikan (level 5), 1 Anomali Marlin (10), 2 Anomali Kraken (15),
  // lalu berulang. Ikan dan marlin menyambar ke bawah setelah memberi tanda.
  function spawnBoss(): void {
    const kind = bossKind(level);
    const hp = bossHp(level);
    boss = {
      x: W / 2,
      y: -70,
      r: kind === 1 ? 36 : kind === 0 ? 42 : 44,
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
      kind,
      mode: 0,
      modeT: 0,
      tx: W / 2,
      dashCd: kind === 1 ? 5 : 6,
    };
    sfx.setIntense(true);
  }

  function bossAimed(b: Boss): void {
    const sy = b.y + b.r * 0.7;
    const base = aimAngle(b.x, sy);
    let offsets: number[];
    let speed: number;
    let r = 5.5;
    if (b.kind === 1) {
      // marlin: tembakan rapat dan cepat
      offsets = b.phase === 3 ? [-0.2, -0.07, 0.07, 0.2] : [-0.12, 0, 0.12];
      speed = 215 + b.phase * 20;
      r = 4.5;
    } else {
      offsets =
        b.phase === 2 ? [-0.45, -0.22, 0, 0.22, 0.45] : b.phase === 3 ? [-0.3, 0, 0.3] : [-0.22, 0, 0.22];
      speed = 175 + b.phase * 15 + (b.kind === 2 ? 10 : 0);
    }
    for (const o of offsets) spawnEBullet(b.x, sy, base + o, speed, r);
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

  // Marlin: dinding peluru selebar layar dengan satu celah.
  function bossWall(b: Boss): void {
    const cols = 9;
    const gap = 1 + Math.floor(rng.next_f32() * (cols - 2));
    for (let i = 0; i < cols; i++) {
      if (i === gap || i === gap + 1) continue;
      spawnEBullet(18 + i * ((W - 36) / (cols - 1)), b.y + b.r, 0, 135 + b.phase * 10, 5);
    }
    sfx.bossShot();
  }

  function bossMinions(b: Boss): void {
    makeEnemy(4, clamp(b.x - 50, 20, W - 20), b.y + 30);
    makeEnemy(4, clamp(b.x + 50, 20, W - 20), b.y + 30);
  }

  // Ikan dan marlin: melayang, memberi tanda, menyambar, lalu kembali.
  function updateDasher(b: Boss, dt: number): void {
    const fish = b.kind === 0;
    if (b.mode === 0) {
      const sway = (b.phase === 3 ? 1.25 : 0.8) * (fish ? 1 : 1.25);
      const target = W / 2 + Math.sin(b.t * sway) * (W / 2 - 70);
      b.x += (target - b.x) * Math.min(1, dt * 6);
      b.y = 92 + Math.sin(b.t * 1.7) * 8;
      const ready = fish ? b.phase >= 2 : true;
      if (ready && b.dashCd <= 0) {
        b.mode = 1;
        b.modeT = fish ? 0.9 : 0.7;
        sfx.warning();
      }
      return;
    }
    if (b.mode === 1) {
      b.tx = clamp(player.x, 50, W - 50);
      b.x += clamp(b.tx - b.x, -240 * dt, 240 * dt);
      b.modeT -= dt;
      if (b.modeT <= 0) b.mode = 2;
      return;
    }
    if (b.mode === 2) {
      b.y += (fish ? 430 : 580) * dt;
      b.x += clamp(b.tx - b.x, -120 * dt, 120 * dt);
      if (b.y >= (fish ? 330 : 400)) {
        b.mode = 3;
        shake = Math.max(shake, 0.2);
        if (fish) bossRing(b);
      }
      return;
    }
    b.y -= 220 * dt;
    if (b.y <= 92) {
      b.y = 92;
      b.mode = 0;
      b.dashCd = fish ? (b.phase === 3 ? 5 : 7) : b.phase === 1 ? 6 : b.phase === 2 ? 4.5 : 3.2;
    }
  }

  function updateBoss(b: Boss, dt: number): void {
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    const ratio = b.hp / b.maxHp;
    const ph = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (ph !== b.phase) {
      b.phase = ph;
      showBanner(ph === 2 ? "FASE 2" : "FASE 3", "Anomali makin ganas!", "#fb923c", 1.6);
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

    b.dashCd -= dt;
    if (b.kind === 2) {
      const sway = b.phase === 3 ? 1.35 : 0.9;
      b.x = W / 2 + Math.sin(b.t * sway) * (W / 2 - 70);
      b.y = 92 + Math.sin(b.t * 1.7) * 8;
    } else {
      updateDasher(b, dt);
    }
    if (b.mode !== 0) return; // saat menyambar tidak menembak

    b.fireCd -= dt;
    b.ringCd -= dt;
    if (b.fireCd <= 0) {
      bossAimed(b);
      const base = b.kind === 1 ? [1.05, 0.85, 0.65] : [1.4, 1.15, 0.85];
      b.fireCd = base[b.phase - 1];
    }
    if (b.kind === 0 && b.phase >= 2 && b.ringCd <= 0) {
      bossRing(b);
      b.ringCd = b.phase === 2 ? 3.4 : 2.7;
    } else if (b.kind === 1 && b.phase >= 2 && b.ringCd <= 0) {
      bossWall(b);
      b.ringCd = b.phase === 2 ? 4.2 : 3.2;
    } else if (b.kind === 2 && b.phase >= 2 && b.ringCd <= 0) {
      bossRing(b);
      b.ringCd = b.phase === 2 ? 3 : 2.3;
    }
    if (b.phase === 3 || (b.kind === 2 && b.phase >= 2)) {
      b.minionCd -= dt;
      if (b.minionCd <= 0) {
        bossMinions(b);
        b.minionCd = b.kind === 2 ? 4 : 5;
      }
    }
  }

  function killBoss(b: Boss): void {
    const name = BOSSES[b.kind]?.name ?? "Bos";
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
    if (lives < ship().lives) {
      lives++;
      popup(player.x, player.y - 30, "+1 nyawa", "#4ade80");
      updateHud();
    }
    shake = 0.7;
    sfx.bossDie();
    sfx.setIntense(false);
    vibrate(150);
    completeLevel(name);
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

  // Dipakai saat di menu / game over: latar tetap hidup.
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
    const sh = ship();
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      const k = sh.agility / 22;
      player.tx += dx * 340 * k * dt;
      player.ty += dy * 300 * k * dt;
      clampTarget();
    }
    const follow = 1 - Math.exp(-dt * sh.agility);
    player.x += (player.tx - player.x) * follow;
    player.y += (player.ty - player.y) * follow;

    scrollStars(dt);

    // tembak otomatis
    fireTimer -= dt;
    if (fireTimer <= 0) {
      shoot();
      fireTimer = wasm.fire_interval(weapon) * sh.rate;
    }

    // alur level
    if (phase === "play" && levelScore >= cfg.goal) {
      if (cfg.boss) {
        phase = "warn";
        bossWarn = 2.6;
        showBanner("PERINGATAN!", `${BOSSES[bossKind(level)].name} datang`, "#f43f5e", 2.6);
        sfx.warning();
      } else {
        completeLevel();
      }
    }
    if (phase === "warn") {
      bossWarn -= dt;
      if (bossWarn <= 0) {
        spawnBoss();
        phase = "boss";
      }
    }
    if (phase === "clear") {
      clearTimer -= dt;
      if (clearTimer <= 0) startLevel(level + 1);
    }

    // munculin musuh
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      if (phase === "warn" || phase === "clear") {
        spawnTimer = 0.5; // tunggu boss / level berikutnya
      } else if (phase === "boss") {
        // selama boss, musuh biasa cuma sesekali
        if (enemies.length < 3) makeEnemy(0, 30 + rng.next_f32() * (W - 60), -13);
        spawnTimer = 2.4;
      } else {
        spawnWave();
      }
    }

    // gerak peluru (rudal pelacak butuh daftar sasaran)
    const targets: { x: number; y: number }[] =
      sh.id === "siluman" ? [...enemies, ...(boss ? [boss] : [])] : [];
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      stepBullet(b, dt, targets);
      if (b.y < -30 || b.x < -20 || b.x > W + 20 || b.age > 5) bullets.splice(i, 1);
    }

    // gerak musuh
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.flash = Math.max(0, e.flash - dt);
      if (e.kind === 3 || e.kind === 5) {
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
            e.fireCd =
              e.kind === 5
                ? Math.max(1.2, 2.1 - (level - 1) * 0.06)
                : Math.max(0.8, 1.6 - (level - 1) * 0.05);
          }
        } else {
          e.y += 150 * dt;
        }
      } else if (e.kind === 4) {
        // barakuda: mendekat, membidik, lalu menyambar lurus
        if (e.mode === 0) {
          e.y += e.vy * 1.4 * dt;
          if (e.y >= e.holdY) {
            e.mode = 1;
            e.timer = Math.max(0.45, 0.7 - level * 0.015);
          }
        } else if (e.mode === 1) {
          e.timer -= dt;
          if (e.timer <= 0) {
            const a = aimAngle(e.x, e.y);
            const sp = 340 + level * 6;
            e.vx = Math.sin(a) * sp;
            e.vy = Math.cos(a) * sp;
            e.mode = 2;
          }
        } else {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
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
      let removed = false;

      const bs = boss;
      if (bs && !b.hits.includes(bs) && wasm.circles_hit(b.x, b.y, b.r, bs.x, bs.y, bs.r)) {
        bs.hp -= b.dmg;
        bs.flash = 0.06;
        sfx.hit();
        if (b.pierce > 0) {
          b.pierce--;
          b.hits.push(bs);
        } else {
          bullets.splice(i, 1);
          removed = true;
        }
        if (bs.hp <= 0) killBoss(bs);
        if (removed) continue;
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (b.hits.includes(e)) continue;
        if (!wasm.circles_hit(b.x, b.y, b.r, e.x, e.y, e.r)) continue;

        e.hp -= b.dmg;
        e.flash = 0.08;
        sfx.hit();
        const pierced = b.pierce > 0;
        if (pierced) {
          b.pierce--;
          b.hits.push(e);
        } else {
          bullets.splice(i, 1);
        }
        if (e.hp <= 0) killEnemy(e, j);
        if (!pierced) break;
      }
    }

    // musuh nabrak pesawat
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (invuln > 0) break;
      if (wasm.circles_hit(player.x, player.y, player.r, e.x, e.y, e.r * 0.8)) {
        burst(e.x, e.y, ENEMIES[e.kind].color, 14);
        enemies.splice(i, 1);
        hurtPlayer();
        if (lives <= 0) return;
      }
    }

    // boss nabrak pesawat (pedang marlin menjulur ke bawah)
    if (boss && !boss.entering && invuln <= 0) {
      let touch = wasm.circles_hit(player.x, player.y, player.r, boss.x, boss.y, boss.r * 0.8);
      if (!touch && boss.kind === 1) {
        const sy = boss.y + boss.r * 0.9;
        for (const f of [0.6, 1.2, 1.65]) {
          if (wasm.circles_hit(player.x, player.y, player.r, boss.x, sy + boss.r * f, 7)) touch = true;
        }
      }
      if (touch) {
        hurtPlayer();
        if (lives <= 0) return;
      }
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
        if (weapon < MAX_WEAPON) {
          weapon++;
          upFlash = 0.8;
          sfx.levelUp();
        } else {
          score += 25;
          popup(p.x, p.y - 12, "+25", "#bef264");
          sfx.pickup();
        }
        burst(p.x, p.y, levelColor(weapon), 14);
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
    const idleBob = state === "menu" || state === "over" ? Math.sin(elapsed * 2) * 5 : 0;
    drawShip(ctx, ship().id, player.x, player.y + idleBob, elapsed, weapon, ghost);
    if (upFlash > 0) drawLevelUp(ctx, player.x, player.y, 1 - upFlash / 0.8, weapon);
    drawFloatTexts(ctx, floats);
    ctx.restore();

    // lapisan HUD tidak ikut bergetar
    if (state === "playing" || state === "paused") {
      const ratio = phase === "play" ? progress() : 1;
      drawLevelBar(ctx, W, ratio, phase === "boss" || phase === "warn" ? "#f43f5e" : "#67e8f9");
      drawWeaponPips(ctx, H, weapon);
    }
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
    if ($overlay.dataset.view === "ships" && !$overlay.classList.contains("hidden")) drawPreview(dt);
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
    if (state !== "playing") return;
    if (inRect(p.x, p.y, PAUSE_BTN)) {
      pause();
      return;
    }
    if (inRect(p.x, p.y, SOUND_BTN)) {
      toggleSound();
      return;
    }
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

  const currentView = (): string => $overlay.dataset.view ?? "home";
  const menuOpen = (): boolean => !$overlay.classList.contains("hidden");

  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;

    // menu pesawat: panah kiri/kanan ganti pesawat
    if (menuOpen() && currentView() === "ships") {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveShip(-1);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        moveShip(1);
        return;
      }
    }

    const dir = KEY_MAP[e.key];
    if (dir) {
      keys[dir] = true;
      if (e.key.startsWith("Arrow")) e.preventDefault();
      return;
    }
    if (e.key === "Escape" || e.key === "p" || e.key === "P") {
      e.preventDefault();
      const v = currentView();
      if (state === "playing") pause();
      else if (state === "paused") resume();
      else if (v === "ships" || v === "levels" || v === "scores") showView("home");
      return;
    }
    if (e.key === "m" || e.key === "M") {
      toggleSound();
      return;
    }
    if ((e.key === " " || e.key === "Enter") && state !== "playing") {
      if (e.target instanceof HTMLButtonElement) return; // biarkan tombol bekerja sendiri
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

  // ---------- Input: menu ----------
  function onPrimary(): void {
    const v = currentView();
    if (state === "playing") return;
    if (state === "paused") resume();
    else if (v === "ships") {
      if (shipView !== selShip) pickShip();
    } else start();
  }

  $play.addEventListener("click", start);
  $levelPlay.addEventListener("click", () => {
    selectLevel(selLevel);
    start();
  });
  el("btn-resume").addEventListener("click", resume);
  el("btn-quit").addEventListener("click", toMenu);
  el("btn-retry").addEventListener("click", start);
  el("btn-menu").addEventListener("click", toMenu);
  el("btn-over-board").addEventListener("click", () => showView("scores"));
  el("btn-sound").addEventListener("click", toggleSound);
  $pauseSound.addEventListener("click", toggleSound);
  $shipPrev.addEventListener("click", () => moveShip(-1));
  $shipNext.addEventListener("click", () => moveShip(1));
  $pick.addEventListener("click", pickShip);

  $levelGrid.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest("button");
    if (!b || b.disabled) return;
    sfx.unlock();
    selectLevel(parseInt(b.dataset.level ?? "1", 10));
  });

  // Tombol dengan data-go pindah ke layar lain (beranda, pesawat, level, skor).
  $overlay.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement;
    const go = target.closest<HTMLElement>("[data-go]");
    if (go) {
      sfx.unlock();
      showView(go.dataset.go as View);
      return;
    }
    // ketuk di area kosong kartu jeda untuk lanjut
    if (currentView() === "paused" && !target.closest("button")) resume();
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
      $overText.textContent = "Skor terkirim.";
      $form.classList.add("hidden");
    } else {
      $overText.textContent = "Gagal kirim, coba lagi.";
      submitted = false;
    }
    await refreshBoard();
  });

  // ---------- Mulai ----------
  reset();
  showView("home");
  syncSoundUi();
  $play.disabled = false;
  $levelPlay.disabled = false;
  $play.textContent = "Main";
  void refreshBoard();
  last = performance.now();
  requestAnimationFrame(frame);
}

main().catch((err) => {
  console.error(err);
  const msg = document.getElementById("ov-text");
  if (msg) msg.textContent = "Gagal memuat game. Muat ulang halaman.";
  const btn = document.getElementById("btn-play") as HTMLButtonElement | null;
  if (btn) {
    btn.disabled = false;
    btn.textContent = "Muat ulang";
    btn.onclick = () => location.reload();
  }
});
