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

Pesawat (menu Pesawat): Kolibri, Elang, Badai, Siluman, Petir.
Tiap pesawat punya nyawa, hitbox, kelincahan, dan jenis peluru sendiri
(panah, jarum, plasma tembus, rudal pelacak, petir gelombang).
Data dan pola tembakan ada di `src/ships.ts`.

Level (menu Level): 8 level, bos di level 4 dan 8, lalu lanjut tanpa batas
(bos tiap 4 level). Level berikutnya terbuka setelah level sebelumnya tamat.
Atur durasi, musuh, dan kecepatan tiap level di `src/levels.ts`.

Musuh: serpihan, ubur, nautilus, pemancing, barakuda, cumi, ranjau.

