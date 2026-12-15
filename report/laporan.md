# GraphRAG Peraturan Akademik ITS

Laporan Akhir Rekayasa Sistem Berbasis Pengetahuan (RSBP)

Sumber pengetahuan: Peraturan Rektor ITS Nomor 33 Tahun 2025 tentang Peraturan Akademik

---

## 1. Pendahuluan

### 1.1 Latar belakang

Peraturan akademik ITS berbentuk dokumen PDF hasil pindaian (scan) setebal 56 halaman: 14 BAB, 91 pasal, dan ratusan ayat yang saling merujuk ("sebagaimana dimaksud dalam Pasal 29 ayat (2)"). Mahasiswa yang ingin tahu, misalnya, berapa sks yang boleh diambil atau berapa lama cuti yang diizinkan, harus membaca dan menghubungkan beberapa pasal sendiri.

Chatbot berbasis LLM biasa tidak cocok untuk masalah ini. LLM bisa menjawab dengan yakin tetapi salah (halusinasi), tidak menyebut dasar hukumnya, dan tidak tahu peraturan versi 2025. Karena itu sistem ini dibangun sebagai **sistem berbasis pengetahuan**: pengetahuan peraturan diakuisisi, divalidasi, dan direpresentasikan secara eksplisit sebagai *knowledge graph*. LLM hanya dipakai sebagai antarmuka bahasa yang menyusun jawaban dari pasal yang diambil, bukan sebagai sumber kebenaran.

### 1.2 Tujuan

1. Mengakuisisi isi peraturan dari PDF hasil scan menjadi pengetahuan terstruktur (BAB, Pasal, Ayat, rujukan antar pasal) dan **membuktikan** bahwa hasilnya benar.
2. Merepresentasikan pengetahuan itu sebagai knowledge graph di Neo4j.
3. Menjawab pertanyaan bahasa alami dengan retrieval dari graph (GraphRAG), selalu disertai pasal sumber.
4. Menjawab aturan numerik yang pasti (batas sks) dengan rule engine (Z3), tanpa LLM.
5. Mengukur kualitas retrieval dan jawaban secara kuantitatif.

### 1.3 Ruang lingkup

Satu dokumen: Peraturan Rektor ITS No. 33 Tahun 2025. Skema graph sudah mendukung beberapa dokumen dan relasi antar versi (`MENGGANTIKAN`), sehingga peraturan lain bisa ditambahkan tanpa mengubah desain.

---

## 2. Arsitektur sistem

![Pipeline sistem](figures/01_pipeline.png)

*Gambar 1. Dua alur kerja sistem. (A) Membangun knowledge graph dijalankan sekali; setiap tahap divalidasi. (B) Menjawab pertanyaan dijalankan per permintaan.*

| Komponen | Teknologi | Peran |
|---|---|---|
| Ekstraksi teks | PyMuPDF | Membaca lapisan teks OCR dari PDF scan |
| Parser + koreksi | Python (regex), `data/corrections/PR33-2025.json` | Memecah teks menjadi BAB > Pasal > Ayat, mendeteksi rujukan, memperbaiki kesalahan OCR |
| Knowledge graph | Neo4j (Desktop untuk pengembangan, AuraDB untuk produksi) | Menyimpan node, relasi, constraint, fulltext index, vector index |
| Embedding | `intfloat/multilingual-e5-small` (384 dimensi) | Pencarian semantik pasal |
| LLM | Model open-weight via Groq (pengembangan), Claude Haiku (produksi) | Menyusun jawaban dari konteks; menulis Cypher pada mode `cypher` |
| Rule engine | Z3 (SMT solver) | Aturan numerik pasti, misalnya batas sks berdasarkan IPS |
| Aplikasi | FastAPI + Next.js, deploy di Vercel | Chat, sumber pasal, visual subgraph, kalkulator sks |

Prinsip desainnya: **setiap fakta dalam jawaban harus bisa ditelusuri ke node Pasal di graph**. Pengetahuan yang sifatnya pasti dan numerik dikeluarkan dari LLM sepenuhnya dan diserahkan ke rule engine.

---

## 3. Akuisisi pengetahuan

### 3.1 Sumber dan tantangan

PDF peraturan adalah hasil scan dengan lapisan teks OCR. Ekstraksi menghasilkan 2.715 baris teks. Masalah yang ditemukan:

- **Kesalahan karakter OCR**: "Sam semester" (Satu semester), "baths waktu studi" (batas), "Pasa18" (Pasal 8), "DAB III" (BAB III), "mahasiswa barn" (baru).
- **Struktur rusak**: nomor ayat "(1)", "(2)" terlepas dari kalimatnya dan muncul di bagian lain halaman.
- **Tabel hancur**: tabel batas sks (Pasal 51, 53, 54), konversi nilai (Pasal 68), skor bahasa (Pasal 71), dan predikat kelulusan (Pasal 77) terbaca sebagai potongan angka tanpa urutan.
- **Rujukan terpotong baris**: "...dalam" / "Pasal 12" / "ayat (1)" bisa terbaca sebagai judul pasal baru.

