# Deploy

Susunan produksi, satu project Vercel (`its-academic-graphrag`) dengan Vercel Services (Beta):

| Bagian | Tempat | Catatan |
|---|---|---|
| Database | Neo4j AuraDB Free | Diisi dari laptop dengan `kg.load_graph` lalu `kg.embed` |
| Backend API (`api/`) | Vercel, service `backend` (Python), di bawah `/api` | Dependency dari `pyproject.toml` (tanpa torch). Embedding pertanyaan memakai `EMBED_BACKEND=onnx`: model `intfloat/multilingual-e5-small` yang sama (versi ONNX fp16, cosine 1,0000 terhadap model lokal), diunduh ke memori saat cold start (bukan `/tmp`, yang sudah terpakai oleh dependency) |
| Frontend (`frontend/`) | Vercel, service `frontend` (Next.js), di `/` | `NEXT_PUBLIC_API_URL=/api`, jadi satu domain dan tidak perlu CORS |
| LLM | Claude (Anthropic API) | `LLM_PROVIDER=anthropic`, `LLM_MODEL=claude-haiku-5-5`; dibayar dari saldo kredit di console.anthropic.com |

Konfigurasinya ada di `vercel.json` (routing), `pyproject.toml` (dependency backend) dan `.vercelignore` (menyembunyikan `requirements.txt` yang menarik torch).

Secrets (`NEO4J_PASSWORD`, `LLM_API_KEY`) hanya disimpan di Environment Variables Vercel (jenis Sensitive) dan di `.env` lokal. Jangan masuk repo.

## 1. Neo4j AuraDB

1. Buat instance **AuraDB Free** di console.neo4j.io. Simpan file kredensial yang diunduh (URI, username, password).
2. Di `.env` laptop, ganti sementara:
   ```
   NEO4J_URI=neo4j+s://<id>.databases.neo4j.io
   NEO4J_USER=<username dari file kredensial>
   NEO4J_PASSWORD=<password dari file kredensial>
   ```
3. Isi database dari root repo:
   ```powershell
   .venv\Scripts\python -m kg.load_graph data/processed/PR33-2025.json
   .venv\Scripts\python -m kg.embed
   ```
   Hasil yang benar: `91 pasal, 358 ayat, 28 rujukan dimuat` dan `Vector index 'pasal_embedding' siap (dim=384)`.

Masalah yang sering muncul di Windows:
- `SSLCertVerificationError: self-signed certificate in certificate chain`: Python di Windows belum punya root CA SSL.com yang dipakai Aura. Jalankan perintah di atas dengan bundel CA `certifi` (hanya untuk terminal itu):
  ```powershell
  $env:SSL_CERT_FILE = (.venv\Scripts\python -c "import certifi; print(certifi.where())")
  ```
- `AuthError ... Unauthorized`: file kredensial Aura memakai nama `NEO4J_USERNAME`, sedangkan project ini membaca `NEO4J_USER`. Pastikan barisnya `NEO4J_USER=<id instance>`.

Instance AuraDB Free berhenti otomatis kalau tidak dipakai beberapa hari; nyalakan lagi dari console kalau `/health` menunjukkan `neo4j: false`.

## 2. Vercel

Sekali saja, dari root repo:

```powershell
vercel link --project its-academic-graphrag
```

Environment Variables (Production dan Preview):

| Nama | Jenis | Nilai |
|---|---|---|
| `NEO4J_URI` | Config | `neo4j+s://<id>.databases.neo4j.io` |
| `NEO4J_USER` | Config | username AuraDB |
| `NEO4J_PASSWORD` | **Sensitive** | password AuraDB |
| `LLM_PROVIDER` | Config | `anthropic` |
| `LLM_MODEL` | Config | `claude-haiku-5-5` (lebih pintar tapi lebih mahal: `claude-opus-5-5`) |
| `LLM_API_KEY` | **Sensitive** | API key Anthropic |
| `EMBED_BACKEND` | Config | `onnx` |
| `EMBED_MODEL` | Config | `intfloat/multilingual-e5-small` |
| `API_ROOT_PATH` | Config | `/api` (supaya Swagger di `/api/docs` jalan) |
| `NEXT_PUBLIC_API_URL` | Config | `/api` |

Nilai Sensitive bisa diisi tanpa menampilkannya, mis. `vercel env add NEO4J_PASSWORD -e production,preview --sensitive` lalu tempel nilainya, atau lewat dashboard (*Settings → Environment Variables*).

Deploy:

```powershell
vercel deploy          # preview
vercel deploy --prod   # production
```

`NEXT_PUBLIC_API_URL` ditanam saat build, dan variabel backend dibaca saat function start, jadi setelah mengubah env jalankan deploy lagi.

Request pertama setelah cold start lebih lama (unduh model ONNX sekitar 250 MB, lalu memuatnya); request berikutnya sekitar 10 detik, kebanyakan waktu LLM.

## Cek akhir

- `https://its-academic-graphrag.vercel.app/api/health`: `"status": "ok"`, `"neo4j": true`, `"jumlah_pasal": 91`.
- Buka domain Vercel: header chat menampilkan "Online · GraphRAG: Neo4j + LLM + Rule Engine".
- Tanya "Berapa lama maksimal cuti akademik?": jawaban menyebut Pasal 74.
- Tanya "Berapa SKS maksimal jika IPS saya 2,40?": kotak rule engine menampilkan Maksimal 18 SKS (Pasal 51 ayat (2)).
