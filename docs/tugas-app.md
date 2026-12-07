# Konteks dan Tugas: Retrieval & App

File ini untuk anggota tim bagian **Retrieval & App**, dan untuk AI asisten yang membantunya (Claude Code, Cursor, Copilot, dll.). Berikan file ini ke AI kamu sebagai konteks awal, bersama `CLAUDE.md`, `docs/api.md`, dan `docs/schema.md`.

## Ringkasan project

Sistem tanya jawab Peraturan Akademik ITS (Peraturan Rektor No. 33 Tahun 2025) untuk mata kuliah RSBP. Pengetahuan disimpan sebagai knowledge graph Neo4j. LLM hanya antarmuka bahasa, **bukan sumber kebenaran**: setiap jawaban harus berasal dari pasal yang diambil dan menyebut nomor pasalnya. Aturan numerik yang pasti dijawab oleh rule engine Z3.

Penilaian mata kuliah berfokus pada *knowledge engineering*: akuisisi, validasi, representasi, inferensi, dan **penjelasan (explanation)**. Bagian app ini yang paling terlihat untuk aspek explanation.

## Yang sudah jadi (jangan dikerjakan ulang)

| Bagian | Status | Lokasi |
|---|---|---|
| Parse PDF + koreksi OCR 91 pasal (dicek ke gambar halaman) | Selesai | `kg/parse_pdf.py`, `data/corrections/PR33-2025.json` |
| Data hasil parse: 91 pasal, 358 ayat, 14 bab, 28 rujukan | Selesai | `data/processed/PR33-2025.json` |
| Load ke Neo4j | Selesai | `kg/load_graph.py` |
| Embedding lokal (`multilingual-e5-small`, dim 384) + vector index | Selesai | `kg/embed.py`, `kg/embeddings.py` |
| Retrieval `vector`, `hybrid`, `cypher` + jawaban LLM | Jalan, sudah diuji manual | `kg/retrieve.py` (`answer()`) |
| CLI | Jalan | `python -m kg.ask "..."` |
| Rule Z3 batas SKS (Pasal 51 ayat 2) | Jalan | `rules/sks_rules.py` |

Hasil uji manual: jawaban faktual benar dan menyebut pasal, pertanyaan di luar peraturan (UKT, siapa rektor) ditolak dengan "tidak ditemukan".

## Setup di laptop kamu

```powershell
git checkout main
git pull
python -m venv .venv
.venv\Scripts\activate
pip install --no-cache-dir -r requirements.txt
copy .env.example .env
```

Isi `.env`:
- `NEO4J_PASSWORD`: password database di Neo4j Desktop (buat instance baru, Start).
- LLM (Groq, gratis di console.groq.com):
  ```
  LLM_BASE_URL=https://api.groq.com/openai/v1
  LLM_API_KEY=gsk_...
  LLM_MODEL=openai/gpt-oss-120b
  ```

Lalu muat data (tidak perlu parse ulang):
```powershell
python -m kg.load_graph data/processed/PR33-2025.json
python -m kg.embed
python -m kg.ask "Berapa lama maksimal cuti akademik?"
```
Jawaban yang benar menyebut Pasal 74 (Sarjana 4 semester, Profesi 1, Magister 2, Doktor 3).

## Tugas kamu, urut prioritas

### 1. Backend FastAPI (`api/main.py`)

Implementasikan semua endpoint di `docs/api.md`: `/health`, `/ask`, `/pasal/{nomor}`, `/graph`, `/rules/sks`.

Selesai kalau:
- `uvicorn api.main:app --reload --port 8000` jalan, dan `/docs` (Swagger) menampilkan semua endpoint.
- Response persis mengikuti `docs/api.md`, termasuk `sources[].dikutip`.
- Error 503 saat Neo4j mati, 502 saat LLM gagal, bukan 500.
- `fastapi` dan `uvicorn` ditambahkan ke `requirements.txt`, alasannya ditulis di deskripsi PR (aturan repo: dependency baru harus ada alasan).

### 2. Frontend Next.js (`frontend/`)

Inisialisasi: hapus `frontend/README.md` (isinya sudah dipindah ke dokumen ini), lalu dari root repo `npx create-next-app@latest frontend`. Mulai dengan data mock dari contoh di `docs/api.md`, jadi tidak perlu menunggu backend selesai.