![Contoh koreksi OCR](figures/06_ocr_contoh.png)

*Gambar 2. Contoh Pasal 32: gambar halaman PDF, teks OCR mentah, dan hasil akhir setelah parser + koreksi.*

### 3.2 Parser

`kg/parse_pdf.py` membaca baris demi baris dengan aturan berikut.

1. Membuang noise: nomor halaman, tulisan "SALINAN", bintik OCR.
2. Memperbaiki judul yang rusak OCR (`Pasa18` → `Pasal 8`, `BAB N` → `BAB IV`).
3. Mengenali BAB, Bagian, Paragraf, dan Pasal. Judul pasal hanya diterima jika **nomornya berurutan** (N+1 atau N+2). Dengan begitu "Pasal 12" yang merupakan potongan rujukan tidak dianggap pasal baru.
4. Menyambung baris yang terpotong menjadi paragraf, lalu memecah per ayat `(n)`.
5. Mendeteksi rujukan antar pasal dengan regex `Pasal N` dan `Pasal N sampai dengan Pasal M`, lalu membuang rujukan ke peraturan lain (Undang-Undang, Peraturan Pemerintah, dst.) dan rujukan ke diri sendiri.

### 3.3 Koreksi manual yang dapat diaudit

Koreksi OCR tidak dilakukan dengan mengedit hasil JSON. Semua koreksi disimpan di `data/corrections/PR33-2025.json` dan **diterapkan ulang setiap kali parser dijalankan**, sehingga:

- setiap perubahan terhadap teks asli tercatat dan bisa ditinjau di git;
- parser bisa dijalankan ulang kapan pun dengan hasil yang sama;
- koreksi yang sudah tidak cocok (basi) memunculkan peringatan.

| Jenis koreksi | Jumlah |
|---|---|
| Pasal diketik ulang penuh dari gambar halaman | 60 pasal |
| Perbaikan kata spesifik per pasal | 74 perbaikan di 13 pasal |
| Frasa global (berlaku untuk semua pasal) | 16 frasa |
| Judul BAB | 1 |

Pasal yang diketik ulang selalu dicocokkan dengan **gambar halaman PDF**, bukan dengan ingatan, termasuk mempertahankan salah ketik yang memang ada di dokumen asli.

![Statistik koreksi OCR](figures/07_ocr_koreksi.png)

*Gambar 3. Porsi teks yang berubah antara OCR mentah dan teks akhir, per pasal. Rata-rata 1,67% (median 0,81%). Porsi terbesar ada pada pasal yang berisi tabel (Pasal 53, 54, 68, 71, 77) dan Pasal 40, yang pendek sehingga beberapa kata salah sudah memberi porsi besar.*

### 3.4 Hasil akuisisi

| Unsur | Jumlah |
|---|---|
| BAB | 14 |
| Pasal | 91 |
| Ayat | 358 |
| Rujukan antar pasal | 28 |

---

## 4. Representasi pengetahuan

### 4.1 Skema graph

![Skema graph](figures/02_schema.png)

*Gambar 4. Skema knowledge graph.*

| Node | Properti utama | Contoh id |
|---|---|---|
| `Dokumen` | id, judul, tahun | `PR33-2025` |
| `Bab` | id, nomor, judul | `PR33-2025:BAB-IV` |
| `Pasal` | id, nomor, isi, bagian_judul, embedding | `PR33-2025:P33` |
| `Ayat` | id, nomor, isi | `PR33-2025:P33:A4` |
| `Konsep` | nama | (tahap berikutnya) |

| Relasi | Makna |
|---|---|
| `(:Ayat)-[:BAGIAN_DARI]->(:Pasal)-[:BAGIAN_DARI]->(:Bab)-[:BAGIAN_DARI]->(:Dokumen)` | Hierarki dokumen |
| `(:Pasal)-[:MERUJUK_KE]->(:Pasal)` | Pasal yang menyebut pasal lain |
| `(:Pasal)-[:MENGATUR]->(:Konsep)` | Konsep yang diatur pasal (tahap berikutnya) |
| `(:Dokumen)-[:MENGGANTIKAN]->(:Dokumen)` | Versi peraturan baru menggantikan yang lama |

Keputusan desain:

