// Build the presentation from report/results/* and report/figures/*.
//   cd ppt && npm install && node build_deck.js   ->  ppt/GraphRAG-Peraturan-Akademik-ITS.pptx
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const FIG = (f) => path.join(ROOT, "report", "figures", f);
const RES = (f) => path.join(ROOT, "report", "results", f);
const OUT = path.join(__dirname, "GraphRAG-Peraturan-Akademik-ITS.pptx");

// ---------------------------------------------------------------- data
const readJson = (f) => JSON.parse(fs.readFileSync(RES(f), "utf8"));
const parseV = readJson("parse_validation.json");
const kgV = readJson("kg_validation.json");
const retr = readJson("retrieval_eval.json");
const answers = ["vector", "hybrid", "cypher"].flatMap((m) => {
  const p = RES(`answers_${m}.jsonl`);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map(JSON.parse) : [];
});
const pct = (x, d = 0) => `${(x * 100).toFixed(d).replace(".", ",")}%`;
const share = (rows, f) => {
  const v = rows.map(f).filter((x) => x !== null && x !== undefined);
  return v.length ? v.reduce((a, b) => a + Number(b), 0) / v.length : null;
};

// ---------------------------------------------------------------- theme
const THEME = {
  name: "GraphRAG ITS",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1B1F24", lt1: "FFFFFF", dk2: "13315C", lt2: "EEF2F7",
    accent1: "13315C", accent2: "E9A23B", accent3: "2F6FB0", accent4: "3F9B6B",
    accent5: "9AA5B1", accent6: "C2410C", hlink: "2F6FB0", folHlink: "6B7280",
  },
};
const HEX = THEME.colors;
const MUTED = "6B7280";

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "GraphRAG Peraturan Akademik ITS";
const C = pres.SchemeColor;
const W = 13.333;

pres.defineSlideMaster({
  title: "Judul",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 2.2, w: 11.7, h: 1.6, fontSize: 44, bold: true, color: C.background1, valign: "bottom", align: "left" }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 4.0, w: 11.7, h: 1.4, fontSize: 20, color: "CADCFC", valign: "top" }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "Pembatas",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "num", type: "body", x: 0.8, y: 2.0, w: 3, h: 1.0, fontSize: 54, bold: true, color: C.accent2 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 3.0, w: 11.7, h: 1.2, fontSize: 40, bold: true, color: C.background1, align: "left" }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 4.2, w: 11.0, h: 1.2, fontSize: 18, color: "CADCFC", valign: "top" }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "Isi",
  background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontSize: 30, bold: true, color: C.text2, valign: "middle", align: "left" }, text: "" } },
    { text: { text: "RSBP · GraphRAG Peraturan Akademik ITS", options: { x: 0.6, y: 7.0, w: 8, h: 0.3, fontSize: 10, color: MUTED } } },
  ],
  slideNumber: { x: 12.2, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, color: MUTED, align: "right" },
});

