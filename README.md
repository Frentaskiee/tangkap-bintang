# Tangkap Bintang v2

Game arcade web. Logika di TypeScript, fisika di Rust (WebAssembly),
leaderboard di Cloudflare Worker + D1.

## Jalanin

```
npm install
npm run db:local
npm run build
npm run dev
```

## Deploy

```
npm run db:remote
npm run deploy
```

## Isi game

Selam Samudra: game arcade kapal selam. Tembakan otomatis, tugasmu menghindar.

Kapal selam (menu Pesawat): Kolibri, Hiu, Paus, Siluman, Belut.
Tiap kapal punya nyawa, hitbox, kelincahan, dan peluru sendiri
(gelembung, harpun, gelembung besar tembus, torpedo pelacak, sengatan listrik).
Data dan pola tembakan ada di `src/ships.ts`.

Level (menu Level): 15 level, makin cepat dan padat. Bos di akhir level 5
(Anomali Ikan), 10 (Anomali Marlin), dan 15 (Anomali Kraken), lalu berulang
tiap 5 level dengan HP lebih besar. Level berikutnya terbuka setelah level
sebelumnya tamat. Atur musuh, kecepatan, dan HP bos di `src/levels.ts`.

Musuh: teri, ubur, nautilus, pemancing, barakuda, cumi, ranjau.