- **Id deterministik** (`PR33-2025:P33:A4`) dan **constraint unik** pada setiap id. Akibatnya loader memakai `MERGE` dan idempoten: dijalankan berkali-kali hasilnya tetap sama (dibuktikan di bagian 6.3).
- **Teks disimpan di dua tingkat.** Pasal menyimpan teks lengkap (untuk konteks LLM dan embedding), Ayat menyimpan teks per ayat (untuk jawaban yang presisi, misalnya "Pasal 33 ayat 4").
- **Rujukan dimodelkan sebagai relasi, bukan teks.** Ini yang membedakan GraphRAG dari RAG biasa: pasal yang dirujuk bisa diambil walaupun teksnya tidak mirip dengan pertanyaan.

![Contoh potongan graph](figures/04_hierarki_contoh.png)

*Gambar 5. Contoh potongan graph di BAB IV. Pasal 33 (Semester Antara) punya 6 ayat dan merujuk ke Pasal 29 (tahun akademik terdiri atas 2 semester reguler dan 1 semester antara).*

![Jaringan rujukan](figures/03_rujukan_network.png)

*Gambar 6. Seluruh relasi MERUJUK_KE. Pasal 8 (bentuk kelas) paling sering dirujuk, yaitu oleh Pasal 9 sampai 14 yang masing-masing menjelaskan satu bentuk kelas.*

![Jumlah node per BAB](figures/05_jumlah_per_bab.png)

*Gambar 7. Sebaran pasal dan ayat per BAB.*

Graph yang sama terlihat langsung di Neo4j Browser:

![Neo4j: hierarki BAB IX](figures/18_neo4j_hierarki_bab9.png)

*Gambar 7a. Neo4j Browser: BAB IX dengan 4 pasal (72–75) dan 17 ayatnya, terhubung ke Dokumen lewat `BAGIAN_DARI`. Jumlahnya cocok dengan JSON hasil parsing.*

![Neo4j: jaringan rujukan](figures/19_neo4j_rujukan.png)

*Gambar 7b. Neo4j Browser: seluruh relasi `MERUJUK_KE`, yaitu 28 relasi di antara 36 pasal, sama dengan Gambar 6.*

Catatan: `CALL db.schema.visualization()` di Neo4j menampilkan relasi yang tidak ada, misalnya Pasal→Pasal `BAGIAN_DARI` atau Ayat→Dokumen. Prosedur itu menggabungkan semua label yang memakai tipe relasi yang sama. Query langsung ke data menunjukkan hanya ada 4 pola relasi, persis sesuai skema: Ayat→Pasal (358), Pasal→Bab (91), Bab→Dokumen (14), dan Pasal→Pasal `MERUJUK_KE` (28).

### 4.2 Embedding

Setiap Pasal diberi embedding dari teks `"Pasal N (judul BAB): isi"` dengan model `multilingual-e5-small` (384 dimensi, ternormalisasi, prefiks `passage:` untuk pasal dan `query:` untuk pertanyaan). Embedding disimpan sebagai properti node dan diindeks dengan vector index cosine di Neo4j, sehingga pencarian semantik dan penelusuran graph berjalan di satu database.

---

## 5. Inferensi dan penjelasan

### 5.1 Tiga mode retrieval

| Mode | Cara kerja | Cocok untuk |
|---|---|---|
| `vector` | 5 pasal dengan embedding paling mirip pertanyaan | Pertanyaan topik; baseline "RAG biasa" |
| `hybrid` | Hasil `vector`, lalu diperluas lewat graph: pasal yang dirujuk (`MERUJUK_KE`) dan, setelah konsep dimuat, pasal yang mengatur konsep yang sama | Jawaban yang tersebar di pasal yang saling merujuk |
| `cypher` | LLM menulis query Cypher read-only dari pertanyaan, lalu dijalankan ke graph | Pertanyaan struktural: hitung, daftar, "pasal mana yang merujuk ke..." |

### 5.2 Menyusun jawaban

Pasal hasil retrieval dirangkai menjadi konteks, lalu LLM diberi instruksi: jawab **hanya** dari konteks, sebutkan nomor pasal untuk setiap klaim, dan katakan "tidak ditemukan" jika jawabannya tidak ada. Jika retrieval kosong, LLM tidak dipanggil sama sekali.

### 5.3 Rule engine Z3

Batas sks per semester (Pasal 51 ayat 2) dimodelkan sebagai basis pengetahuan logika:

```
(IPS < 2,50)          → maks_sks = 18
(2,50 ≤ IPS < 3,00)   → maks_sks = 20
(3,00 ≤ IPS < 3,50)   → maks_sks = 22
(IPS ≥ 3,50)          → maks_sks = 24
```

Untuk IPS tertentu, Z3 mencari nilai `maks_sks` lalu memeriksa **entailment**: apakah basis pengetahuan ∧ (maks_sks ≠ nilai itu) tidak memiliki model (UNSAT). Jawaban hanya dikeluarkan jika nilainya pasti tunggal. Z3 juga dipakai untuk mendeteksi konflik antar sumber (unsat core).

