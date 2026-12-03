# PRD: Sistem Tanya Jawab Peraturan Akademik ITS (GraphRAG)

| | |
|---|---|
| Mata kuliah | Rekayasa Sistem Berbasis Pengetahuan (RSBP), ITS |
| Tim | 2 orang (Knowledge, Retrieval & App) |
| Status | Draft v1 |
| Sumber pengetahuan | Peraturan Rektor ITS No. 33 Tahun 2025 tentang Peraturan Akademik |

## 1. Latar belakang

Peraturan akademik ITS panjang (91 pasal, 14 bab) dan saling merujuk antar pasal. Mahasiswa dan dosen wali sering butuh jawaban cepat untuk pertanyaan seperti batas SKS, cuti akademik, atau evaluasi studi, tetapi harus membaca PDF hasil scan secara manual.

Chatbot LLM biasa tidak cocok karena bisa mengarang jawaban (halusinasi) dan tidak menyebut sumber. Project ini membangun sistem berbasis pengetahuan: isi peraturan direpresentasikan sebagai knowledge graph, LLM hanya menjadi antarmuka bahasa, dan aturan yang pasti dijawab oleh rule engine.

## 2. Tujuan

1. Menjawab pertanyaan tentang peraturan akademik dalam Bahasa Indonesia, **selalu dengan sitasi pasal**.
2. Tidak menjawab di luar isi peraturan. Jika konteks tidak cukup, sistem mengatakan tidak tahu.
3. Aturan numerik yang pasti (mis. batas SKS berdasarkan IPS) dijawab secara deterministik, bukan oleh LLM.
4. Menunjukkan siklus rekayasa pengetahuan secara lengkap untuk penilaian mata kuliah.

### Pemetaan ke materi RSBP

| Aktivitas KE | Implementasi |
|---|---|
| Knowledge acquisition | Parsing PDF (OCR) + ekstraksi konsep dengan LLM |
| Knowledge validation | Koreksi OCR manual terhadap gambar halaman PDF, review konsep, evaluasi `eval/` |
| Knowledge representation | Ontology (Protégé) + knowledge graph Neo4j |
| Inferencing | Graph traversal, Text2Cypher, rule Z3 |
| Explanation | Jawaban menyebut pasal sumber + visual subgraph |

## 3. Pengguna

| Pengguna | Kebutuhan |
|---|---|
| Mahasiswa | Jawaban cepat dan jelas soal aturan yang berlaku untuk dirinya |
| Dosen wali / tendik | Rujukan pasal yang tepat saat memberi arahan |
| Penilai (dosen RSBP) | Melihat proses KE: sumber, validasi, representasi, penalaran, penjelasan |

## 4. Ruang lingkup

**Termasuk:**
- Peraturan Rektor No. 33 Tahun 2025 (versi utama).
- Peraturan Rektor No. 18 Tahun 2023 sebagai pembanding dan relasi `MENGGANTIKAN` (opsional, minggu 3).
- CLI, API, dan web chat sederhana.

**Tidak termasuk:**
- Data pribadi mahasiswa atau integrasi dengan sistem akademik ITS (SIAKAD/FRS).
- Peraturan di luar peraturan akademik (keuangan, kemahasiswaan, dll.).
- Nasihat yang tidak bersumber dari pasal.

## 5. Kebutuhan fungsional

| ID | Kebutuhan | Prioritas | Status |
|---|---|---|---|
| F1 | Parse PDF peraturan menjadi Bab > Pasal > Ayat + rujukan antar pasal, dengan koreksi OCR yang tercatat dan bisa diulang | Wajib | Selesai |
| F2 | Memuat hasil parse ke Neo4j secara idempoten (`MERGE`) | Wajib | Selesai |
| F3 | Ekstraksi konsep per pasal dengan LLM, direview manual sebelum dimuat (`MENGATUR`) | Wajib | Belum |
| F4 | Embedding pasal + vector index | Wajib | Belum |
| F5 | Retrieval tiga mode: `vector`, `hybrid` (vector + perluasan graph), `cypher` (Text2Cypher read-only) | Wajib | Kode ada, belum diuji |
| F6 | Jawaban LLM hanya dari konteks yang diambil, wajib menyebut nomor pasal | Wajib | Kode ada, belum diuji |
| F7 | Rule engine Z3 untuk aturan pasti, dimulai dari batas SKS (Pasal 51), termasuk cek konsistensi | Wajib | Sebagian (Pasal 51 ayat 2) |
| F8 | Evaluasi: 30–50 pertanyaan uji dengan pasal acuan, metrik hit@k per mode + nilai jawaban manual | Wajib | Kerangka ada (3 pertanyaan draft) |
| F9 | API FastAPI `/ask` yang memanggil `kg.retrieve.answer` | Wajib | Belum |
| F10 | Web chat (Next.js) dengan daftar pasal sumber dan visual subgraph | Sebaiknya | Belum |
| F11 | Perbandingan versi 2023 vs 2025 ("apa yang berubah") | Opsional | Belum |

