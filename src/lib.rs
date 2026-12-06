use wasm_bindgen::prelude::*;

/// Generator angka acak sederhana (xorshift32).
#[wasm_bindgen]
pub struct Rng {
    state: u32,
}

#[wasm_bindgen]
impl Rng {
    #[wasm_bindgen(constructor)]
    pub fn new(seed: u32) -> Rng {
        Rng {
            state: if seed == 0 { 0x9E37_79B9 } else { seed },
        }
    }

    /// Angka acak antara 0.0 (termasuk) dan 1.0 (tidak termasuk).
    pub fn next_f32(&mut self) -> f32 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.state = x;
        (x >> 8) as f32 / 16_777_216.0
    }
}

/// Cek apakah dua lingkaran bertabrakan.
#[wasm_bindgen]
pub fn circles_hit(ax: f32, ay: f32, ar: f32, bx: f32, by: f32, br: f32) -> bool {
    let dx = ax - bx;
    let dy = ay - by;
    let r = ar + br;
    dx * dx + dy * dy <= r * r
}

/// Kecepatan turun musuh makin naik seiring skor.
#[wasm_bindgen]
pub fn enemy_speed(score: u32) -> f32 {
    (90.0 + score as f32 * 0.15).min(260.0)
}

/// Jeda antar kemunculan musuh makin pendek seiring skor.
#[wasm_bindgen]
pub fn spawn_interval(score: u32) -> f32 {
    (1.1 - score as f32 * 0.0006).max(0.35)
}

/// Pilih jenis musuh: 0 = scout, 1 = penyelinap, 2 = tank.
#[wasm_bindgen]
pub fn enemy_kind(score: u32, roll: f32) -> u8 {
    let tank = ((score as f32 - 150.0).max(0.0) * 0.0004).min(0.25);
    let zigzag = (0.1 + score as f32 * 0.0006).min(0.4);
    if roll < tank {
        2
    } else if roll < tank + zigzag {
        1
    } else {
        0
    }
}

/// Jumlah nyawa tiap jenis musuh.
#[wasm_bindgen]
pub fn enemy_hp(kind: u8) -> u32 {
    match kind {
        2 => 4,
        1 => 2,
        _ => 1,
    }
}

/// Poin tiap jenis musuh.
#[wasm_bindgen]
pub fn enemy_points(kind: u8) -> u32 {
    match kind {
        2 => 40,
        1 => 20,
        _ => 10,
    }
}

/// Jeda antar tembakan menurut level peluru.
#[wasm_bindgen]
pub fn fire_interval(level: u32) -> f32 {
    match level {
        1 => 0.35,
        2 => 0.32,
        3 => 0.30,
        _ => 0.22,
    }
}

/// Damage peluru menurut level.
#[wasm_bindgen]
pub fn bullet_damage(level: u32) -> u32 {
    if level >= 4 {
        2
    } else {
        1
    }
}