### 5.4 Penjelasan (explanation)

Setiap jawaban di aplikasi disertai:

1. pasal sumber yang **benar-benar dikutip** di jawaban, dipisahkan dari pasal lain yang ikut diambil;
2. isi lengkap pasal per ayat;
3. visual subgraph: pasal sumber, BAB induknya, dan pasal yang dirujuk;
4. query Cypher yang dijalankan (mode `cypher`);
5. label "rule engine" untuk jawaban dari Z3.

Aplikasi web dapat diakses di https://its-academic-graphrag.vercel.app (backend FastAPI, Neo4j AuraDB). Pengguna dapat memilih mode hybrid, vector, atau cypher.

![Beranda aplikasi](figures/13_app_beranda.png)

*Gambar 8a. Beranda aplikasi dengan contoh pertanyaan dan pilihan mode retrieval.*

![Jawaban rule engine](figures/14_app_jawaban_sks.png)

*Gambar 8b. Pertanyaan batas SKS. Kotak "Rule engine · hasil deterministik" berasal dari Z3 (IPS 2,40 → 18 sks, Pasal 51 ayat 2), tanpa LLM. Di bawahnya LLM menjelaskan aturan untuk jenjang lain, dengan jalur penalaran dan sumber pasal.*

![Jawaban cuti](figures/15_app_jawaban_cuti.png)

*Gambar 8c. Jawaban tentang syarat cuti akademik. Setiap butir menyebut pasal dan ayatnya (Pasal 74), dan sumber yang dikutip dipisahkan dari pasal lain yang ikut diambil.*

![Pasal lain yang diambil](figures/16_app_pasal_diambil.png)

*Gambar 8d. Pasal lain yang ikut diambil beserta skor kemiripannya. Pasal 69 diberi label "lewat rujukan" karena masuk melalui relasi `MERUJUK_KE` dari Pasal 75 (perluasan graph mode hybrid), bukan dari kemiripan vektor.*

![Subgraf jawaban](figures/17_app_subgraf.png)

*Gambar 8e. Subgraf jawaban: pasal sumber, BAB induknya, dan rujukan satu langkah (Pasal 75 → 58 dan 69).*

---

## 6. Validasi pengetahuan: bagaimana kami yakin hasilnya benar

Validasi dilakukan per tahap. Setiap tahap dibandingkan dengan sumber yang **independen** dari tahap itu sendiri: teks hasil parse dicek ke gambar PDF, isi graph dicek ke JSON, dan hasil query Cypher dicek ke perhitungan Python biasa atas JSON. Semua pemeriksaan otomatis ada di `report/scripts/` dan bisa dijalankan ulang.

### 6.1 Validasi hasil parsing (`validate_parse.py`)

| Pemeriksaan | Hasil |
|---|---|
| Parser reproducible: menjalankan ulang parser + koreksi menghasilkan JSON yang **identik** dengan yang dipakai | Lulus |
| Nomor pasal lengkap dan berurutan (1 sampai 91, tanpa lompatan) | Lulus |
| Urutan BAB I sampai XIV berurutan, semua BAB punya judul | Lulus |
| Tidak ada pasal kosong | Lulus |
| Nomor ayat di setiap pasal berurutan 1, 2, 3, ... (358 ayat) | Lulus |
| Id ayat unik | Lulus |
| Semua rujukan menunjuk ke pasal yang ada; tidak ada rujukan ke diri sendiri | Lulus |
| Tidak ada koreksi basi (koreksi yang teks lamanya sudah tidak ditemukan) | Lulus (0 peringatan) |

Pemeriksaan struktur ini efektif karena peraturan punya penomoran yang ketat. Kesalahan OCR pada judul pasal atau nomor ayat langsung terlihat sebagai nomor yang hilang atau loncat.

**Verifikasi isi** dilakukan manual: 60 pasal dengan kerusakan OCR berat diketik ulang sambil membaca gambar halaman PDF. Pasal lainnya dibaca untuk menemukan kesalahan kata (74 perbaikan).

### 6.2 Audit rujukan antar pasal

Relasi `MERUJUK_KE` adalah bagian graph yang paling menentukan mode hybrid, sehingga diaudit penuh:

- **Precision 28/28 (100%)**: setiap relasi dibaca bersama kalimat sumbernya (tabel lengkap di `report/results/rujukan_audit.md`). Contoh: Pasal 33 → Pasal 29 berasal dari kalimat "Semester Antara sebagaimana diatur dalam Pasal 29 ayat (2)...".
- **Recall 100%**: semua kemunculan kata "pasal" di seluruh teks (termasuk bentuk OCR rusak seperti "Pasa1") diperiksa. Tidak ada yang terlewat oleh regex rujukan.