// ---------------------------------------------------------------- helpers
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
// Fit an image inside a box, keeping its aspect ratio, centred.
function image(slide, file, box, name) {
  const { w, h } = pngSize(file);
  const s = Math.min(box.w / w, box.h / h);
  const iw = w * s, ih = h * s;
  slide.addImage({ path: file, x: box.x + (box.w - iw) / 2, y: box.y + (box.h - ih) / 2, w: iw, h: ih, objectName: name, altText: name });
}
function content(title, section) {
  const s = pres.addSlide({ masterName: "Isi", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  return s;
}
function card(slide, x, y, w, h, fill = C.background2) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { type: "none" }, rectRadius: 0.12 });
}
function stat(slide, x, y, w, value, label, color = C.accent1) {
  card(slide, x, y, w, 1.55);
  slide.addText(value, { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.85, fontSize: 40, bold: true, color, fontFace: THEME.headFontFace, isTextBox: true, margin: 0 });
  slide.addText(label, { x: x + 0.2, y: y + 0.95, w: w - 0.4, h: 0.5, fontSize: 13, color: C.text1, isTextBox: true, margin: 0, valign: "top" });
}
function bullets(slide, items, box, size = 16, color = C.text1) {
  slide.addText(
    items.map((t, i) => {
      const runs = Array.isArray(t) ? t : [{ text: t }];
      return runs.map((r, j) => ({ text: r.text, options: { ...(r.options || {}), bullet: j === 0 ? { indent: 18 } : undefined, breakLine: j === runs.length - 1 && i < items.length - 1, paraSpaceAfter: 8 } }));
    }).flat(),
    { ...box, fontSize: size, color, valign: "top", isTextBox: true, margin: 0 }
  );
}
function caption(slide, text, x, y, w) {
  slide.addText(text, { x, y, w, h: 0.35, fontSize: 11, italic: true, color: MUTED, isTextBox: true, margin: 0 });
}
function section(num, title, body) {
  pres.addSection({ title });
  const s = pres.addSlide({ masterName: "Pembatas", sectionTitle: title });
  s.addText(num, { placeholder: "num" });
  s.addText(title, { placeholder: "title" });
  s.addText(body, { placeholder: "body" });
  return s;
}
const CHART_TEXT = { catAxisLabelColor: HEX.dk1, valAxisLabelColor: MUTED, catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt", legendFontFace: "+mn-lt", catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, dataLabelFontSize: 11, legendFontSize: 12, dataLabelColor: HEX.dk1 };

// ---------------------------------------------------------------- slides
const nPasal = parseV.jumlah.pasal, nAyat = parseV.jumlah.ayat, nRef = parseV.jumlah.rujukan;
const parseOk = parseV.cek_struktur.filter((c) => c.lulus).length, parseAll = parseV.cek_struktur.length;
const kgOk = kgV.cek.filter((c) => c.lulus).length, kgAll = kgV.cek.length;
const o = retr.keseluruhan;

// 1. Title
pres.addSection({ title: "Pembuka" });
let s = pres.addSlide({ masterName: "Judul", sectionTitle: "Pembuka" });
s.addText("GraphRAG Peraturan Akademik ITS", { placeholder: "title" });
s.addText("Sistem tanya jawab berbasis knowledge graph dan rule engine\nRekayasa Sistem Berbasis Pengetahuan · [Nama anggota 1] · [Nama anggota 2]", { placeholder: "body" });
s.addNotes("Perkenalkan tim. Sistem ini menjawab pertanyaan mahasiswa tentang Peraturan Rektor ITS No. 33 Tahun 2025, dengan knowledge graph sebagai sumber kebenaran.");

// 2. Problem
s = content("Masalah: peraturan panjang, hasil scan, dan saling merujuk", "Pembuka");
stat(s, 0.6, 1.5, 2.85, "56", "halaman PDF hasil scan");
stat(s, 3.65, 1.5, 2.85, String(nPasal), "pasal dalam 14 BAB");
stat(s, 6.7, 1.5, 2.85, String(nAyat), "ayat");
stat(s, 9.75, 1.5, 2.95, String(nRef), "rujukan antar pasal", C.accent2);
bullets(s, [
  [{ text: "Mahasiswa harus menghubungkan beberapa pasal sendiri. ", options: { bold: true } }, { text: "Contoh: syarat cuti ada di Pasal 74, batas studinya di Pasal 72." }],
  [{ text: "Chatbot LLM biasa tidak cukup. ", options: { bold: true } }, { text: "Bisa menjawab yakin tetapi salah, tidak menyebut dasar hukum, dan tidak tahu versi 2025." }],
  [{ text: "Pendekatan kami: ", options: { bold: true } }, { text: "pengetahuan diakuisisi, divalidasi, dan direpresentasikan sebagai knowledge graph. LLM hanya antarmuka bahasa, bukan sumber kebenaran." }],
], { x: 0.6, y: 3.45, w: 12.1, h: 3.2 }, 17);
s.addNotes("Tekankan bahwa penilaian RSBP fokus pada knowledge engineering. Masalah utamanya bukan model bahasa, tetapi bagaimana pengetahuan peraturan diambil, dicek, dan disimpan dengan benar.");

// 3. Architecture
s = content("Arsitektur: dua alur kerja", "Pembuka");
image(s, FIG("01_pipeline.png"), { x: 0.6, y: 1.3, w: 12.1, h: 5.5 }, "Diagram pipeline");
s.addNotes("Alur A dijalankan sekali: PDF ke JSON ke Neo4j ke embedding, dengan validasi di setiap tahap. Alur B per pertanyaan: retrieval dari graph, LLM menyusun jawaban hanya dari konteks, aturan numerik dijawab Z3.");

// 4. Section: acquisition
section("01", "Akuisisi pengetahuan", "Dari PDF hasil scan menjadi BAB, Pasal, Ayat, dan rujukan");

s = content("OCR membuat kesalahan yang tidak boleh masuk ke graph", "Akuisisi pengetahuan");
image(s, FIG("06_ocr_contoh.png"), { x: 0.6, y: 1.35, w: 12.1, h: 2.6 }, "Contoh koreksi OCR Pasal 32");
bullets(s, [
  [{ text: "Salah karakter: ", options: { bold: true } }, { text: "“Sam semester” (Satu), “baths” (batas), “Pasa18” (Pasal 8), “DAB III” (BAB III)" }],
  [{ text: "Struktur rusak: ", options: { bold: true } }, { text: "nomor ayat lepas dari kalimatnya; tabel sks, nilai, dan predikat hancur" }],
  [{ text: "Parser: ", options: { bold: true } }, { text: "judul pasal hanya diterima jika nomornya berurutan, jadi potongan rujukan “Pasal 12” tidak dianggap pasal baru" }],
], { x: 0.6, y: 4.3, w: 12.1, h: 2.5 }, 16);
s.addNotes("Tunjukkan gambar: kiri halaman PDF, tengah teks OCR mentah, kanan hasil akhir yang masuk ke graph.");

s = content("Koreksi manual yang tercatat dan bisa diulang", "Akuisisi pengetahuan");
const k = parseV.koreksi;
stat(s, 0.6, 1.4, 2.85, String(k.pasal_diketik_ulang), "pasal diketik ulang dari gambar PDF", C.accent6);
stat(s, 0.6, 3.15, 2.85, String(k.jumlah_koreksi_kata), `perbaikan kata di ${k.pasal_dengan_koreksi_kata} pasal`, C.accent2);
stat(s, 0.6, 4.9, 2.85, String(k.frasa_global), "frasa global", C.accent3);
image(s, FIG("07_ocr_koreksi.png"), { x: 3.75, y: 1.4, w: 8.95, h: 3.2 }, "Statistik koreksi OCR");
bullets(s, [
  "Semua koreksi disimpan di data/corrections/PR33-2025.json, bukan dengan mengedit hasil JSON",
  "Diterapkan ulang setiap parser jalan, jadi hasilnya reproducible dan bisa ditinjau di git",
  "Teks diketik ulang dengan mencocokkan gambar halaman, termasuk mempertahankan salah ketik asli",
], { x: 3.75, y: 4.85, w: 8.95, h: 1.9 }, 15);
s.addNotes("Pasal dengan perubahan terbesar adalah pasal bertabel: 53, 54, 68, 71, 77.");

// 5. Section: representation
section("02", "Representasi pengetahuan", "Knowledge graph di Neo4j");

s = content("Skema: hierarki dokumen dan rujukan sebagai relasi", "Representasi pengetahuan");
image(s, FIG("02_schema.png"), { x: 0.4, y: 1.3, w: 6.6, h: 5.5 }, "Skema graph");
bullets(s, [
  [{ text: "Id deterministik + constraint unik", options: { bold: true } }, { text: " (PR33-2025:P33:A4), sehingga loader memakai MERGE dan idempoten" }],
  [{ text: "Teks di dua tingkat: ", options: { bold: true } }, { text: "Pasal untuk konteks dan embedding, Ayat untuk jawaban presisi" }],
  [{ text: "Rujukan = relasi MERUJUK_KE, ", options: { bold: true } }, { text: "bukan teks. Pasal yang dirujuk bisa diambil walaupun teksnya tidak mirip pertanyaan" }],
  [{ text: "Embedding 384 dimensi ", options: { bold: true } }, { text: "disimpan di node Pasal, dengan vector index cosine di Neo4j yang sama" }],
], { x: 7.2, y: 1.5, w: 5.5, h: 5.2 }, 15);

s = content("Isi graph: 1 dokumen, 14 BAB, 91 pasal, 358 ayat, 28 rujukan", "Representasi pengetahuan");
image(s, FIG("04_hierarki_contoh.png"), { x: 0.3, y: 1.25, w: 6.4, h: 5.0 }, "Contoh potongan graph BAB IV");
image(s, FIG("03_rujukan_network.png"), { x: 6.75, y: 1.25, w: 6.3, h: 5.0 }, "Jaringan rujukan antar pasal");
caption(s, "Hierarki Ayat → Pasal → BAB → Dokumen; Pasal 30, 32, 33 menyebut Pasal 29", 0.6, 6.45, 6.0);
caption(s, "28 rujukan; Pasal 8 (bentuk kelas) dirujuk oleh Pasal 9 sampai 14", 7.0, 6.45, 5.8);

s = content("Graph yang sama di Neo4j Browser", "Representasi pengetahuan");
image(s, FIG("18_neo4j_hierarki_bab9.png"), { x: 0.4, y: 1.4, w: 6.2, h: 3.1 }, "Neo4j Browser: hierarki BAB IX");
image(s, FIG("19_neo4j_rujukan.png"), { x: 6.75, y: 1.4, w: 6.2, h: 3.1 }, "Neo4j Browser: jaringan rujukan");
caption(s, "BAB IX: 4 pasal (72–75), 17 ayat, 1 dokumen, cocok dengan JSON", 0.6, 4.65, 6.0);
caption(s, "MERUJUK_KE: 28 relasi di antara 36 pasal", 7.0, 4.65, 5.8);
bullets(s, [
  "Query langsung ke data: hanya 4 pola relasi, persis sesuai skema (Ayat→Pasal 358, Pasal→Bab 91, Bab→Dokumen 14, MERUJUK_KE 28)",
  "db.schema.visualization() tidak dipakai: ia menampilkan relasi yang sebenarnya tidak ada",
], { x: 0.6, y: 5.3, w: 12.1, h: 1.4 }, 15);
s.addNotes("Hasil yang sama dengan gambar sebelumnya, langsung dari database. Jangan pakai db.schema.visualization(): ia menampilkan relasi yang tidak ada. Query langsung menunjukkan hanya 4 pola relasi sesuai skema.");

// 6. Section: validation
section("03", "Validasi", "Bagaimana kami yakin hasil scraping dan graph-nya benar");

s = content("Setiap tahap dicek ke sumber yang independen", "Validasi");
const vcol = [
  { n: `${parseOk}/${parseAll}`, t: "PDF → JSON", d: ["Parser diulang = JSON identik", "Pasal 1–91 lengkap, berurutan", "358 ayat bernomor berurutan", "0 koreksi basi"] },
  { n: `${kgOk}/${kgAll}`, t: "JSON → Neo4j", d: ["Jumlah node & relasi sama", "Teks 91 pasal + 358 ayat identik", "0 node yatim, 1 induk per node", "Load ulang tidak menambah apa pun"] },
  { n: "2 lapis", t: "Query", d: ["Cypher vs Python atas JSON: identik", "Query tulis ditolak regex", "…dan ditolak transaksi read Neo4j", "0 node uji tertulis"] },
];
vcol.forEach((c, i) => {
  const x = 0.6 + i * 4.1;
  card(s, x, 1.45, 3.85, 4.35);
  s.addText(c.n, { x: x + 0.3, y: 1.65, w: 3.3, h: 0.9, fontSize: 40, bold: true, color: i === 2 ? C.accent2 : C.accent4, fontFace: THEME.headFontFace, isTextBox: true, margin: 0 });
  s.addText(c.t, { x: x + 0.3, y: 2.55, w: 3.3, h: 0.5, fontSize: 20, bold: true, color: C.text2, isTextBox: true, margin: 0 });
  bullets(s, c.d, { x: x + 0.3, y: 3.25, w: 3.3, h: 3.3 }, 15);
});
s.addText("Teks dicek ke gambar PDF, graph dicek ke JSON, hasil Cypher dicek ke perhitungan Python. Semua otomatis dan bisa dijalankan ulang (report/scripts).", { x: 0.6, y: 6.0, w: 12.1, h: 0.7, fontSize: 15, italic: true, color: C.text2, isTextBox: true, margin: 0 });
s.addNotes("Kuncinya: setiap tahap dibandingkan dengan sesuatu di luar dirinya. Teks dicek ke gambar PDF, graph dicek ke JSON, query Cypher dicek ke perhitungan Python biasa. Semua otomatis, ada di report/scripts.");

s = content("Audit rujukan: 28 dari 28 relasi benar", "Validasi");
stat(s, 0.6, 1.45, 3.6, "100%", "precision: 28/28 relasi dibaca bersama kalimat sumbernya", C.accent4);
stat(s, 0.6, 3.25, 3.6, "100%", "recall: semua kata “pasal” di teks (termasuk “Pasa1”) tertangkap", C.accent4);
card(s, 4.5, 1.45, 8.2, 3.35, "FFFFFF");
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 4.5, y: 1.45, w: 8.2, h: 3.35, fill: { color: "FFFFFF" }, line: { color: HEX.accent5, width: 1 }, rectRadius: 0.12 });
s.addText([
  { text: "Pasal 33 → Pasal 29", options: { bold: true, color: HEX.accent3, breakLine: true } },
  { text: "“(1) Semester Antara sebagaimana diatur dalam Pasal 29 ayat (2) dapat dilaksanakan paling banyak 1 (satu) kali dalam satu tahun akademik...”", options: { italic: true, breakLine: true } },
  { text: " ", options: { breakLine: true } },
  { text: "Pasal 75 → Pasal 69", options: { bold: true, color: HEX.accent3, breakLine: true } },
  { text: "“c. tidak memenuhi evaluasi Tahap Persiapan sebagaimana diatur dalam Pasal 69 ayat (1) huruf a;”", options: { italic: true } },
], { x: 4.8, y: 1.65, w: 7.6, h: 3.0, fontSize: 15, color: C.text1, valign: "top", isTextBox: true, margin: 0 });
bullets(s, [
  "Relasi MERUJUK_KE adalah bagian graph yang dipakai mode hybrid, jadi diaudit penuh, bukan sampel",
  "Tabel lengkap 28 relasi + kalimatnya: report/results/rujukan_audit.md",
], { x: 0.6, y: 5.2, w: 12.1, h: 1.5 }, 15);

