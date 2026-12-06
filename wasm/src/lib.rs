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

/// Cek apakah item (lingkaran) kena keranjang (kotak).
#[wasm_bindgen]
pub fn collide(
    item_x: f32,
    item_y: f32,
    item_r: f32,
    basket_x: f32,
    basket_y: f32,
    basket_w: f32,
    basket_h: f32,
) -> bool {
    let left = basket_x - basket_w / 2.0;
    let top = basket_y - basket_h / 2.0;

    item_x > left - item_r * 0.5
        && item_x < left + basket_w + item_r * 0.5
        && item_y + item_r > top
        && item_y - item_r < top + basket_h
}

/// Kecepatan jatuh makin naik seiring skor.
#[wasm_bindgen]
pub fn next_speed(score: u32) -> f32 {
    (120.0 + score as f32 * 3.0).min(340.0)
}

/// Peluang munculnya bom makin besar seiring skor.
#[wasm_bindgen]
pub fn bomb_chance(score: u32) -> f32 {
    (0.18 + score as f32 * 0.004).min(0.4)
}