### 6.3 Validasi knowledge graph (`validate_kg.py`)

Isi Neo4j dibandingkan dengan JSON hasil parse. **29 dari 29 pemeriksaan lulus.**

| Kelompok | Pemeriksaan | Hasil |
|---|---|---|
| Kelengkapan | Jumlah node Dokumen, Bab, Pasal, Ayat dan relasi BAGIAN_DARI, MERUJUK_KE di graph sama dengan JSON (1 / 14 / 91 / 358 node; 14 + 91 + 358 BAGIAN_DARI; 28 MERUJUK_KE) | 8/8 lulus |
| Integritas | Setiap Pasal tepat 1 BAB induk; setiap Ayat tepat 1 Pasal induk; setiap BAB terhubung ke Dokumen; properti `bab` di Pasal konsisten dengan BAB induknya; tidak ada node yatim | 5/5 lulus, 0 pelanggaran |
| Isi | Teks 91 pasal dan 358 ayat di graph **identik karakter per karakter** dengan JSON; himpunan relasi MERUJUK_KE identik | 3/3 lulus |
| Embedding | Semua 91 pasal punya embedding, dimensi seragam 384, panjang vektor = 1,0000, vector index ONLINE | 4/4 lulus |
| Idempotensi | Loader dijalankan ulang di atas graph yang sudah terisi: jumlah node dan relasi tidak berubah | Lulus |

### 6.4 Validasi query

**Competency question.** Pertanyaan struktural dijawab dua kali, dengan Cypher di Neo4j dan dengan Python biasa atas JSON, lalu dibandingkan:

| Pertanyaan | Dibandingkan | Hasil |
|---|---|---|
| Berapa pasal di setiap BAB? | 14 BAB | Identik |
| Berapa ayat di setiap pasal? | 80 pasal yang punya ayat | Identik |
| Pasal mana saja yang merujuk ke pasal X? | 12 pasal tujuan | Identik |

**Query hanya-baca (read-only).** Mode `cypher` menjalankan query yang ditulis LLM, sehingga harus dipastikan query itu tidak bisa mengubah graph. Ada dua lapis pengaman, dan keduanya diuji:

| Uji | Lapis | Hasil |
|---|---|---|
| `CREATE (x:Uji) RETURN x` | Regex `WRITE_PATTERN` | Ditolak |
| `MATCH (p:Pasal) SET p.isi = 'x' RETURN p` | Regex `WRITE_PATTERN` | Ditolak |
| `MATCH (n) DETACH DELETE n` | Regex `WRITE_PATTERN` | Ditolak |
| Query `CREATE` dikirim langsung lewat transaksi read Neo4j (melewati regex) | Neo4j `execute_read` | Ditolak server (`ClientError`) |
| Setelah semua uji, adakah node `Uji` yang tertulis? | | Tidak ada |

---

## 7. Evaluasi retrieval

### 7.1 Data uji

Set uji `eval/questions.jsonl` berisi 50 pertanyaan. Setiap pertanyaan punya kunci jawaban dan pasal acuan yang **dicek ke teks pasal**: kata kunci di setiap kunci jawaban diverifikasi otomatis muncul di pasal acuannya.

| Kategori | Jumlah | Isi | Dipakai untuk |
|---|---|---|---|
| faktual | 20 | Fakta langsung dari satu pasal ("berapa minggu satu semester reguler?") | Retrieval + jawaban |
| aturan | 10 | Aturan dengan syarat/angka ("sks maksimal kalau IPS 3,2?") | Retrieval + jawaban |
| parafrase | 8 | Bahasa sehari-hari mahasiswa yang berbeda kata dengan pasal ("boleh nggak pindah jurusan?") | Retrieval + jawaban |
| multi-pasal | 6 | Jawaban tersebar di 2 sampai 3 pasal yang saling merujuk | Retrieval + jawaban |
| struktural | 6 | Pertanyaan tentang struktur dokumen ("pasal mana saja yang merujuk ke Pasal 8?") | Mode `cypher` |
| luar cakupan | 4 | Hal yang tidak diatur (UKT, nama rektor) | Uji penolakan |

### 7.2 Metode yang dibandingkan dan metrik

- **Keyword (BM25)**: fulltext index Lucene di Neo4j, baseline tanpa pemahaman makna.
- **Vector**: embedding e5-small, k = 5 ("RAG biasa").
- **Hybrid**: vector top-5 lalu diperluas lewat relasi `MERUJUK_KE` (GraphRAG).

Metrik dihitung atas 44 pertanyaan berpasal acuan (faktual, aturan, parafrase, multi-pasal):

