# Tugas: jalankan evaluasi jawaban dengan Claude Haiku 5.5

Brief untuk Claude Code di laptop anggota yang memegang API key Anthropic. Baca juga `CLAUDE.md` di root repo.

## Tujuan

Jalankan `report/scripts/eval_answers.py` memakai `claude-haiku-5-5`, lalu kirim kembali tiga file hasilnya. Penilaian manual (`nilai`) dikerjakan anggota lain, jadi **jangan isi atau ubah kolom `nilai`**.

Hasil Groq yang sudah ada (`answers_hybrid.jsonl`, `answers_vector.jsonl`, `answers_cypher.jsonl`) tidak boleh disentuh. Opsi `--tag haiku` menulis ke file terpisah.

## Aturan

- **Jangan pernah menampilkan, mencetak, atau meng-commit API key.** Jangan `cat .env`, jangan `echo $LLM_API_KEY`. Kalau perlu memeriksa, tampilkan nama variabelnya saja atau 4 karakter pertama.
- `.env` sudah di-ignore git. Jangan buat salinannya di tempat lain.
- Jangan ubah kode (`kg/`, `eval/`, `report/scripts/`). Evaluasi harus memakai kode yang sama persis dengan hasil Groq supaya bisa dibandingkan. Kalau ada error, laporkan ke pengguna dulu; jangan memperbaiki diam-diam.
- Jangan menambahkan baris `Co-Authored-By` atau atribusi Claude di commit.

## Prasyarat

1. Checkout branch `ilyas` (berisi `report/scripts/eval_answers.py` dan `eval/questions.jsonl` versi 54 soal):
   ```bash
   git fetch origin && git checkout ilyas && git pull
   ```
2. Dependensi Python terpasang (`pip install -r requirements.txt`; butuh paket `anthropic`).
3. Neo4j berisi graph PR33-2025 lengkap dengan embedding (bisa AuraDB yang dipakai web). Cek cepat:
   ```bash
   python -m kg.ask "Berapa batas maksimal SKS per semester?" --mode hybrid
   ```
   Jawaban harus menyebut Pasal dan tidak error.
4. Variabel lingkungan (di `.env` atau di shell; nilai di shell menang atas `.env`):
   ```
   LLM_PROVIDER=anthropic
   LLM_MODEL=claude-haiku-5-5
   LLM_API_KEY=<key Anthropic>
   NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD   -> database yang berisi graph
   EMBED_BACKEND / EMBED_MODEL               -> harus model e5-small yang sama dengan index (dim 384)
   ```
   Kosongkan `LLM_BASE_URL` untuk provider anthropic.

## Menjalankan

Dari root repo:

```bash
PYTHONIOENCODING=utf-8 python -m report.scripts.eval_answers --modes hybrid vector cypher --tag haiku --sleep 1
```

PowerShell:

```powershell
$env:PYTHONIOENCODING="utf-8"
python -m report.scripts.eval_answers --modes hybrid vector cypher --tag haiku --sleep 1
```

- Total sekitar 114 panggilan LLM (hybrid 54, vector 54, cypher 6). Biaya Haiku 5.5 diperkirakan di bawah $0.50.
- Kalau berhenti karena error (rate limit, koneksi), jalankan perintah yang sama lagi. Script melanjutkan dari soal yang belum dijawab.
- Kalau error yang sama muncul berulang, berhenti dan laporkan pesan errornya ke pengguna (tanpa key).

## Cek hasil

```bash
wc -l report/results/answers_hybrid_haiku.jsonl report/results/answers_vector_haiku.jsonl report/results/answers_cypher_haiku.jsonl
```

Harus 54, 54, dan 6 baris. Setiap baris berisi `"llm": "claude-haiku-5-5"`.

## Mengirim hasil

Tidak perlu commit atau push. Kirim **tiga file ini** langsung ke anggota yang menilai (misalnya lewat WhatsApp):

```
report/results/answers_hybrid_haiku.jsonl
report/results/answers_vector_haiku.jsonl
report/results/answers_cypher_haiku.jsonl
```

File ini hanya berisi pertanyaan, jawaban, dan pasal; tidak ada API key. Jangan kirim `.env`.

Setelah selesai, key khusus evaluasi boleh dihapus di console.anthropic.com → API Keys.
