# Inkubasi — peluang kerja & klien

[English](README.md) | Bahasa Indonesia

Laporan harian peluang freelance dan kerja remote yang **dikumpulkan otomatis**
(tanpa AI) dari feed publik: Remote OK, Remotive, The Muse, Arbeitnow,
We Work Remotely, Hacker News "Who is hiring", dan Reddit r/forhire.
Setiap posting diberi skor kata kunci (cocok skill +3, remote +2, ada nominal
bayaran +2, istilah freelance +1); posting dengan skor 4 ke atas disimpan,
20 teratas ditampilkan.

- **Jadwal**: hanya GitHub Actions di runner milik GitHub, sekali sehari pukul
  07.00 WIB (00.00 UTC; GitHub bisa menundanya beberapa menit). Tanpa request AI.
- **Laporan terbaru**: [`reports/LATEST.md`](reports/LATEST.md). Setiap commit
  adalah satu run; git menyimpan riwayatnya, jadi file tidak menumpuk.
- **Status sumber**: selalu ada di bagian bawah laporan, jadi feed yang terus
  gagal mudah terlihat.

Dibangun sekali, berjalan sendiri. Perawatan: cek status sumber tiap minggu;
kalau sebuah feed berubah, perbaiki [`bin/incubate.mjs`](bin/incubate.mjs).

Menjalankan secara lokal (Node.js 20+, tanpa dependensi):

```bash
node bin/incubate.mjs --out reports/LATEST.md
```

Keamanan: lihat [SECURITY.md](SECURITY.md) (dalam bahasa Inggris).