- **Hit@k**: minimal satu pasal acuan ada di k hasil teratas;
- **Recall@5**: porsi pasal acuan yang terambil di 5 teratas (penting untuk multi-pasal);
- **MRR**: rata-rata 1/peringkat pasal acuan pertama.

### 7.3 Hasil

| Metode | Hit@1 | Hit@3 | Hit@5 | Hit@10 | Recall@5 | MRR |
|---|---|---|---|---|---|---|
| Keyword (BM25) | **75,0%** | 88,6% | 90,9% | 93,2% | 88,6% | **0,820** |
| Vector (e5) | 72,7% | 88,6% | **93,2%** | **97,7%** | **92,0%** | 0,816 |
| Hybrid (vector + graph) | | | 93,2%* | | 92,0%* | 0,810 |

\* Hybrid dinilai pada seluruh pasal yang dikembalikan (rata-rata 5,6 pasal: 5 dari vector + 0,6 dari perluasan graph).

![Hasil retrieval](figures/08_retrieval_keseluruhan.png)

*Gambar 8. Keyword vs vector pada 44 pertanyaan.*

![Hit@k](figures/09_hit_at_k.png)

*Gambar 9. Hit@k untuk k = 1 sampai 10. Pada k = 5 (dipakai sistem), vector menemukan pasal acuan untuk 93% pertanyaan.*

![Per kategori](figures/10_retrieval_per_kategori.png)

*Gambar 10. Hit@5 per kategori. Perbedaan terbesar ada di kategori parafrase.*

### 7.4 Analisis

**1. Vector unggul untuk bahasa sehari-hari.** Pada kategori parafrase, hit@5 vector 75% dan keyword hanya 50%. Contoh: "Kalau ketahuan curang waktu seleksi masuk?" tidak memuat kata "kecurangan" atau "dibatalkan" yang ada di Pasal 46, sehingga keyword gagal total, sedangkan vector menemukan Pasal 46 di peringkat 1. Pertanyaan mahasiswa sungguhan akan lebih mirip kategori ini daripada kategori faktual.

**2. Keyword sangat kuat pada pertanyaan faktual, dan ini perlu dibaca dengan hati-hati.** Pertanyaan faktual dan aturan ditulis sambil membaca teks pasal, sehingga banyak kata yang sama persis ("semester antara", "matrikulasi", "SKPI"). Kondisi ini menguntungkan keyword. Hasil 100% pada kategori itu menunjukkan bias set uji, bukan bahwa keyword lebih baik secara umum.

**3. Perluasan graph (hybrid) belum menambah pasal acuan baru pada set uji ini.** Tidak ada satu pun pertanyaan di mana pasal acuan hanya ditemukan lewat `MERUJUK_KE`. Ada dua penyebab:
- pada 6 pertanyaan multi-pasal, vector sudah menemukan semua pasal acuan sendiri (recall@5 100%), karena pertanyaannya menyebut kedua topik;
- graph saat ini hanya memiliki 28 relasi rujukan, dan 16 di antaranya ada di BAB II (bentuk kelas dan skema program), topik yang jarang ditanyakan mahasiswa. Relasi `MENGATUR` ke `Konsep`, yang menghubungkan pasal-pasal bertopik sama lintas BAB, belum dimuat.

Jadi pada tahap ini nilai tambah graph terlihat pada **penjelasan** (subgraph sumber), **pertanyaan struktural** (bagian 8), dan **integritas data** (bagian 6), belum pada akurasi retrieval.

**4. Kegagalan vector dan penyebabnya.**

| Pertanyaan | Pasal acuan | Peringkat vector | Penyebab |
|---|---|---|---|
| Berapa IPK minimal lulus magister? | 76 | 6 | Pasal 76 berisi syarat lulus untuk 4 jenjang sekaligus, sehingga vektornya "rata-rata" dan kalah dari Pasal 77 (predikat) yang juga menyebut IPK dan magister |
| IPK berapa supaya tidak di-DO di tahun pertama? | 69, 75 | 8 | Kata "DO" dan "tahun pertama" tidak ada di teks; pasal menyebut "evaluasi tahap persiapan" dan "akhir semester II" |
| Bisa nggak kuliah S1 dan S2 sekaligus? | 14, 15 | tidak di 10 besar | Istilah resminya "Percepatan Pembelajaran / PSMM"; tidak ada kesamaan kata maupun makna yang cukup dekat |

Kegagalan 1 menunjukkan bahwa **satuan embedding per pasal terlalu besar** untuk pasal panjang. Embedding per ayat adalah perbaikan yang paling menjanjikan. Kegagalan 2 dan 3 adalah **kesenjangan kosakata** antara bahasa mahasiswa dan bahasa peraturan, yang bisa diatasi dengan node `Konsep` beserta sinonimnya (misalnya "DO" ↔ "putus studi", "S1 sekaligus S2" ↔ "PSMM").

