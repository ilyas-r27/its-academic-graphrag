# Presentasi

Slide dibangun dari kode, jadi angka di slide selalu sama dengan hasil evaluasi. Teks slide dalam bahasa Inggris.

- `build_deck.js`: isi slide. Angka dibaca dari `report/results/*.json(l)` (evaluasi jawaban memakai `answers_*_haiku.jsonl` dan pembanding Groq `answers_hybrid.jsonl`), gambar dari `report/figures/`.
- `apply_theme.js`: menulis warna dan font tema ke file .pptx setelah dibuat.
- `assets/logo_informatika.png`: logo Departemen Teknik Informatika di pojok kanan atas, diambil dari template departemen.
- Output: `GraphRAG-Peraturan-Akademik-ITS.pptx`.

```bash
cd ppt
npm install
npm run build
```

Jika file .pptx sedang terbuka di PowerPoint, tulis ke lokasi lain dengan `DECK_OUT=path/lain.pptx node build_deck.js`. Jalankan ulang setelah script di `report/scripts/` menghasilkan angka atau gambar baru.

Gaya mengikuti template departemen: slide putih, aksen biru `3A6AD6`, font Arial, dan navbar di bawah. Navbar ada di layout per bagian (Background, Preprocessing, Graph, Validation, Retrieval, Evaluation, Application, Conclusion), jadi bagian yang aktif otomatis tersorot.