// 7. Section: inference
section("04", "Inferensi dan penjelasan", "Retrieval dari graph, LLM yang dibatasi, rule engine Z3");

s = content("Tiga cara mengambil pengetahuan, satu aturan pasti", "Inferensi dan penjelasan");
const modes = [
  { t: "Vector", c: C.accent3, d: "5 pasal dengan embedding paling mirip pertanyaan. Baseline “RAG biasa”." },
  { t: "Hybrid", c: C.accent2, d: "Vector lalu diperluas lewat graph: pasal yang dirujuk (MERUJUK_KE), nanti juga Konsep." },
  { t: "Cypher", c: C.accent4, d: "LLM menulis query read-only. Untuk pertanyaan struktural: hitung, daftar, siapa merujuk siapa." },
];
modes.forEach((m, i) => {
  const y = 1.45 + i * 1.3;
  card(s, 0.6, y, 6.6, 1.15);
  s.addShape(pres.shapes.OVAL, { x: 0.8, y: y + 0.27, w: 0.6, h: 0.6, fill: { color: m.c }, line: { type: "none" } });
  s.addText(String(i + 1), { x: 0.8, y: y + 0.27, w: 0.6, h: 0.6, fontSize: 18, bold: true, color: C.background1, align: "center", valign: "middle", isTextBox: true, margin: 0 });
  s.addText([{ text: m.t + "  ", options: { bold: true, color: HEX.dk2 } }, { text: m.d }], { x: 1.6, y: y + 0.1, w: 5.45, h: 0.95, fontSize: 14, color: C.text1, valign: "middle", isTextBox: true, margin: 0 });
});
bullets(s, [
  "LLM hanya menyusun jawaban dari konteks dan wajib menyebut pasal",
  "Retrieval kosong → LLM tidak dipanggil, jawaban “tidak ditemukan”",
], { x: 0.6, y: 5.5, w: 6.6, h: 1.3 }, 15);
card(s, 7.6, 1.45, 5.1, 5.3, HEX.dk2);
s.addText("Rule engine Z3 · Pasal 51 ayat (2)", { x: 7.9, y: 1.65, w: 4.5, h: 0.5, fontSize: 17, bold: true, color: C.accent2, isTextBox: true, margin: 0 });
s.addText([
  { text: "IPS < 2,50          → 18 sks", options: { breakLine: true } },
  { text: "2,50 ≤ IPS < 3,00   → 20 sks", options: { breakLine: true } },
  { text: "3,00 ≤ IPS < 3,50   → 22 sks", options: { breakLine: true } },
  { text: "IPS ≥ 3,50          → 24 sks" },
], { x: 7.9, y: 2.3, w: 4.6, h: 1.7, fontSize: 15, fontFace: "Courier New", color: C.background1, isTextBox: true, margin: 0 });
bullets(s, [
  "Jawaban hanya keluar jika ter-entail: KB ∧ (sks ≠ v) harus UNSAT",
  "Tanpa LLM, jadi tidak mungkin halusinasi",
  "Juga mendeteksi konflik antar sumber (unsat core)",
], { x: 7.9, y: 4.25, w: 4.6, h: 2.3 }, 14, C.background1);
s.addNotes("Contoh: IPS 3,2 → Z3 menemukan 22 sks, lalu membuktikan tidak ada nilai lain yang konsisten dengan basis pengetahuan.");