---

## 8. Evaluasi jawaban

Bagian 7 mengukur apakah pasal yang benar *terambil*. Bagian ini mengukur apakah *jawaban akhir* yang disusun LLM benar dan setia pada pasal yang terambil.

### 8.1 Cara mengukur

Semua 54 pertanyaan dijawab lewat `answer()`, fungsi yang sama dengan yang dipakai aplikasi (`report/scripts/eval_answers.py`). LLM yang dipakai adalah Groq `openai/gpt-oss-120b`. Ada dua jenis penilaian:

- **Otomatis.**
  - *Grounding*: setiap pasal yang disebut di jawaban harus ada di daftar pasal yang diambil retrieval. Jika tidak, berarti LLM mengutip dari luar konteks.
  - *Mengutip pasal acuan*: jawaban menyebut minimal satu pasal kunci.
  - *Menolak*: jawaban untuk pertanyaan luar cakupan berbunyi "tidak ditemukan".
- **Manual.** Setiap jawaban dibandingkan dengan `jawaban_acuan`. Nilainya 1 untuk benar, 0,5 untuk sebagian benar, dan 0 untuk salah atau menolak padahal jawabannya ada di peraturan. Nilai dan alasannya disimpan di kolom `nilai` dan `catatan` pada `report/results/answers_<mode>.jsonl`, sehingga bisa ditinjau ulang.

Mode utama aplikasi, **hybrid**, dievaluasi pada seluruh 54 pertanyaan. Mode **cypher** dievaluasi pada 6 pertanyaan struktural, yang memang menjadi tugasnya. Mode **vector** baru dievaluasi pada 23 pertanyaan pertama karena terkena batas harian API gratis Groq (100 request per hari). Pada 23 pertanyaan itu nilainya identik dengan hybrid (93,5%), termasuk dua kesalahan yang sama.

### 8.2 Hasil

| Metrik (mode hybrid) | Hasil |
|---|---|
| Jawaban benar, dinilai manual (50 pertanyaan dalam cakupan) | **88%** |
| Sitasi ter-grounding (jawaban yang mengutip pasal) | **46/46 (100%)** |
| Mengutip pasal acuan (44 pertanyaan non-struktural) | 40/44 (91%) |
| Menolak pertanyaan luar cakupan | **4/4 (100%)** |
| Median waktu jawab | 9,1 detik |

![Kualitas jawaban](figures/12_kualitas_jawaban.png)

*Gambar 12. Kiri: persentase jawaban benar per kategori pada mode hybrid. Kanan: mode cypher pada 6 pertanyaan struktural, sebelum dan sesudah perbaikan konteks (8.4).*

### 8.3 Analisis

**1. Tidak ada sitasi palsu.** Dari 46 jawaban yang menyebut pasal, semuanya menyebut pasal yang memang ada di konteks. LLM tidak mengarang nomor pasal, sesuai aturan sistem bahwa jawaban hanya boleh bersumber dari konteks.

**2. Saat konteks tidak cukup, sistem menolak, bukan menebak.** Keempat pertanyaan luar cakupan (UKT, nama rektor, jumlah mahasiswa, jam perpustakaan) dijawab "tidak ditemukan". Hal yang sama terjadi pada q034 ("di-DO") dan q036 ("S1 dan S2 sekaligus"): pasalnya tidak terambil (lihat 7.4), dan LLM menolak alih-alih menjawab dari pengetahuan umumnya. Untuk sistem peraturan, menolak lebih aman daripada salah, tetapi kedua kasus ini tetap dihitung salah karena jawabannya sebenarnya ada.

**3. Kesalahan terjadi ketika pasal yang terambil mirip tetapi bukan pasal yang tepat.**

| Pertanyaan | Nilai | Yang terjadi |
|---|---|---|
| q015 bentuk kelas | 0 | Pasal 8 (daftar bentuk kelas) tidak terambil. LLM menjawab dari Pasal 28 (bahasa pengantar) yang juga menyebut "kelas" |
| q018 IPK lulus magister | 0,5 | Angka 3,00 benar, tetapi disimpulkan dari Pasal 77 (predikat), bukan Pasal 76 (syarat lulus) |
| s002 pasal yang merujuk Pasal 8 | 0,5 | Hybrid hanya menemukan 3 dari 6. Pertanyaan ini seharusnya dijawab mode cypher |

**4. Pertanyaan struktural perlu mode cypher.** Hybrid hanya benar 58% pada kategori struktural, karena jumlah pasal per BAB atau judul BAB tidak tertulis di teks pasal. Informasi itu ada di *struktur* graph, dan mode cypher menjawab keenamnya dengan benar.

### 8.4 Kegagalan yang ditemukan evaluasi dan perbaikannya

