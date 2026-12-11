# Spesifikasi API (FastAPI)

Kontrak antara backend Python dan frontend Next.js. Kalau format di sini berubah, ubah backend, frontend, dan file ini dalam PR yang sama.

- Base URL lokal: `http://localhost:8000`. Produksi (Vercel): `https://its-academic-graphrag.vercel.app/api` (lihat `docs/deploy.md`)
- Format: JSON, UTF-8
- Lokasi kode: `api/main.py` di root repo, dijalankan dengan `uvicorn api.main:app --reload --port 8000`
- CORS: origin yang diizinkan diatur lewat `API_CORS_ORIGINS` di `.env` (default `http://localhost:3000`, Next.js dev). Di Vercel frontend dan API satu domain, jadi CORS tidak dipakai.
- Frontend membaca base URL dari env `NEXT_PUBLIC_API_URL` (lokal `http://localhost:8000`, Vercel `/api`)

Aturan backend:
- `POST /ask` **wajib** memanggil `kg.retrieve.answer()`. Jangan menulis ulang logika retrieval di API.
- API tidak boleh memanggil LLM atau Neo4j dengan cara lain selain lewat modul di `kg/` (`kg.llm`, `kg.config.get_driver`).
- Semua query Neo4j di API bersifat read-only (`session.execute_read`).

---

## `GET /health`

Cek apakah API, Neo4j, dan konfigurasi LLM siap. Dipakai frontend untuk menampilkan status.

**Response 200**
```json
{
  "status": "ok",
  "neo4j": true,
  "llm_configured": true,
  "dokumen": ["PR33-2025"],
  "jumlah_pasal": 91
}
```
`status` bernilai `"degraded"` kalau `neo4j` atau `llm_configured` bernilai `false`.

---

## `POST /ask`

Pertanyaan bahasa alami → jawaban + pasal sumber.

**Request**
```json
{
  "question": "Berapa lama maksimal cuti akademik?",
  "mode": "hybrid",
  "k": 5,
  "doc": null,
  "include_context": false
}
```

| Field | Tipe | Wajib | Default | Keterangan |
|---|---|---|---|---|
| `question` | string | ya | | 3 sampai 500 karakter |
| `mode` | `"hybrid"` \| `"vector"` \| `"cypher"` | tidak | `"hybrid"` | |
| `k` | integer | tidak | `5` | 1 sampai 10, jumlah pasal awal dari vector search |
| `doc` | string \| null | tidak | `null` | batasi ke satu dokumen, mis. `"PR33-2025"` |
| `include_context` | boolean | tidak | `false` | sertakan teks konteks yang dikirim ke LLM (untuk debug) |

**Response 200**
```json
{
  "question": "Berapa lama maksimal cuti akademik?",
  "mode": "hybrid",
  "answer": "Maksimal lama cuti akademik tergantung jenjang ... (Pasal 74 ayat (2)).",
  "sources": [
    {
      "id": "PR33-2025:P74",
      "nomor": "74",
      "dokumen": "PR33-2025",
      "isi": "(1) Mahasiswa diperbolehkan mengajukan cuti ...",
      "score": 0.9389,
      "sumber": "vector",
      "dari": null,
      "dikutip": true
    },
    {
      "id": "PR33-2025:P29",
      "nomor": "29",
      "dokumen": "PR33-2025",
      "isi": "(1) Proses pembelajaran di ITS menggunakan ...",
      "score": null,
      "sumber": "rujukan",
      "dari": "PR33-2025:P33",
      "dikutip": false
    }
  ],
  "cypher": null,
  "error": null,
  "context": null,
  "elapsed_ms": 2140
}
```

| Field | Keterangan |
|---|---|
| `answer` | Jawaban LLM (markdown, bisa berisi tabel dan **tebal**). Kalau konteks kosong: `"Informasi tidak ditemukan di knowledge graph."` |
| `sources` | Semua pasal yang diambil retrieval, urut seperti dari `answer()["items"]`. Kosong untuk mode `cypher`. |
| `sources[].sumber` | Asal pasal: `"vector"` (hasil vector search), `"rujukan"` (lewat `MERUJUK_KE`), `"konsep"` (lewat `Konsep` yang sama) |
| `sources[].score` | Skor cosine untuk `sumber = "vector"`, `null` untuk yang lain |
| `sources[].dari` | id pasal asal perluasan graph, `null` untuk `vector` |
| `sources[].dikutip` | `true` kalau nomor pasal ini disebut di `answer` (regex `Pasal\s+(\d+[A-Z]?)`). Dihitung di API. Frontend menampilkan yang `dikutip` lebih dulu sebagai "Sumber", sisanya sebagai "Pasal lain yang diambil". |
| `cypher` | Query yang ditulis LLM, hanya untuk mode `cypher` |
| `error` | Pesan error Text2Cypher (query gagal / ditolak). Jawaban tetap dikirim. |
| `context` | Teks konteks, hanya kalau `include_context = true` |
| `elapsed_ms` | Waktu proses total |

