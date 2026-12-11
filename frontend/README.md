# Frontend: Asisten Peraturan Akademik ITS

Next.js (App Router) untuk tanya jawab Peraturan Akademik ITS. Desain mengikuti file Figma "RAG peraturan ITS" (frame *Landing — Chat (tampilan awal)* dan *(percakapan berjalan)*). Kontrak API ada di `docs/api.md`.

## Menjalankan

```powershell
cd frontend
npm install
npm run dev          # http://localhost:3000
```

Tanpa env apa pun, app berjalan dalam **mode demo** memakai `mocks/`: teks 91 pasal asli, tapi jawaban bukan dari LLM (pasal diurutkan dengan kecocokan kata kunci saja). Header chat menampilkan "Mode demo" supaya tidak tertukar dengan hasil asli.

Untuk memakai backend FastAPI, buat `frontend/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:8000
```

lalu jalankan `uvicorn api.main:app --reload --port 8000` dari root repo.

## Isi

| Bagian | File |
|---|---|
| Halaman, navbar, footer, latar | `components/ChatApp.tsx`, `Navbar.tsx`, `Footer.tsx`, `shell.module.css` |
| Tampilan awal + pertanyaan pembuka | `components/Welcome.tsx` |
| Percakapan, saran pertanyaan | `components/Conversation.tsx` |
| Jawaban: hasil rule engine, markdown, jalur penalaran, sumber, query Cypher | `components/BotAnswer.tsx` |
| Input + pilihan mode (hybrid / vector / cypher) | `components/Composer.tsx` |
| Panel isi pasal per ayat (`GET /pasal/{nomor}`) | `components/PasalDrawer.tsx` |
| Subgraf (`GET /graph`, react-force-graph-2d) | `components/GraphDialog.tsx`, `ForceGraph.tsx` |
| Klien API + mode demo | `lib/api.ts`, `mocks/index.ts` |

Pertanyaan yang menyebut IPS dan SKS (mis. "Berapa SKS maksimal jika IPS saya 2,40?") juga dikirim ke `POST /rules/sks`. Hasilnya tampil di kotak "Rule engine · hasil deterministik", terpisah dari jawaban LLM.

`mocks/pasal.json` dibuat dari `data/processed/PR33-2025.json`. Kalau data pasal berubah, buat ulang dari root repo:

```powershell
python frontend/scripts/make_mock_pasal.py data/processed/PR33-2025.json frontend/mocks/pasal.json
```

## Dependency tambahan

- `react-markdown` + `remark-gfm`: jawaban LLM berupa markdown dengan tabel (lihat `docs/api.md`).
- `react-force-graph-2d`: visual subgraf, sesuai saran di `docs/tugas-app.md`.