s = content("Aplikasi: aturan pasti dari Z3, sisanya dari graph", "Inferensi dan penjelasan");
image(s, FIG("14_app_jawaban_sks.png"), { x: 0.6, y: 1.3, w: 6.0, h: 5.5 }, "Jawaban batas SKS dengan rule engine");
bullets(s, [
  [{ text: "Kotak rule engine: ", options: { bold: true } }, { text: "IPS 2,40 → maksimal 18 sks (Pasal 51 ayat 2), dihitung Z3, berlabel “Pasti”" }],
  [{ text: "Teks di bawahnya: ", options: { bold: true } }, { text: "LLM menjelaskan aturan jenjang lain, hanya dari pasal yang diambil" }],
  [{ text: "Penjelasan: ", options: { bold: true } }, { text: "jalur penalaran, sumber pasal, dan tautan ke subgraf" }],
], { x: 7.0, y: 1.6, w: 5.7, h: 3.6 }, 16);
caption(s, "its-academic-graphrag.vercel.app · FastAPI + Neo4j AuraDB", 7.0, 6.35, 5.7);

s = content("Setiap jawaban menunjukkan sumbernya di graph", "Inferensi dan penjelasan");
image(s, FIG("17_app_subgraf.png"), { x: 0.4, y: 1.3, w: 6.6, h: 4.6 }, "Subgraf jawaban cuti akademik");
image(s, FIG("16_app_pasal_diambil.png"), { x: 7.2, y: 1.3, w: 5.7, h: 4.6 }, "Pasal lain yang diambil");
caption(s, "Subgraf: pasal sumber, BAB induk, rujukan satu langkah (75 → 58, 69)", 0.6, 6.05, 6.3);
caption(s, "Pasal 69 masuk “lewat rujukan” MERUJUK_KE, bukan kemiripan vektor", 7.3, 6.05, 5.5);
s.addNotes("Contoh pertanyaan: apa syarat mengajukan cuti akademik. Pasal 69 adalah contoh nyata perluasan graph mode hybrid: tidak mirip pertanyaan, tetapi dirujuk oleh Pasal 75 yang terambil.");