**Error**

| Status | Kapan | Body |
|---|---|---|
| 422 | Validasi request gagal (mode salah, question kosong) | format bawaan FastAPI |
| 503 | Neo4j tidak bisa dihubungi | `{"detail": "Neo4j tidak tersedia"}` |
| 502 | Panggilan LLM gagal (kuota habis, key salah) | `{"detail": "LLM gagal: <pesan singkat>"}` |

Catatan: satu permintaan bisa butuh beberapa detik (embedding + LLM). Frontend wajib menampilkan status loading.

---

## `GET /pasal/{nomor}`

Detail satu pasal, untuk panel "lihat pasal" saat sumber diklik.

Query: `doc` (default `PR33-2025`).

**Response 200**
```json
{
  "id": "PR33-2025:P33",
  "nomor": "33",
  "dokumen": "PR33-2025",
  "bab": {"nomor": "IV", "judul": "PROSES PEMBELAJARAN"},
  "bagian_judul": "Semester Antara",
  "isi": "(1) Semester Antara sebagaimana diatur dalam Pasal 29 ayat (2) ...",
  "ayat": [
    {"id": "PR33-2025:P33:A1", "nomor": "1", "isi": "Semester Antara sebagaimana diatur dalam Pasal 29 ayat (2) ..."},
    {"id": "PR33-2025:P33:A4", "nomor": "4", "isi": "Beban perkuliahan setiap semester antara maksimum 9 (sembilan) sks."}
  ],
  "merujuk_ke": ["29"],
  "dirujuk_oleh": [],
  "konsep": []
}
```
`ayat` diurutkan numerik. `konsep` kosong sampai ekstraksi konsep dimuat. **404** kalau pasal tidak ada.

---

## `GET /graph`

Subgraph untuk visualisasi (react-force-graph atau sejenisnya), bagian *explanation* dari jawaban.

Query: `ids` = daftar id pasal dipisah koma, biasanya semua `sources[].id` dari `/ask`. Maksimal 20.

```
GET /graph?ids=PR33-2025:P74,PR33-2025:P72,PR33-2025:P33
```

Isi subgraph: pasal yang diminta + `Bab` induknya + pasal yang terhubung lewat `MERUJUK_KE` (satu langkah) + `Konsep` lewat `MENGATUR`.

**Response 200**
```json
{
  "nodes": [
    {"id": "PR33-2025:P33", "label": "Pasal 33", "type": "Pasal", "nomor": "33", "requested": true},
    {"id": "PR33-2025:P29", "label": "Pasal 29", "type": "Pasal", "nomor": "29", "requested": false},
    {"id": "PR33-2025:BAB-IV", "label": "BAB IV", "type": "Bab", "judul": "PROSES PEMBELAJARAN"},
    {"id": "konsep:Semester Antara", "label": "Semester Antara", "type": "Konsep"}
  ],
  "links": [
    {"source": "PR33-2025:P33", "target": "PR33-2025:P29", "type": "MERUJUK_KE"},
    {"source": "PR33-2025:P33", "target": "PR33-2025:BAB-IV", "type": "BAGIAN_DARI"},
    {"source": "PR33-2025:P33", "target": "konsep:Semester Antara", "type": "MENGATUR"}
  ]
}
```
Nama field `nodes` / `links` dan `source` / `target` sengaja mengikuti format react-force-graph. `requested = true` untuk pasal dari parameter `ids` (diberi warna lebih tegas di UI). Node `Konsep` tidak punya id di database, jadi id-nya dibuat `"konsep:" + nama`.

---

## `POST /rules/sks`

Aturan pasti lewat Z3 (`rules/sks_rules.max_sks`), bukan LLM.

**Request**
```json
{"ips": 3.2}
```
`ips`: angka 0.00 sampai 4.00.

**Response 200**
```json
{
  "ips": 3.2,
  "max_sks": 22,
  "sumber": "Pasal 51 ayat (2) Peraturan Rektor ITS No. 33 Tahun 2025",
  "catatan": "Berlaku untuk Program Sarjana dan Sarjana Terapan semester III dan seterusnya. Semester I dan II paling banyak 20 sks (Pasal 51 ayat (1))."
}
```
`sumber` diambil dari `rules.sks_rules.SOURCE`. **422** kalau `ips` di luar 0 sampai 4 atau Z3 tidak menghasilkan nilai tunggal.

---

## Contoh data mock untuk frontend

Selama backend belum jadi, frontend bisa memakai contoh response di atas sebagai mock (mis. `frontend/mocks/ask.json`). Isi pasal asli ada di `data/processed/PR33-2025.json` kalau butuh teks yang lebih realistis.