### Contoh interaksi

> **Pertanyaan:** IPS saya 3,2, maksimal boleh ambil berapa SKS semester depan?
>
> **Jawaban:** Maksimal 22 sks (IPS 3,00 sampai kurang dari 3,50). Sumber: Pasal 51 ayat (2).

> **Pertanyaan:** Kapan semester antara boleh diambil?
>
> **Jawaban:** Semester Antara dapat diambil oleh mahasiswa yang berpotensi terkena evaluasi batas waktu studi, paling banyak 9 sks dan 8 minggu. Sumber: Pasal 33 ayat (3), (4), (5).

## 6. Kebutuhan non-fungsional

- **Keterlacakan:** setiap jawaban menyertakan id pasal; setiap koreksi data tercatat di `data/corrections/`.
- **Keamanan:** Text2Cypher hanya boleh membaca (`WRITE_PATTERN` guard + `execute_read`); API key tidak pernah di-commit.
- **Akurasi data:** angka di `rules/` harus berasal dari pasal yang dikutip, bukan dari ingatan.
- **Biaya:** bisa jalan dengan embedding lokal dan LLM gratis/murah (endpoint OpenAI-compatible: Groq, OpenRouter, Ollama).
- **Bahasa:** antarmuka dan dokumentasi dalam Bahasa Indonesia; kode dalam bahasa Inggris.

## 7. Arsitektur

```
Indexing (sekali)
  PDF -> parse_pdf (+ koreksi OCR) -> load_graph (Neo4j)
      -> extract_concepts (LLM, review manual) -> embed (vector index)

Query (tiap pertanyaan)
  Pertanyaan -> retrieval (vector | hybrid | cypher) -> konteks pasal -> LLM -> jawaban + pasal
  Aturan pasti (mis. batas SKS) -> rules/ (Z3)
```

Skema graph lengkap ada di [`docs/schema.md`](schema.md).

## 8. Status data saat ini

| Item | Jumlah |
|---|---|
| Pasal | 91 |
| Ayat | 358 |
| Bab | 14 |
| Rujukan antar pasal (`MERUJUK_KE`) | 28 |
| Pasal yang diketik ulang dari gambar halaman | 60 |

Semua sudah dimuat ke Neo4j (Neo4j Desktop).

## 9. Metrik keberhasilan

| Metrik | Target |
|---|---|
| hit@5 retrieval (mode terbaik) | ≥ 80% |
| Jawaban benar (nilai manual) | ≥ 75% |
| Jawaban dengan sitasi pasal | 100% |
| Pertanyaan di luar peraturan yang ditolak dengan benar | ≥ 90% |
| Hasil rule Z3 sesuai pasal | 100% |

Perbandingan `vector` vs `hybrid` vs `cypher` menjadi bahan utama analisis di laporan.

## 10. Rencana dan pembagian kerja

| Minggu | Orang A: Knowledge | Orang B: Retrieval & App |
|---|---|---|
| 1 | Parse + koreksi PDF 2025, load Neo4j (selesai), rancang ontology | Setup `.env`, embedding, mode `vector` dan `hybrid` di CLI |
| 2 | Ekstraksi + review konsep, rule Z3 lain dari pasal asli | Mode `cypher`, mulai pertanyaan uji |
| 3 | Versi 2023 + `MENGGANTIKAN` | Evaluasi tiga mode, error analysis |
| 4 | Laporan | FastAPI + Next.js, slide demo |

Bersama: 30–50 pertanyaan uji di `eval/questions.jsonl`.

## 11. Risiko

| Risiko | Mitigasi |
|---|---|
| Teks OCR salah dan mengubah arti (mis. "dan" terbaca untuk "dari") | Koreksi manual dicek ke gambar halaman, tercatat di `data/corrections/` |
| LLM mengarang jawaban | Prompt membatasi ke konteks, wajib sitasi, aturan pasti lewat Z3 |
| Text2Cypher menghasilkan query salah | Mode read-only, fallback ke `hybrid` |
| Konsep hasil LLM tidak konsisten | Review manual sebelum dimuat, ontology sebagai acuan nama konsep |
| Kuota API LLM gratis habis | Endpoint bisa diganti lewat `.env`, evaluasi retrieval tanpa LLM (`--no-answer`) |