// 8. Section: evaluation
section("05", "Evaluasi retrieval", `${retr.jumlah_pertanyaan} pertanyaan berkunci jawaban, keyword vs vector vs hybrid`);

s = content("Set uji: 50 pertanyaan, kunci jawaban dicek ke teks pasal", "Evaluasi retrieval");
const cats = [["faktual", 20, "fakta langsung satu pasal"], ["aturan", 10, "syarat dan angka"], ["parafrase", 8, "bahasa mahasiswa sehari-hari"], ["multi-pasal", 6, "jawaban di 2–3 pasal"], ["struktural", 6, "untuk mode cypher"], ["luar cakupan", 4, "harus ditolak"]];
cats.forEach(([n, c, d], i) => {
  const x = 0.6 + (i % 3) * 4.1, y = 1.45 + Math.floor(i / 3) * 1.75;
  card(s, x, y, 3.85, 1.55);
  s.addText(String(c), { x: x + 0.25, y: y + 0.15, w: 1.2, h: 1.2, fontSize: 44, bold: true, color: i < 4 ? C.accent1 : C.accent5, fontFace: THEME.headFontFace, valign: "middle", isTextBox: true, margin: 0 });
  s.addText([{ text: n, options: { bold: true, breakLine: true } }, { text: d, options: { color: MUTED } }], { x: x + 1.45, y: y + 0.2, w: 2.3, h: 1.15, fontSize: 15, color: C.text1, valign: "middle", isTextBox: true, margin: 0 });
});
bullets(s, [
  "Metrik: Hit@k (pasal acuan masuk k teratas), Recall@5, MRR. Tanpa LLM, murni retrieval",
  "Keyword = fulltext BM25 di Neo4j sebagai baseline tanpa pemahaman makna",
], { x: 0.6, y: 5.25, w: 12.1, h: 1.5 }, 15);