Fitur:
- **Chat**: input pertanyaan, pilihan mode (hybrid / vector / cypher), status loading (satu jawaban bisa beberapa detik), jawaban dirender sebagai markdown (ada tabel dan teks tebal).
- **Sumber**: pasal dengan `dikutip = true` tampil sebagai "Sumber"; sisanya dilipat sebagai "Pasal lain yang diambil". Setiap pasal bisa diklik untuk membuka isi lengkap per ayat (`GET /pasal/{nomor}`).
- **Visual subgraph**: graph dari `GET /graph` dengan warna per `type` (Pasal, Bab, Konsep) dan pasal `requested` lebih menonjol. Library saran: `react-force-graph-2d`.
- **Mode cypher**: tampilkan query `cypher` dalam blok kode yang bisa dilipat.
- **Kalkulator SKS**: input IPS → `POST /rules/sks`, tampilkan hasil + pasal sumber. Beri label jelas bahwa ini dari rule engine, bukan LLM.
- Teks antarmuka dalam Bahasa Indonesia.

Deploy nanti ke Vercel dengan *Root Directory* = `frontend`, env `NEXT_PUBLIC_API_URL` diarahkan ke backend.

### 3. Evaluasi (`eval/`)

- Bersama anggota tim Knowledge, isi `eval/questions.jsonl` dengan 30 sampai 50 pertanyaan. Formatnya ada di 3 baris contoh yang sudah ada. `pasal_acuan` harus dicek ke teks pasal, jangan dari ingatan.
- Jalankan `python -m eval.run_eval --no-answer` (retrieval saja, tanpa biaya LLM), lalu `python -m eval.run_eval`, dan nilai jawaban manual di CSV.
- Tulis analisis kesalahan: pertanyaan mana yang gagal, di mode apa, dan kenapa (retrieval salah atau LLM salah).

## Masalah yang sudah diketahui

1. `answer()["items"]` berisi semua pasal yang diambil, termasuk yang tidak dipakai di jawaban. Karena itu ada field `dikutip` di API.
2. Mode `hybrid` hampir sama dengan `vector`, karena node `Konsep` belum dimuat (dikerjakan tim Knowledge). Setelah konsep ada, `hybrid` dan `/graph` akan lebih kaya tanpa perlu ubah API.
3. Untuk tabel di Pasal 53 (beban SKS Magister bergantung jumlah sks kurikulum), LLM kadang menyederhanakan menjadi satu angka. Ini bahan analisis evaluasi, jangan ditutupi.
4. Pesan `HF_TOKEN` saat memuat model embedding hanya peringatan, aman diabaikan.

## Aturan repo yang wajib diikuti

- Jangan pernah commit `.env` atau API key.
- Semua setting dibaca di `kg/config.py`. Jangan membaca env var di tempat lain (kecuali `NEXT_PUBLIC_API_URL` di frontend).
- Semua panggilan LLM lewat `kg/llm.py`; API, CLI, dan eval semuanya lewat `kg.retrieve.answer()`.
- Query Cypher dari API dan Text2Cypher harus read-only.
- Jawaban harus menyebut pasal dan tidak boleh memakai pengetahuan di luar konteks.
- Kode dan identifier dalam bahasa Inggris; teks antarmuka dan dokumentasi dalam Bahasa Indonesia.
- Fungsi kecil-kecil; dependency baru harus ada alasannya di deskripsi PR.

## File yang menjadi bagianmu

`api/`, `frontend/`, `eval/`, `kg/retrieve.py`, `kg/llm.py`, `kg/ask.py`.

Jangan ubah tanpa koordinasi: `kg/parse_pdf.py`, `data/corrections/`, `data/processed/`, `kg/load_graph.py`, `rules/`, `ontology/`. Kalau perlu perubahan di sana, buka issue atau bilang ke anggota tim Knowledge.

## Workflow Git

- Kerja di branch sendiri, buka Pull Request ke `main`, minta review.
- `git pull origin main` sebelum mulai kerja.
- Kalau format API perlu berubah, ubah `docs/api.md` di PR yang sama dengan perubahan kodenya.