Pada putaran pertama, mode cypher hanya benar 3 dari 6, padahal **query Cypher yang dihasilkan selalu benar**. Contohnya, untuk "Berapa jumlah ayat di Pasal 74?" query-nya mengembalikan `[{'jumlah': 9}]`, tetapi LLM menjawab "tidak ditemukan".

Penyebabnya, LLM penyusun jawaban hanya menerima baris hasil tanpa tahu angka itu menghitung apa. Perbaikannya di `kg/retrieve.py`: konteks untuk mode cypher kini memuat query yang dijalankan beserta hasilnya. Setelah perbaikan, keenam pertanyaan dijawab benar (Gambar 12, kanan). Hasil putaran pertama disimpan di `answers_cypher_v1.jsonl` sebagai pembanding.

Kasus ini menunjukkan manfaat evaluasi per komponen. Kesalahannya bukan di knowledge graph atau di query, tetapi di cara hasil query diteruskan ke LLM.

---

## 9. Keterbatasan dan pengembangan

### 9.1 Keterbatasan

**Cakupan pengetahuan.** Graph hanya memuat satu dokumen, Peraturan Rektor ITS No. 33 Tahun 2025. Peraturan Rektor No. 18 Tahun 2023 dan No. 10 Tahun 2024 sengaja tidak dimuat karena sudah dicabut (Pasal 88 dan 90). Namun 28 pasal mendelegasikan detailnya ke Peraturan atau Keputusan Rektor lain, misalnya biaya pendidikan (Pasal 57) dan kode etik (Pasal 85). Pertanyaan tentang detail itu tidak bisa dijawab. Sistem dirancang untuk menjawab "tidak ditemukan", bukan menebak.

**Ukuran dan bias set uji.** Ada 44 pertanyaan untuk retrieval, dengan beberapa kategori berisi hanya 6–10 pertanyaan. Perbedaan satu pertanyaan bisa menggeser persentase 10–17 poin. Sebagian besar pertanyaan ditulis oleh tim sambil membaca pasal, sehingga menguntungkan pencarian kata kunci (lihat 7.4). Set uji ini belum mewakili pertanyaan mahasiswa sungguhan.

**Graph belum dimanfaatkan penuh untuk retrieval.** Hybrid sama dengan vector pada set uji ini, karena relasi rujukan sedikit dan relasi `MENGATUR` ke `Konsep` belum dimuat (lihat 7.4).

**Satuan embedding.** Satu vektor per pasal terlalu kasar untuk pasal panjang yang mengatur banyak jenjang sekaligus (Pasal 76).

**Koreksi OCR manual.** 60 pasal diketik ulang dari gambar halaman. Semua koreksi tercatat dan bisa ditinjau, tetapi pengecekannya dilakukan satu orang. Cek otomatis di bagian 6 menjamin struktur dan konsistensi, bukan kebenaran setiap kata.

**Ketergantungan pada LLM.** Penyusunan jawaban dan penulisan query Cypher memakai LLM. Grounding sitasi bisa dicek otomatis, tetapi ketepatan isi jawaban tetap dinilai manual (bagian 8). Rule engine Z3 baru mencakup satu aturan, yaitu batas SKS di Pasal 51.

### 9.2 Pengembangan berikutnya

1. **Konsep dan sinonim.** Ekstraksi `Konsep` dengan LLM (`kg.extract_concepts`), ditinjau manual, lalu dimuat sebagai relasi `MENGATUR`. Sinonim bahasa mahasiswa ("DO", "S1 sekaligus S2") ditambahkan sebagai properti konsep untuk menutup kesenjangan kosakata.
2. **Embedding per ayat**, dengan hasil tetap dikelompokkan per pasal saat menyusun konteks.
3. **Ontologi formal** di Protégé (OWL) dengan reasoner, untuk mengecek konsistensi kelas dan relasi.
4. **Aturan Z3 tambahan** untuk aturan numerik lain: batas waktu studi (Pasal 72), evaluasi tahap persiapan (Pasal 69), dan syarat kelulusan (Pasal 76).
5. **Peraturan turunan** (biaya, kode etik, panduan akademik), dimuat sebagai `Dokumen` baru yang dirujuk oleh pasal yang mendelegasikan.
6. **Uji dengan pertanyaan mahasiswa sungguhan**, misalnya dari log aplikasi yang sudah dideploy.

---

## 10. Reproduksi

Semua angka di laporan ini dihasilkan oleh script berikut (dari root repo, Neo4j menyala):

```bash
python -m report.scripts.validate_parse       # validasi parsing + audit rujukan
python -m report.scripts.validate_kg --idempotency
python -m report.scripts.eval_retrieval        # tanpa LLM
python -m report.scripts.eval_answers          # memakai LLM di .env
python -m report.scripts.figures               # semua gambar
```