s = content(`Vector menemukan pasal acuan pada ${pct(o.vector["hit@5"])} pertanyaan (k = 5)`, "Evaluasi retrieval");
s.addChart(pres.charts.LINE, [
  { name: "Keyword (BM25)", labels: retr.kurva_hit.keyword.map((_, i) => String(i + 1)), values: retr.kurva_hit.keyword },
  { name: "Vector (e5)", labels: retr.kurva_hit.vector.map((_, i) => String(i + 1)), values: retr.kurva_hit.vector },
], {
  x: 0.6, y: 1.35, w: 7.4, h: 5.35, chartColors: [HEX.accent5, HEX.accent3], lineSize: 3, lineDataSymbol: "circle", lineDataSymbolSize: 7,
  valAxisMinVal: 0.6, valAxisMaxVal: 1, valAxisLabelFormatCode: "0%", valGridLine: { color: "E5E7EB", size: 0.75 }, catGridLine: { style: "none" },
  showLegend: true, legendPos: "b", showTitle: true, title: "Hit@k untuk k = 1 sampai 10", titleFontSize: 14, titleColor: HEX.dk1, titleFontFace: "+mn-lt",
  showCatAxisTitle: true, catAxisTitle: "k (jumlah pasal teratas)", catAxisTitleFontSize: 12, catAxisTitleColor: MUTED, ...CHART_TEXT,
});
const rows = [["", "Keyword", "Vector"], ["Hit@1", pct(o.keyword["hit@1"]), pct(o.vector["hit@1"])], ["Hit@5", pct(o.keyword["hit@5"]), pct(o.vector["hit@5"])], ["Hit@10", pct(o.keyword["hit@10"]), pct(o.vector["hit@10"])], ["Recall@5", pct(o.keyword["recall@5"]), pct(o.vector["recall@5"])], ["MRR", o.keyword.rr.toFixed(3).replace(".", ","), o.vector.rr.toFixed(3).replace(".", ",")]];
s.addTable(rows.map((r, i) => r.map((c, j) => ({ text: c, options: { bold: i === 0 || j === 0, color: i === 0 ? "FFFFFF" : HEX.dk1, fill: { color: i === 0 ? HEX.dk2 : i % 2 ? HEX.lt2 : "FFFFFF" }, align: j ? "center" : "left" } }))),
  { x: 8.35, y: 1.45, w: 4.35, colW: [1.55, 1.4, 1.4], fontSize: 14, rowH: 0.42, border: { type: "none" } });
bullets(s, [
  `Hybrid: ${pct(o.hybrid["hit@set"])} dengan rata-rata ${o.hybrid.jumlah_pasal.toFixed(1).replace(".", ",")} pasal`,
  "Pada k besar vector terus naik, keyword mentok",
], { x: 8.35, y: 4.3, w: 4.35, h: 2.3 }, 14);

