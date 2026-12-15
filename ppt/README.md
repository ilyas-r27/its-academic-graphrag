# Presentasi

Slide dibangun dari kode, jadi angka di slide selalu sama dengan hasil evaluasi.

- `build_deck.js`: isi slide. Angka dibaca dari `report/results/*.json(l)`, gambar dari `report/figures/`.
- `apply_theme.js`: menulis warna dan font tema ke file .pptx setelah dibuat.
- Output: `GraphRAG-Peraturan-Akademik-ITS.pptx`.

```bash
cd ppt
npm install
npm run build
```

Jalankan ulang setelah script di `report/scripts/` menghasilkan angka atau gambar baru. Nama anggota di slide judul masih placeholder `[Nama anggota 1]`. Isi di `build_deck.js` atau langsung di PowerPoint.