s = content("Vector unggul saat mahasiswa memakai bahasa sehari-hari", "Evaluasi retrieval");
const catKeys = Object.keys(retr.per_kategori);
s.addChart(pres.charts.BAR, [
  { name: "Keyword hit@5", labels: catKeys, values: catKeys.map((c) => retr.per_kategori[c].keyword["hit@5"]) },
  { name: "Vector hit@5", labels: catKeys, values: catKeys.map((c) => retr.per_kategori[c].vector["hit@5"]) },
  { name: "Hybrid", labels: catKeys, values: catKeys.map((c) => retr.per_kategori[c].hybrid["hit@set"]) },
], {
  x: 0.6, y: 1.35, w: 7.6, h: 5.35, barDir: "col", barGapWidthPct: 60, chartColors: [HEX.accent5, HEX.accent3, HEX.accent2],
  valAxisMinVal: 0, valAxisMaxVal: 1, valAxisLabelFormatCode: "0%", showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0%",
  valGridLine: { color: "E5E7EB", size: 0.75 }, catGridLine: { style: "none" }, showLegend: true, legendPos: "b", ...CHART_TEXT,
});
const pf = retr.per_kategori.parafrase;
card(s, 8.5, 1.45, 4.2, 2.3);
s.addText([{ text: `${pct(pf.vector["hit@5"])} vs ${pct(pf.keyword["hit@5"])}`, options: { fontSize: 32, bold: true, color: HEX.accent3, breakLine: true, fontFace: THEME.headFontFace } }, { text: "hit@5 vector vs keyword pada pertanyaan parafrase", options: { fontSize: 14 } }],
  { x: 8.75, y: 1.6, w: 3.8, h: 2.0, color: C.text1, valign: "top", isTextBox: true, margin: 0 });
bullets(s, [
  "“Kalau ketahuan curang waktu seleksi masuk?” → keyword gagal, vector peringkat 1 (Pasal 46)",
  "Keyword 100% di faktual karena soal ditulis sambil membaca pasal: bias set uji, bukan keunggulan umum",
], { x: 8.5, y: 4.0, w: 4.2, h: 2.7 }, 14);

s = content("Temuan jujur: perluasan graph belum menambah akurasi", "Evaluasi retrieval");
card(s, 0.6, 1.45, 5.6, 4.6);
s.addText("Mengapa hybrid = vector?", { x: 0.9, y: 1.65, w: 5.0, h: 0.5, fontSize: 19, bold: true, color: C.text2, isTextBox: true, margin: 0 });
bullets(s, [
  "0 pertanyaan yang pasal acuannya hanya ditemukan lewat MERUJUK_KE",
  "Soal multi-pasal sudah ditemukan vector sendiri (recall 100%)",
  "16 dari 28 rujukan ada di BAB II (bentuk kelas), jarang ditanya",
  "Relasi MENGATUR ke Konsep belum dimuat",
  "Nilai graph saat ini: penjelasan, query struktural, integritas data",
], { x: 0.9, y: 2.3, w: 5.0, h: 4.2 }, 15);
const fails = [["IPK minimal lulus magister?", "76", "6", "Pasal panjang (4 jenjang) → embedding per pasal terlalu kasar"], ["IPK berapa supaya tidak di-DO?", "69, 75", "8", "“DO”, “tahun pertama” tak ada di teks"], ["Kuliah S1 dan S2 sekaligus?", "14, 15", ">10", "Istilah resmi: “Percepatan Pembelajaran / PSMM”"]];
s.addTable([["Pertanyaan gagal", "Acuan", "Rank", "Penyebab"], ...fails].map((r, i) => r.map((c, j) => ({ text: c, options: { bold: i === 0, color: i === 0 ? "FFFFFF" : HEX.dk1, fill: { color: i === 0 ? HEX.dk2 : i % 2 ? HEX.lt2 : "FFFFFF" }, align: j === 1 || j === 2 ? "center" : "left", valign: "middle" } }))),
  { x: 6.5, y: 1.45, w: 6.2, colW: [1.95, 0.8, 0.65, 2.8], fontSize: 12, rowH: [0.45, 0.85, 0.85, 0.85], border: { type: "none" } });
bullets(s, [
  [{ text: "Perbaikan 1: ", options: { bold: true } }, { text: "embedding per ayat" }],
  [{ text: "Perbaikan 2: ", options: { bold: true } }, { text: "node Konsep + sinonim (DO ↔ putus studi)" }],
], { x: 6.5, y: 5.2, w: 6.2, h: 1.5 }, 15);
s.addNotes("Sampaikan dengan jujur: ini hasil pengukuran, bukan klaim. Kegagalan memberi arah perbaikan yang jelas.");

// 9. Answers (only when results exist)
const hyb = answers.filter((a) => a.mode === "hybrid" && a.nilai !== null && a.nilai !== undefined);
if (hyb.length) {
  section("06", "Evaluasi jawaban", "Apakah jawaban LLM benar dan setia pada pasal yang diambil?");
  s = content(`Hybrid menjawab benar ${pct(share(hyb.filter((a) => a.kategori !== "luar-cakupan"), (a) => a.nilai))} pertanyaan dalam cakupan`, "Evaluasi jawaban");
  const cats = ["faktual", "aturan", "parafrase", "multi-pasal", "struktural", "luar-cakupan"];
  s.addChart(pres.charts.BAR, [{ name: "Benar (manual)", labels: cats, values: cats.map((c) => share(hyb.filter((a) => a.kategori === c), (a) => a.nilai) ?? 0) }], {
    x: 0.6, y: 1.35, w: 7.4, h: 5.35, barDir: "col", barGapWidthPct: 55, chartColors: [HEX.accent2],
    valAxisMinVal: 0, valAxisMaxVal: 1, valAxisLabelFormatCode: "0%", showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0%",
    valGridLine: { color: "E5E7EB", size: 0.75 }, catGridLine: { style: "none" }, showLegend: false,
    showTitle: true, title: "Jawaban benar per kategori, mode hybrid (dinilai manual)", titleFontSize: 14, titleColor: HEX.dk1, titleFontFace: "+mn-lt", ...CHART_TEXT,
  });
  const cited = hyb.filter((a) => a.kategori !== "luar-cakupan" && a.grounded !== null && a.grounded !== undefined);
  const oos = hyb.filter((a) => a.kategori === "luar-cakupan");
  const cy = answers.filter((a) => a.mode === "cypher");
  const cyOk = cy.filter((a) => Number(a.nilai) === 1).length;
  const tiles = [
    [`${cited.filter((a) => a.grounded).length}/${cited.length}`, "sitasi menunjuk pasal yang benar-benar diambil, tidak ada pasal karangan", C.accent4],
    [`${oos.filter((a) => a.refused).length}/${oos.length}`, "pertanyaan luar cakupan ditolak (UKT, nama rektor, ...)", C.accent4],
    [`3 → ${cyOk}/${cy.length}`, "soal struktural mode cypher, setelah query ikut dikirim ke LLM", C.accent3],
  ];
  tiles.forEach(([v, l, c], i) => {
    const y = 1.45 + i * 1.78;
    card(s, 8.35, y, 4.35, 1.6);
    s.addText(v, { x: 8.6, y: y + 0.12, w: 3.9, h: 0.75, fontSize: 32, bold: true, color: c, fontFace: THEME.headFontFace, isTextBox: true, margin: 0 });
    s.addText(l, { x: 8.6, y: y + 0.88, w: 3.9, h: 0.65, fontSize: 13, color: C.text1, isTextBox: true, margin: 0, valign: "top" });
  });
  s.addNotes("Gagal di parafrase sama dengan kegagalan retrieval (DO, S1+S2): pasalnya tidak terambil, dan LLM menolak alih-alih mengarang. Struktural rendah di hybrid karena jumlah pasal per BAB tidak ada di teks pasal; itu tugas mode cypher. Cypher awalnya 3/6 walau query-nya benar: LLM hanya menerima angka tanpa query. Setelah query ikut dikirim, 6/6.");
}

// 10. Closing
pres.addSection({ title: "Penutup" });
s = content("Kesimpulan dan langkah berikutnya", "Penutup");
card(s, 0.6, 1.45, 5.95, 4.9);
s.addText("Yang sudah terbukti", { x: 0.9, y: 1.65, w: 5.4, h: 0.5, fontSize: 19, bold: true, color: C.accent4, isTextBox: true, margin: 0 });
bullets(s, [
  `Akuisisi valid: ${parseOk}/${parseAll} cek struktur, 28/28 rujukan benar`,
  `Graph identik dengan sumber: ${kgOk}/${kgAll} cek lulus`,
  `Retrieval vector hit@5 ${pct(o.vector["hit@5"])}, unggul pada bahasa sehari-hari`,
  "Aturan numerik dijawab Z3 tanpa LLM",
  `Jawaban hybrid benar ${pct(share(hyb.filter((a) => a.kategori !== "luar-cakupan"), (a) => a.nilai))}, tanpa sitasi palsu`,
], { x: 0.9, y: 2.3, w: 5.4, h: 3.9 }, 17);
card(s, 6.75, 1.45, 5.95, 4.9);
s.addText("Langkah berikutnya", { x: 7.05, y: 1.65, w: 5.4, h: 0.5, fontSize: 19, bold: true, color: C.accent2, isTextBox: true, margin: 0 });
bullets(s, [
  "Ekstraksi Konsep + sinonim (MENGATUR), ditinjau manual",
  "Embedding per ayat untuk pasal panjang",
  "Ontologi di Protégé + reasoner",
  "Peraturan turunan (biaya, kode etik, panduan): 28 pasal mendelegasikan detail",
  "Uji dengan pertanyaan mahasiswa sungguhan",
], { x: 7.05, y: 2.3, w: 5.4, h: 3.9 }, 17);

(async () => {
  await pres.writeFile({ fileName: OUT });
  const { applyTheme } = require("./apply_theme.js");
  await applyTheme(OUT, THEME);
  console.log("->", OUT);
})();
