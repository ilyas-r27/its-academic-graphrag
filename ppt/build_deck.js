// Build the presentation from report/results/* and report/figures/*.
//   cd ppt && npm install && node build_deck.js   ->  ppt/GraphRAG-Peraturan-Akademik-ITS.pptx
// Style follows the department template: white slides, blue accent, ITS Informatika logo top right,
// and a bottom navbar that highlights the current section. Slide text is in English.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const FIG = (f) => path.join(ROOT, "report", "figures", f);
const RES = (f) => path.join(ROOT, "report", "results", f);
const LOGO = path.join(__dirname, "assets", "logo_informatika.png");
const OUT = process.env.DECK_OUT || path.join(__dirname, "GraphRAG-Peraturan-Akademik-ITS.pptx");

// ---------------------------------------------------------------- data
const readJson = (f) => JSON.parse(fs.readFileSync(RES(f), "utf8"));
const readJsonl = (f) => (fs.existsSync(RES(f)) ? fs.readFileSync(RES(f), "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);
const parseV = readJson("parse_validation.json");
const kgV = readJson("kg_validation.json");
const retr = readJson("retrieval_eval.json");
const answers = {
  groqHybrid: readJsonl("answers_hybrid.jsonl"),
  groqCypherV1: readJsonl("answers_cypher_v1.jsonl"),
  hybrid: readJsonl("answers_hybrid_haiku.jsonl"),
  vector: readJsonl("answers_vector_haiku.jsonl"),
  cypher: readJsonl("answers_cypher_haiku.jsonl"),
};
const pct = (x, d = 0) => `${(x * 100).toFixed(d)}%`;
const num = (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const graded = (rows) => rows.filter((a) => a.nilai !== null && a.nilai !== undefined);
const mean = (rows, f) => {
  const v = rows.map(f).filter((x) => x !== null && x !== undefined);
  return v.length ? v.reduce((a, b) => a + Number(b), 0) / v.length : null;
};

// ---------------------------------------------------------------- theme
const HEX = { blue: "3A6AD6", ink: "1A1A1A", body: "4A4A4A", dark: "333333", card: "F5F5F7", nav: "E1E1E1", pill: "CDCDCD", red: "D64545", gray: "8A8A8A", ring: "F7F7F7" };
const THEME = {
  name: "GraphRAG ITS",
  headFontFace: "Arial",
  bodyFontFace: "Arial",
  colors: {
    dk1: HEX.ink, lt1: "FFFFFF", dk2: HEX.dark, lt2: HEX.card,
    accent1: HEX.blue, accent2: HEX.red, accent3: HEX.gray, accent4: "2E9E6B",
    accent5: HEX.pill, accent6: HEX.nav, hlink: HEX.blue, folHlink: HEX.gray,
  },
};

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "GraphRAG for ITS Academic Regulations";
const C = pres.SchemeColor;
const SH = pres.shapes;

const X0 = 0.75, CW = 11.83; // content left edge and width
const NAV = ["Background", "Preprocessing", "Graph", "Validation", "Retrieval", "Evaluation", "Application", "Conclusion"];
const LOGO_BOX = { x: 10.21, y: 0, w: 3.125, h: 0.75 };

// ---------------------------------------------------------------- layouts
// One content layout per section, so the navbar (with its active pill) lives on the layout.
const NAVBAR = { x: 0.9, y: 6.75, w: 11.53, h: 0.42 };
const PILL_W = (12.32 - 1.45 - 7 * 0.08) / 8;
NAV.forEach((active) => {
  const objects = [
    { image: { ...LOGO_BOX, path: LOGO } },
    { text: { text: "", options: { ...NAVBAR, shape: SH.ROUNDED_RECTANGLE, rectRadius: NAVBAR.h / 2, fill: { color: C.accent6 }, line: { type: "none" } } } },
    { text: { text: "", options: { x: 1.03, y: 6.825, w: 0.27, h: 0.27, shape: SH.OVAL, fill: { color: "000000" }, line: { type: "none" } } } },
  ];
  NAV.forEach((label, i) => {
    const on = label === active;
    objects.push({ text: { text: label, options: {
      x: 1.45 + i * (PILL_W + 0.08), y: 6.81, w: PILL_W, h: 0.3, shape: SH.ROUNDED_RECTANGLE, rectRadius: 0.15,
      fill: { color: on ? C.background1 : C.accent5 }, line: { type: "none" },
      fontSize: 10, bold: on, color: on ? C.accent1 : C.text2, align: "center", valign: "middle", margin: 0,
    } } });
  });
  objects.push(
    { placeholder: { options: { name: "eyebrow", type: "body", x: X0, y: 0.28, w: 9.2, h: 0.3, fontSize: 12, bold: true, color: C.accent1, valign: "middle", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: X0, y: 0.6, w: 9.3, h: 0.7, fontSize: 30, bold: true, color: C.text1, valign: "middle", align: "left", margin: 0 }, text: "" } },
  );
  pres.defineSlideMaster({ title: `Content - ${active}`, background: { color: C.background1 }, objects });
});

// Cover / closing: grey ring, side arrows, blue page box.
const RING = { cx: 6.667, cy: 3.83, r: 4.375, t: 0.66 };
pres.defineSlideMaster({
  title: "Cover",
  background: { color: C.background1 },
  objects: [
    { text: { text: "", options: { x: RING.cx - RING.r, y: RING.cy - RING.r, w: 2 * RING.r, h: 2 * RING.r, shape: SH.OVAL, fill: { color: HEX.ring }, line: { type: "none" } } } },
    { text: { text: "", options: { x: RING.cx - RING.r + RING.t, y: RING.cy - RING.r + RING.t, w: 2 * (RING.r - RING.t), h: 2 * (RING.r - RING.t), shape: SH.OVAL, fill: { color: C.background1 }, line: { type: "none" } } } },
    ...[RING.cx - RING.r + RING.t / 2, RING.cx + RING.r - RING.t / 2].map((cx, i) => ({ text: { text: i ? "›" : "‹", options: {
      x: cx - 0.46, y: RING.cy - 0.46, w: 0.92, h: 0.92, shape: SH.OVAL, fill: { color: C.background1 }, line: { type: "none" },
      fontSize: 30, bold: true, color: C.accent1, align: "center", valign: "middle", margin: 0,
    } } })),
    { image: { ...LOGO_BOX, path: LOGO } },
    { text: { text: "Knowledge-Based Systems Engineering", options: { x: 0.45, y: 0.25, w: 5, h: 0.35, fontSize: 11, bold: true, color: C.text1, margin: 0 } } },
  ],
});

// ---------------------------------------------------------------- helpers
const pad = (n) => String(n).padStart(2, "0");
let slideNo = 0, lastSection = null;
function useSection(title) {
  if (title !== lastSection) pres.addSection({ title });
  lastSection = title;
}
function content(section, eyebrow, title, notes) {
  slideNo += 1;
  useSection(section);
  const s = pres.addSlide({ masterName: `Content - ${section}`, sectionTitle: section });
  s.addText(eyebrow.toUpperCase(), { placeholder: "eyebrow", charSpacing: 3 });
  s.addText(title, { placeholder: "title" });
  s.addText(pad(slideNo), { x: 1.03, y: 6.825, w: 0.27, h: 0.27, fontSize: 9, bold: true, color: C.background1, align: "center", valign: "middle", isTextBox: true, margin: 0 });
  if (notes) s.addNotes(notes);
  return s;
}
function cover(notes) {
  slideNo += 1;
  const sec = slideNo === 1 ? "Opening" : "Closing";
  useSection(sec);
  const s = pres.addSlide({ masterName: "Cover", sectionTitle: sec });
  s.addText(pad(slideNo), { x: 12.68, y: 5.05, w: 0.65, h: 0.65, shape: SH.RECTANGLE, fill: { color: C.accent1 }, fontSize: 13, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0 });
  if (notes) s.addNotes(notes);
  return s;
}
function box(s, x, y, w, h, fill = C.background2, r = 0.18) {
  s.addShape(SH.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { type: "none" }, rectRadius: r });
}
function pill(s, text, x, y, w, h, o = {}) {
  s.addText(text, { x, y, w, h, shape: SH.ROUNDED_RECTANGLE, rectRadius: h / 2, fill: { color: o.fill || C.background1 }, line: { type: "none" },
    fontSize: o.size || 14, bold: o.bold !== false, color: o.color || C.accent1, align: o.align || "center", valign: "middle", margin: o.margin ?? 0, fontFace: o.font });
}
function text(s, t, x, y, w, h, o = {}) {
  s.addText(t, { x, y, w, h, fontSize: 14, color: C.text2, valign: "top", isTextBox: true, margin: 0, ...o });
}
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
// Fit an image inside a box, keeping its aspect ratio, centred.
function image(s, file, bx, name) {
  const { w, h } = pngSize(file);
  const k = Math.min(bx.w / w, bx.h / h);
  s.addImage({ path: file, x: bx.x + (bx.w - w * k) / 2, y: bx.y + (bx.h - h * k) / 2, w: w * k, h: h * k, objectName: name, altText: name });
}
// Image on a grey card with padding.
function framed(s, file, x, y, w, h, name) {
  box(s, x, y, w, h);
  image(s, file, { x: x + 0.18, y: y + 0.18, w: w - 0.36, h: h - 0.36 }, name);
}
function badge(s, label, x, y, d = 0.5, fill = C.accent1, size = 16) {
  s.addText(label, { x, y, w: d, h: d, shape: SH.OVAL, fill: { color: fill }, line: { type: "none" }, fontSize: size, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0 });
}
function iconHead(s, glyph, title, x, y) {
  s.addText(glyph, { x, y, w: 0.62, h: 0.62, shape: SH.OVAL, fill: { color: C.background1 }, line: { type: "none" }, fontSize: 20, bold: true, color: C.accent1, align: "center", valign: "middle", margin: 0 });
  text(s, title, x + 0.78, y, 2.9, 0.62, { fontSize: 18, bold: true, color: C.accent1, valign: "middle" });
}
// Grey pill with a white value pill on the left and a label (the template's "4 hours  Simulated peak period").
function statPill(s, value, label, x, y, w, h = 0.72, vw = 1.45) {
  pill(s, "", x, y, w, h, { fill: C.background2 });
  pill(s, value, x + 0.08, y + 0.08, vw, h - 0.16, { size: 15 });
  text(s, label, x + vw + 0.25, y, w - vw - 0.35, h, { fontSize: 13, valign: "middle", color: C.text2 });
}
const caption = (s, t, x, y, w) => text(s, t, x, y, w, 0.35, { fontSize: 11, italic: true, color: C.accent3 });
const bulletList = (items) => items.map((t, i) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: i < items.length - 1 } }));
const TABLE_HEAD = { bold: true, color: "FFFFFF", fill: { color: HEX.blue } };
const TABLE_OPTS = { fontSize: 13, rowH: 0.4, border: { type: "solid", pt: 0.75, color: HEX.nav }, valign: "middle" };

// ---------------------------------------------------------------- numbers
const J = parseV.jumlah, K = parseV.koreksi;
const nNode = 1 + J.bab + J.pasal + J.ayat, nRel = J.ayat + J.pasal + J.bab + J.rujukan;
const parseOk = parseV.cek_struktur.filter((c) => c.lulus).length, parseAll = parseV.cek_struktur.length;
const kgOk = kgV.cek.filter((c) => c.lulus).length, kgAll = kgV.cek.length;
const o = retr.keseluruhan;
const inScope = (rows) => graded(rows).filter((a) => a.kategori !== "luar-cakupan");
const score = (rows) => mean(inScope(rows), (a) => a.nilai);
const hybridScore = score(answers.hybrid);
const groqScore = score(answers.groqHybrid);

// ================================================================ 1. Cover
let s = cover("Introduce the team. The system answers student questions about ITS Rector Regulation No. 33 of 2025, with the knowledge graph as the source of truth and the LLM only as a language interface.");
// small knowledge-graph mark: three nodes and two edges
s.addShape(SH.LINE, { x: 6.2, y: 1.12, w: 0.47, h: 0.33, flipV: true, line: { color: HEX.blue, width: 3 } });
s.addShape(SH.LINE, { x: 6.67, y: 1.12, w: 0.47, h: 0.33, line: { color: HEX.blue, width: 3 } });
[[6.05, 1.3], [6.52, 0.97], [6.99, 1.3]].forEach(([x, y]) => s.addShape(SH.OVAL, { x, y, w: 0.3, h: 0.3, fill: { color: C.accent1 }, line: { type: "none" } }));
text(s, "Final Project · RSBP", 3.67, 1.8, 6, 0.45, { fontSize: 18, bold: true, color: C.text1, align: "center" });
text(s, "GraphRAG for ITS\nAcademic Regulations", 2.67, 2.3, 8, 1.6, { fontSize: 46, bold: true, color: C.accent1, align: "center", valign: "middle", lineSpacingMultiple: 0.95 });
text(s, "Question answering over ITS Rector Regulation No. 33 of 2025 with a Neo4j knowledge graph and a Z3 rule engine", 3.42, 4.0, 6.5, 0.6, { fontSize: 13, color: C.text2, align: "center" });
pill(s, "Knowledge Graph + Rule Engine", 4.92, 4.75, 3.5, 0.5, { fill: C.accent1, color: C.background1, size: 13 });
text(s, "Muhammad Ilyas Rusdi · 5025241007\nRazan Widya Reswara · 5025241004\nBismantaka Revano Dirgantara · 5025241075", 3.67, 5.45, 6, 0.85, { fontSize: 12, color: C.text2, align: "center", lineSpacingMultiple: 1.15 });

// ================================================================ 2. Background
s = content("Background", "Background", "Problem, goal, and scope",
  "The main problem is not the language model, but how the regulation's knowledge is acquired, checked, and stored correctly. Example: the conditions for academic leave are in Article 74, the study time limit in Article 72; students have to connect them themselves.");
[
  ["!", "Problem", "The 2025 Academic Regulation is a 56-page scanned PDF whose articles cross-reference each other. A plain LLM chatbot can answer confidently but wrongly, without citing the legal basis."],
  ["✓", "Goal", "A Q&A system whose answers come from a knowledge graph of the regulation, always cite the article, and answer numeric rules exactly with a rule engine."],
  ["§", "Scope", "One document: ITS Rector Regulation No. 33 of 2025 on Academic Regulations. The LLM is only a language interface, never the source of truth."],
].forEach(([g, t, d], i) => {
  const x = X0 + i * 4.01;
  box(s, x, 1.5, 3.81, 3.4);
  iconHead(s, g, t, x + 0.3, 1.8);
  text(s, d, x + 0.3, 2.7, 3.25, 2.0, { fontSize: 14 });
});
statPill(s, "56 pages", "scanned PDF", X0, 5.4, 3.81);
statPill(s, `${J.pasal} articles`, `in ${J.bab} chapters, ${J.ayat} clauses`, X0 + 4.01, 5.4, 3.81);
statPill(s, `${J.rujukan}`, "cross-references between articles", X0 + 8.02, 5.4, 3.81);

// ================================================================ 3. Architecture
s = content("Background", "Background", "System architecture",
  "Flow A runs once: PDF to JSON to Neo4j to embeddings, with validation at every stage. Flow B runs per question: retrieval from the graph, the LLM phrases an answer only from that context, and numeric rules are answered by Z3. The diagram labels are in Indonesian.");
framed(s, FIG("01_pipeline.png"), X0, 1.45, CW, 4.25, "Two-flow architecture diagram");
pill(s, "A · Offline: PDF → JSON → Neo4j → embeddings", X0, 5.9, 5.8, 0.5, { fill: C.accent1, color: C.background1, size: 13 });
pill(s, "B · Online: retrieval → LLM / Z3 → answer + sources", X0 + 6.03, 5.9, 5.8, 0.5, { fill: C.background2, color: C.text1, size: 13 });

// ================================================================ 4-8. Preprocessing
s = content("Preprocessing", "Preprocessing · overview", "Seven steps from PDF to graph",
  "Each step has an output that can be checked. Steps 1 to 6 are in kg/parse_pdf.py, step 7 in kg/load_graph.py and kg/embed.py. Re-running gives the same result.");
const steps = [
  ["Text extraction", "PyMuPDF reads the OCR text layer of each page", `${num(J.baris_pdf + 211)} lines`],
  ["Remove noise", "Page numbers, SALINAN stamp, OCR specks", "−211 lines"],
  ["Fix headings", "“Pasa18” → Pasal 8, “DAB III” → BAB III", "19 headings"],
  ["Detect structure", "Chapter › Part › Article; article numbers must be sequential", `${J.bab} chapters, ${J.pasal} articles`],
  ["OCR corrections", "Manual correction file re-applied on every run", `${K.pasal_diketik_ulang} articles retyped`],
  ["Clauses & refs", "Split at (n); regex “Pasal N” between articles", `${J.ayat} clauses, ${J.rujukan} refs`],
  ["Embed & load", "e5-small, 384 dims; MERGE into Neo4j", `${nNode} nodes`],
];
const SW = 1.55, SG = (CW - 7 * SW) / 6;
steps.forEach(([t, d, v], i) => {
  const x = X0 + i * (SW + SG);
  box(s, x, 1.5, SW, 3.45);
  badge(s, String(i + 1), x + 0.17, 1.7);
  text(s, t, x + 0.17, 2.35, SW - 0.3, 0.6, { fontSize: 14, bold: true, color: C.text1 });
  text(s, d, x + 0.17, 3.0, SW - 0.3, 1.15, { fontSize: 11 });
  pill(s, v, x + 0.1, 4.2, SW - 0.2, 0.55, { size: 11 });
});
pill(s, "data/raw/PR33-2025.pdf", X0, 5.4, 3.4, 0.5, { fill: C.background2, color: C.text1, size: 12, bold: false });
text(s, "→", X0 + 3.45, 5.4, 0.7, 0.5, { fontSize: 22, bold: true, color: C.accent1, align: "center", valign: "middle" });
pill(s, "data/processed/PR33-2025.json", X0 + 4.2, 5.4, 3.6, 0.5, { fill: C.background2, color: C.text1, size: 12, bold: false });
text(s, "→", X0 + 7.85, 5.4, 0.7, 0.5, { fontSize: 22, bold: true, color: C.accent1, align: "center", valign: "middle" });
pill(s, `Neo4j: ${nNode} nodes, ${nRel} relationships`, X0 + 8.6, 5.4, 3.23, 0.5, { fill: C.accent1, color: C.background1, size: 12 });

s = content("Preprocessing", "Preprocessing · steps 1–2", "Text extraction and noise removal",
  "The PDF is a scan with an OCR text layer. The sample lines on the left come from the real PDF. Noise lines are dropped by regex patterns; everything else moves on, including broken lines, because they are fixed in steps 3, 5, and 6.");
text(s, "Raw line from the PDF", X0, 1.45, 3.6, 0.4, { fontSize: 15, bold: true, color: C.accent3 });
text(s, "Treatment", X0 + 3.95, 1.45, 3.0, 0.4, { fontSize: 15, bold: true, color: C.accent1 });
[
  ["SALINAN", "Dropped: document stamp", true],
  ["5", "Dropped: page number", true],
  ["r", "Dropped: OCR speck", true],
  ["Pasa18", "Fixed in step 3", false],
  ["(1)", "Joined in step 6", false],
  ["dimaksud'dalam Pasal 3", "Corrected in step 5", false],
].forEach(([raw, act, drop], i) => {
  const y = 1.95 + i * 0.7;
  pill(s, raw, X0, y, 3.6, 0.55, { fill: C.background2, color: C.text1, size: 13, bold: false, font: "Courier New", align: "left", margin: 12 });
  s.addShape(SH.OVAL, { x: X0 + 3.68, y: y + 0.21, w: 0.13, h: 0.13, fill: { color: C.accent1 }, line: { type: "none" } });
  pill(s, act, X0 + 3.95, y, 2.95, 0.55, { fill: drop ? "FBE9E9" : C.background2, color: drop ? C.accent2 : C.accent1, size: 13 });
});
[[J.baris_pdf + 211, "raw lines from 56 pages"], [211, "noise lines dropped"], [J.baris_pdf, "clean lines kept"], [19, "broken article/chapter headings"]]
  .forEach(([v, l], i) => {
    const x = 7.9 + (i % 2) * 2.39, y = 1.5 + Math.floor(i / 2) * 1.5;
    box(s, x, y, 2.29, 1.35);
    text(s, num(v), x + 0.22, y + 0.15, 1.9, 0.62, { fontSize: 28, bold: true, color: i === 1 ? C.accent2 : C.accent1 });
    text(s, l, x + 0.22, y + 0.8, 1.95, 0.45, { fontSize: 12 });
  });
box(s, 7.9, 4.6, 4.68, 1.6);
text(s, [
  { text: "Document boundaries. ", options: { bold: true, color: HEX.ink } },
  { text: "The preamble (Menimbang, Mengingat) is skipped until “BAB I”, and reading stops at “Ditetapkan di”, so only the body of the regulation goes in." },
], 8.12, 4.78, 4.3, 1.3, { fontSize: 13 });

s = content("Preprocessing", "Preprocessing · steps 3–4", "Fixing headings and detecting structure",
  "Headings garbled by OCR are repaired with heading-specific regexes. The key to step 4: a line “Pasal N” only counts as a new article if its number is sequential. The example on the right is real: while the parser is inside Article 44, a line “Pasal 40” appears that is really a wrapped reference, and it is rejected.");
text(s, "OCR text", X0, 1.45, 2.4, 0.4, { fontSize: 15, bold: true, color: C.accent3 });
text(s, "After normalisation", X0 + 3.0, 1.45, 3.0, 0.4, { fontSize: 15, bold: true, color: C.accent1 });
[["Pasa18", "Pasal 8"], ["Pawl 34", "Pasal 34"], ["Pasal 44 I", "Pasal 44"], ["DAB III", "BAB III"], ["BAB N", "BAB IV"]].forEach(([a, b], i) => {
  const y = 1.95 + i * 0.72;
  pill(s, a, X0, y, 2.4, 0.56, { fill: C.background2, color: C.text1, size: 14, bold: false, font: "Courier New" });
  text(s, "→", X0 + 2.45, y, 0.5, 0.56, { fontSize: 20, bold: true, color: C.accent1, align: "center", valign: "middle" });
  pill(s, b, X0 + 3.0, y, 2.4, 0.56, { fill: C.background2, size: 14 });
});
caption(s, "I, l, and O read where a digit belongs become 1, 1, and 0", X0, 5.6, 5.6);
box(s, 6.75, 1.45, 5.83, 4.95);
text(s, "Article numbers must be sequential", 7.05, 1.65, 5.2, 0.45, { fontSize: 18, bold: true, color: C.accent1 });
text(s, "A line “Pasal N” only starts a new article if N is the previous number + 1 or + 2, so a reference that wraps onto its own line cannot split an article.", 7.05, 2.15, 5.25, 0.9, { fontSize: 13 });
box(s, 7.05, 3.1, 5.23, 1.75, C.background1, 0.12);
text(s, "Parser is inside Article 44:", 7.25, 3.2, 4.8, 0.35, { fontSize: 12, bold: true, color: C.accent3 });
text(s, "…sebagaimana diatur dalam\nPasal 40\n(2) …", 7.25, 3.55, 4.8, 1.0, { fontSize: 13, fontFace: "Courier New", color: C.text1 });
pill(s, "Rejected: 40 is not 45/46", 9.75, 3.9, 2.35, 0.45, { fill: "FBE9E9", color: C.accent2, size: 12 });
["Chapter", "Part", "Paragraph", "Article"].forEach((t, i) => {
  pill(s, t, 7.05 + i * 1.33, 5.2, 1.1, 0.45, { fill: i === 3 ? C.accent1 : C.background1, color: i === 3 ? C.background1 : C.text1, size: 12 });
  if (i < 3) text(s, "›", 8.15 + i * 1.33, 5.2, 0.23, 0.45, { fontSize: 18, bold: true, color: C.accent1, align: "center", valign: "middle" });
});
caption(s, "BAB › Bagian › Paragraf › Pasal; chapter and part titles are stored too", 7.05, 5.8, 5.3);

s = content("Preprocessing", "Preprocessing · step 5", "Manual OCR corrections, tracked in git",
  "Figure: left the PDF page, middle the raw OCR text, right the final text that goes into the graph. The parser's JSON output is never edited by hand; every change lives in the correction file and is re-applied on every run. The articles that changed most are the ones with tables: 53, 54, 68, 71, 77.");
framed(s, FIG("06_ocr_contoh.png"), X0, 1.45, CW, 2.65, "OCR correction example, Article 32");
statPill(s, String(K.pasal_diketik_ulang), "articles retyped from the page image", X0, 4.35, 3.81, 0.72, 1.1);
statPill(s, String(K.jumlah_koreksi_kata), `word fixes in ${K.pasal_dengan_koreksi_kata} articles`, X0 + 4.01, 4.35, 3.81, 0.72, 1.1);
statPill(s, String(K.frasa_global), "global phrases, applied to all articles", X0 + 8.02, 4.35, 3.81, 0.72, 1.1);
box(s, X0, 5.3, CW, 1.1);
text(s, [
  { text: "data/corrections/PR33-2025.json  ", options: { bold: true, color: HEX.blue, fontFace: "Courier New" } },
  { text: "is re-applied on every parser run: tracked in git, repeatable, and stale corrections raise a warning. Text is checked against the page image, keeping typos that exist in the original. On average only 1.67% of an article's text changes." },
], X0 + 0.3, 5.42, CW - 0.6, 0.9, { fontSize: 13, valign: "middle" });

s = content("Preprocessing", "Preprocessing · steps 6–7", "Clauses, references, embeddings, load",
  "Example Article 33: six clauses, and clause (1) mentions Article 29, which becomes a MERUJUK_KE relationship. Ids are derived from the numbers, so the loader uses MERGE and is safe to re-run.");
box(s, X0, 1.45, 5.9, 4.95);
text(s, "Article 33 · Chapter IV · Part Five: Intermediate Semester", X0 + 0.3, 1.6, 5.4, 0.45, { fontSize: 14, bold: true, color: C.accent1 });
const p33 = [
  [{ text: "The Intermediate Semester referred to in " }, { text: "Article 29", options: { bold: true, color: HEX.red } }, { text: "(2) may be held at most once a year…" }],
  [{ text: "Learning in one Intermediate Semester is equivalent to…" }],
  [{ text: "Held for at most 8 weeks." }],
  [{ text: "Course load at most 9 credits (sks)." }],
  [{ text: "Open to students at risk of the study-time evaluation…" }],
  [{ text: "Implementation is set by a Rector's Decree…" }],
];
p33.forEach((runs, i) => {
  const y = 2.15 + i * 0.6;
  pill(s, `:A${i + 1}`, X0 + 0.3, y + 0.06, 0.7, 0.4, { size: 11, font: "Courier New" });
  text(s, runs, X0 + 1.15, y, 4.5, 0.55, { fontSize: 11, valign: "middle" });
});
pill(s, "(:Pasal 33)-[:MERUJUK_KE]->(:Pasal 29)", X0 + 0.3, 5.8, 5.3, 0.45, { fill: C.accent1, color: C.background1, size: 12, font: "Courier New" });
[
  ["Clauses", "Split at the (n) marker; deterministic id PR33-2025:P33:A4"],
  ["References", "Regex “Pasal N” and “Pasal N sampai dengan Pasal M”; references to national laws and self-references dropped"],
  ["Embeddings", "“passage: Pasal N (chapter title): text” → multilingual-e5-small, 384 dims, cosine vector index"],
  ["Load", `MERGE on id: ${nNode} nodes, ${nRel} relationships; re-running adds nothing`],
].forEach(([t, d], i) => {
  const y = 1.45 + i * 1.29;
  box(s, 6.9, y, 5.68, 1.14);
  badge(s, String(i + 1), 7.1, y + 0.3, 0.5, C.accent1, 14);
  text(s, t, 7.8, y + 0.12, 4.6, 0.35, { fontSize: 15, bold: true, color: C.text1 });
  text(s, d, 7.8, y + 0.47, 4.6, 0.6, { fontSize: 12 });
});

// ================================================================ 9-10. Graph
s = content("Graph", "Knowledge representation", "Knowledge graph schema and contents",
  "Text is stored at two levels: articles for context and embeddings, clauses for precise answers. References are relationships, not text, so a referenced article can be retrieved even when its text does not resemble the question.");
framed(s, FIG("02_schema.png"), X0, 1.45, 6.6, 4.95, "Graph schema");
[["1", "Document (PR33-2025)"], [String(J.bab), "Chapters (Bab)"], [String(J.pasal), "Articles (Pasal) + 384-d embedding"], [String(J.ayat), "Clauses (Ayat)"], [String(J.rujukan), "MERUJUK_KE references"]]
  .forEach(([v, l], i) => statPill(s, v, l, 7.6, 1.45 + i * 0.86, 4.98, 0.7, 1.2));
caption(s, "Unique id + constraint: PR33-2025:P33:A4", 7.65, 5.85, 4.9);

s = content("Graph", "Knowledge representation", "The same graph in Neo4j Browser",
  "The same result as the schema, straight from the database. db.schema.visualization() is not used because it shows relationships that do not exist; querying directly shows exactly the 4 relationship patterns of the schema.");
framed(s, FIG("18_neo4j_hierarki_bab9.png"), X0, 1.45, 5.82, 3.3, "Neo4j Browser: Chapter IX hierarchy");
framed(s, FIG("19_neo4j_rujukan.png"), X0 + 6.01, 1.45, 5.82, 3.3, "Neo4j Browser: reference network");
caption(s, "Chapter IX: 4 articles (72–75) and 17 clauses, matching the JSON", X0 + 0.1, 4.85, 5.6);
caption(s, `MERUJUK_KE: ${J.rujukan} references among 36 articles`, X0 + 6.11, 4.85, 5.6);
text(s, "Relationship patterns in the database", X0, 5.35, 5, 0.35, { fontSize: 13, bold: true, color: C.text1 });
[["Clause→Article", J.ayat], ["Article→Chapter", J.pasal], ["Chapter→Document", J.bab], ["Article→Article", J.rujukan]].forEach(([t, v], i) =>
  statPill(s, String(v), t, X0 + i * 2.98, 5.75, 2.83, 0.6, 0.85));

// ================================================================ 11-12. Validation
s = content("Validation", `Validation · ${parseOk}/${parseAll} parsing checks, ${kgOk}/${kgAll} graph checks`, "Every stage checked independently",
  "The key idea: every stage is compared with something outside itself. Text is checked against the PDF page image, the graph against the JSON, and Cypher query results against a plain Python computation. All automatic, in report/scripts, and re-runnable.");
text(s, "Expected (independent source)", X0, 1.4, 5.6, 0.4, { fontSize: 15, bold: true, color: C.accent3, align: "center" });
text(s, "System result", 6.85, 1.4, 5.73, 0.4, { fontSize: 15, bold: true, color: C.accent1, align: "center" });
s.addShape(SH.LINE, { x: 6.6, y: 1.4, w: 0, h: 5.05, line: { color: HEX.nav, width: 1 } });
[
  ["Articles in PDF complete, in order", "Art. 1–91", `${J.pasal} articles`, "PDF numbering"],
  ["Clauses numbered in order", String(J.ayat), `${J.ayat} clauses`, "article text"],
  ["Nodes & relationships in Neo4j", `${nNode} / ${nRel}`, `${nNode} / ${nRel}`, "JSON"],
  ["Article & clause text in graph", `${J.pasal + J.ayat} texts`, "identical", "JSON"],
  ["Cypher query results", "Python count", "same", "Python on JSON"],
  ["Reload (MERGE)", "+0", "+0 nodes", "before vs after"],
  ["Write query via Text2Cypher", "rejected", "rejected twice", "regex + read tx"],
].forEach(([label, exp, got, src], i) => {
  const y = 1.9 + i * 0.65;
  pill(s, "", X0, y, 5.6, 0.53, { fill: C.background2 });
  text(s, label, X0 + 0.3, y, 3.35, 0.53, { fontSize: 13, valign: "middle", color: C.text1 });
  pill(s, exp, X0 + 3.75, y + 0.05, 1.77, 0.43, { color: C.accent3, size: 13 });
  s.addShape(SH.OVAL, { x: 6.53, y: y + 0.2, w: 0.14, h: 0.14, fill: { color: C.accent1 }, line: { type: "none" } });
  pill(s, "", 6.85, y, 5.73, 0.53, { fill: C.background2 });
  pill(s, got, 6.93, y + 0.05, 1.77, 0.43, { size: 13 });
  badge(s, "✓", 8.85, y + 0.1, 0.33, C.accent1, 12);
  text(s, [{ text: "Match", options: { bold: true, color: HEX.ink } }, { text: `  · checked vs ${src}`, options: { color: HEX.gray } }], 9.28, y, 3.2, 0.53, { fontSize: 12, valign: "middle" });
});

s = content("Validation", "Validation · reference audit", "All 28 cross-references are correct",
  "MERUJUK_KE is the part of the graph used by hybrid mode, so it was audited in full, not sampled. Each relationship was read together with its source sentence. The full table is in report/results/rujukan_audit.md.");
[["100%", "Precision", "28/28 references read with their source sentence, all correct"], ["100%", "Recall", "Every “pasal” mention in the text (including OCR “Pasa1”) caught by the regex"]].forEach(([v, t, d], i) => {
  const y = 1.45 + i * 2.5;
  box(s, X0, y, 4.6, 2.3);
  text(s, t, X0 + 0.35, y + 0.25, 3.9, 0.4, { fontSize: 16, bold: true, color: C.text1 });
  text(s, v, X0 + 0.35, y + 0.65, 3.9, 0.9, { fontSize: 44, bold: true, color: C.accent1 });
  text(s, d, X0 + 0.35, y + 1.5, 3.9, 0.7, { fontSize: 12 });
});
box(s, 5.6, 1.45, 6.98, 4.8);
[["Article 33 → Article 29", "“(1) The Intermediate Semester as regulated in Article 29 paragraph (2) may be held at most once in one academic year…”"],
 ["Article 75 → Article 69", "“c. fails the Preparation Stage evaluation as regulated in Article 69 paragraph (1) letter a;”"]].forEach(([h, q], i) => {
  const y = 1.7 + i * 2.05;
  pill(s, h, 5.9, y, 3.2, 0.48, { fill: C.accent1, color: C.background1, size: 13 });
  box(s, 5.9, y + 0.65, 6.38, 1.2, C.background1, 0.12);
  text(s, q, 6.1, y + 0.75, 6.0, 1.0, { fontSize: 13, italic: true, color: C.text1, valign: "middle" });
});
caption(s, "Quotes translated from the Indonesian original", 5.9, 5.75, 6.3);

// ================================================================ 13. Retrieval
s = content("Retrieval", "Inference", "Three retrieval modes and one exact rule",
  "IPS is the semester GPA. Rule engine example: IPS 3.2 → Z3 finds 22 credits, then proves no other value is consistent with the knowledge base. If retrieval returns nothing, the LLM is not called and the answer is “not found”.");
[
  ["Vector", "Top 5 articles by embedding similarity to the question. The “plain RAG” baseline."],
  ["Hybrid", "Vector results expanded through the graph with the articles they reference (MERUJUK_KE)."],
  ["Cypher", "The LLM writes a read-only query for structural questions: count, list, who references whom."],
].forEach(([t, d], i) => {
  const x = X0 + i * 4.01;
  box(s, x, 1.45, 3.81, 2.3);
  iconHead(s, String(i + 1), t, x + 0.3, 1.65);
  text(s, d, x + 0.3, 2.45, 3.25, 1.15, { fontSize: 13 });
});
box(s, X0, 3.95, CW, 2.45);
text(s, "Z3 rule engine · Article 51(2)", X0 + 0.3, 4.1, 5.5, 0.45, { fontSize: 16, bold: true, color: C.accent1 });
[["IPS < 2.50", "18 credits"], ["2.50 ≤ IPS < 3.00", "20 credits"], ["3.00 ≤ IPS < 3.50", "22 credits"], ["IPS ≥ 3.50", "24 credits"]].forEach(([c, v], i) => {
  const y = 4.62 + i * 0.43;
  text(s, c, X0 + 0.3, y, 2.4, 0.38, { fontSize: 13, fontFace: "Courier New", color: C.text1, valign: "middle" });
  pill(s, v, X0 + 2.8, y + 0.02, 1.3, 0.34, { size: 12 });
});
text(s, bulletList([
  "The LLM only phrases answers from the retrieved context and must cite the article",
  "A Z3 answer is returned only if it is entailed: KB ∧ (sks ≠ v) must be UNSAT",
  "No LLM involved, so no hallucination; conflicting sources show up as an unsat core",
]), 5.6, 4.6, 6.7, 1.7, { fontSize: 13, paraSpaceAfter: 6 });

// ================================================================ 14-15. Evaluation
const nRetr = retr.jumlah_pertanyaan;
s = content("Evaluation", `Evaluation · retrieval, ${nRetr} keyed questions`, `Vector finds the key article ${pct(o.vector["hit@5"])} of the time`,
  `The test set has 54 questions; ${nRetr} of them have key articles for retrieval (structural and out-of-scope questions are graded in the answer evaluation). Keyword is Neo4j full-text BM25, a baseline without semantics. Honest finding: hybrid equals vector here, because no question's key article is reachable only through MERUJUK_KE.`);
box(s, X0, 1.45, 5.82, 2.6);
text(s, "Hit@5: key article in the top 5", X0 + 0.3, 1.6, 5.2, 0.4, { fontSize: 15, bold: true, color: C.text1 });
text(s, pct(o.vector["hit@5"]), X0 + 0.3, 2.05, 2.5, 1.0, { fontSize: 54, bold: true, color: C.accent1 });
text(s, "vector (e5-small)", X0 + 0.3, 3.1, 2.6, 0.35, { fontSize: 13 });
statPill(s, pct(o.keyword["hit@5"]), "keyword BM25", X0 + 2.85, 2.05, 2.75, 0.62, 1.0);
statPill(s, pct(o.hybrid["hit@set"]), "hybrid", X0 + 2.85, 2.82, 2.75, 0.62, 1.0);
const pf = retr.per_kategori.parafrase;
box(s, X0 + 6.01, 1.45, 5.82, 2.6);
text(s, "Paraphrased questions (everyday language)", X0 + 6.31, 1.6, 5.3, 0.4, { fontSize: 15, bold: true, color: C.text1 });
text(s, [{ text: pct(pf.vector["hit@5"]), options: { color: HEX.blue } }, { text: "  vs  ", options: { color: HEX.gray, fontSize: 24 } }, { text: pct(pf.keyword["hit@5"]), options: { color: HEX.red } }],
  X0 + 6.31, 2.05, 5.2, 1.0, { fontSize: 54, bold: true });
text(s, "“What if I'm caught cheating in the entrance selection?” → keyword fails, vector ranks Article 46 first", X0 + 6.31, 3.1, 5.3, 0.8, { fontSize: 12 });
const t3 = (x) => x.toFixed(3);
const retrRows = [
  ["Method", "Hit@1", "Hit@5", "Hit@10", "MRR", "Note"],
  ["Keyword (BM25)", pct(o.keyword["hit@1"]), pct(o.keyword["hit@5"]), pct(o.keyword["hit@10"]), t3(o.keyword.rr), "baseline, no semantics"],
  ["Vector (e5-small)", pct(o.vector["hit@1"]), pct(o.vector["hit@5"]), pct(o.vector["hit@10"]), t3(o.vector.rr), "keeps rising at larger k"],
  ["Hybrid (+ references)", "–", pct(o.hybrid["hit@set"]), "–", t3(o.hybrid.rr), `avg ${o.hybrid.jumlah_pasal.toFixed(1)} articles; equals vector`],
];
s.addTable(retrRows.map((r, i) => r.map((c, j) => ({ text: c, options: i === 0 ? TABLE_HEAD : { color: HEX.ink, bold: j === 0, fill: { color: "FFFFFF" } } }))),
  { x: X0, y: 4.3, w: CW, colW: [2.6, 1.35, 1.35, 1.35, 1.35, 3.83], ...TABLE_OPTS });

const hy = inScope(answers.hybrid);
const cited = hy.filter((a) => a.grounded !== null && a.grounded !== undefined);
const oos = graded(answers.hybrid).filter((a) => a.kategori === "luar-cakupan");
const cyOk = answers.cypher.filter((a) => Number(a.nilai) === 1).length;
const cyOld = answers.groqCypherV1.filter((a) => Number(a.nilai) === 1).length;
s = content("Evaluation", "Evaluation · answers, graded by hand", `Answers are ${pct(hybridScore)} correct with either LLM`,
  `Every answer was graded by hand against the key (0, 0.5, or 1). Same retrieval, two LLMs: Groq gpt-oss-120b scores ${pct(groqScore)} and Claude Haiku 5.5 scores ${pct(hybridScore)} in hybrid mode, with the same failed questions. The remaining errors come from retrieval: "DO" and "PSMM" do not appear in the regulation text, and Article 76 is too long for one embedding. Cypher first scored 3/6 although its queries were right, because the answering LLM only received the numbers; after the query was added to the context, 6/6. Hybrid beats vector on one question (s003): Article 72 is not in the vector top 5 but is reached through MERUJUK_KE from Article 73.`);
box(s, X0, 1.45, 5.82, 2.7);
text(s, "Correct answers, hybrid mode", X0 + 0.3, 1.6, 5.2, 0.4, { fontSize: 15, bold: true, color: C.text1 });
text(s, pct(hybridScore), X0 + 0.3, 2.05, 2.8, 1.0, { fontSize: 54, bold: true, color: C.accent1 });
text(s, `${hy.length} in-scope questions, Groq and Claude Haiku alike`, X0 + 0.3, 3.15, 2.2, 0.8, { fontSize: 12 });
statPill(s, `${cited.filter((a) => a.grounded).length}/${cited.length}`, "citations grounded", X0 + 2.6, 2.0, 3.0, 0.6, 1.0);
statPill(s, `${oos.filter((a) => a.refused).length}/${oos.length}`, "out-of-scope refused", X0 + 2.6, 2.75, 3.0, 0.6, 1.0);
statPill(s, `${cyOld}→${cyOk}/${answers.cypher.length}`, "cypher, structural", X0 + 2.6, 3.5, 3.0, 0.6, 1.0);
box(s, X0 + 6.01, 1.45, 5.82, 2.7);
text(s, "What it means", X0 + 6.31, 1.6, 5.2, 0.4, { fontSize: 15, bold: true, color: C.text1 });
text(s, bulletList([
  "Two different LLMs, same score, same failures: quality comes from the graph, not the LLM",
  "No invented article numbers; when the article is missing, the LLM refuses instead of guessing",
  "Hybrid beats vector once (s003), via a MERUJUK_KE reference",
]), X0 + 6.31, 2.1, 5.25, 1.95, { fontSize: 13, paraSpaceAfter: 6 });
const cats = [["faktual", "factual"], ["aturan", "rule"], ["parafrase", "paraphrase"], ["multi-pasal", "multi-article"], ["struktural", "structural"]];
const catRow = (rows) => cats.map(([c]) => { const v = mean(inScope(rows).filter((a) => a.kategori === c), (a) => a.nilai); return v === null ? "–" : pct(v); });
const ansRows = [
  ["Mode · LLM", ...cats.map(([, e]) => e), "Total"],
  ["Hybrid · Groq gpt-oss-120b", ...catRow(answers.groqHybrid), pct(groqScore)],
  ["Hybrid · Claude Haiku 5.5", ...catRow(answers.hybrid), pct(hybridScore)],
  ["Vector · Claude Haiku 5.5", ...catRow(answers.vector), pct(score(answers.vector))],
  ["Cypher · Claude Haiku 5.5", "–", "–", "–", "–", pct(mean(answers.cypher, (a) => a.nilai)), `${cyOk}/${answers.cypher.length}`],
];
s.addTable(ansRows.map((r, i) => r.map((c, j) => ({ text: c, options: i === 0 ? { ...TABLE_HEAD, align: j ? "center" : "left" } : { color: HEX.ink, bold: j === 0 || j === 6, fill: { color: i === 2 ? "EEF3FC" : "FFFFFF" }, align: j ? "center" : "left" } }))),
  { x: X0, y: 4.35, w: CW, colW: [3.13, 1.45, 1.45, 1.45, 1.45, 1.45, 1.45], ...TABLE_OPTS, rowH: 0.38 });

// ================================================================ 16-18. Application
s = content("Application", "Web application", "Application architecture",
  "The Next.js frontend calls FastAPI. Every endpoint goes through the same answer() in kg/retrieve.py that the evaluation used, so what was evaluated is what runs on the web. One Vercel project: frontend at /, API at /api, so no CORS is needed.");
const col = (x, w, head, sub, items) => {
  box(s, x, 1.5, w, 3.55);
  text(s, head, x + 0.3, 1.7, w - 0.6, 0.45, { fontSize: 18, bold: true, color: C.accent1 });
  text(s, sub, x + 0.3, 2.15, w - 0.6, 0.35, { fontSize: 12, color: C.accent3 });
  items.forEach((t, i) => pill(s, t, x + 0.25, 2.65 + i * 0.58, w - 0.5, 0.46, { size: 12, bold: false, color: C.text1, font: /^(POST|GET) /.test(t) ? "Courier New" : undefined }));
};
col(X0, 3.45, "Frontend", "Next.js 16 · React 19", ["Chat + mode picker", "Markdown answers", "Article panel", "Force-graph subgraph"]);
text(s, "→", X0 + 3.45, 2.9, 0.55, 0.6, { fontSize: 28, bold: true, color: C.accent1, align: "center" });
col(X0 + 4.0, 3.8, "Backend", "FastAPI (Python)", ["POST /ask", "GET /pasal/{nomor}", "GET /graph", "POST /rules/sks"]);
text(s, "→", X0 + 7.8, 2.9, 0.55, 0.6, { fontSize: 28, bold: true, color: C.accent1, align: "center" });
col(X0 + 8.35, 3.48, "Knowledge", "source of truth + language", ["Neo4j AuraDB", "Z3 rule engine", "e5-small (ONNX)", "LLM: Claude Haiku 5.5"]);
statPill(s, "Vercel", "one project: frontend at /, API at /api · Neo4j AuraDB Free database", X0, 5.3, CW, 0.7, 1.45);
caption(s, "Secrets (Neo4j password, LLM API key) live only in Vercel environment variables, never in the repo", X0, 6.1, CW);

s = content("Application", "Web app · its-academic-graphrag.vercel.app", "Chat features",
  "Left: the start screen with suggested questions. Right: a question that mentions IPS and credits is also sent to /rules/sks. The Z3 result appears in its own box marked Pasti (certain), then the LLM explains the other rules from the retrieved articles. The interface is in Indonesian for ITS students.");
framed(s, FIG("13_app_beranda.png"), X0, 1.45, 6.85, 3.6, "App start screen");
[["Mode picker", "hybrid / vector / cypher"], ["Rule engine", "Z3 result marked “Pasti”"], ["Citations", "in every answer"], ["Reasoning path", "from the graph"]].forEach(([t, d], i) => {
  const x = X0 + (i % 2) * 3.5, y = 5.25 + Math.floor(i / 2) * 0.62;
  pill(s, "", x, y, 3.35, 0.52, { fill: C.background2 });
  text(s, [{ text: t, options: { bold: true, color: HEX.blue } }, { text: `  ${d}`, options: { color: HEX.body } }], x + 0.25, y, 3.0, 0.52, { fontSize: 12, valign: "middle" });
});
framed(s, FIG("14_app_jawaban_sks.png"), 7.8, 1.45, 4.78, 4.95, "Credit-limit answer with the rule engine");

s = content("Application", "Web app · explanation", "Every answer shows its source",
  "Example question: what are the requirements for academic leave. Article 69 is a real example of hybrid graph expansion: it does not resemble the question, but it is referenced by Article 75, which was retrieved. After this slide, switch to the live demo.");
[["15_app_jawaban_cuti.png", "Academic-leave answer with article citations", "Academic leave answer"],
 ["16_app_pasal_diambil.png", "Retrieved articles; Article 69 added via a reference", "Other retrieved articles"],
 ["17_app_subgraf.png", "Subgraph: source articles, chapter, refs 75 → 58, 69", "Answer subgraph"]].forEach(([f, cap, name], i) => {
  const x = X0 + i * 4.01;
  framed(s, FIG(f), x, 1.45, 3.81, 4.0, name);
  caption(s, cap, x + 0.1, 5.55, 3.7);
});
pill(s, "Live demo  ›", 10.28, 5.98, 2.3, 0.5, { fill: C.accent1, color: C.background1, size: 14 });

// ================================================================ 19. Conclusion
s = content("Conclusion", "Conclusion", "What is proven and what comes next", null);
const listCard = (x, head, color, check, items) => {
  box(s, x, 1.45, 5.82, 4.95);
  text(s, head, x + 0.35, 1.65, 5.1, 0.45, { fontSize: 18, bold: true, color });
  items.forEach((t, i) => {
    const y = 2.3 + i * 0.8;
    badge(s, check ? "✓" : String(i + 1), x + 0.35, y + 0.08, 0.38, color, 12);
    text(s, t, x + 0.95, y, 4.6, 0.6, { fontSize: 13, valign: "middle", color: C.text1 });
  });
};
listCard(X0, "What is proven", C.accent1, true, [
  `Acquisition is valid: ${parseOk}/${parseAll} structure checks, 28/28 references correct`,
  `The graph is identical to its source: ${kgOk}/${kgAll} checks pass`,
  `Vector retrieval hit@5 ${pct(o.vector["hit@5"])}, strongest on everyday language`,
  "Numeric rules are answered by Z3 without an LLM",
  `Answers ${pct(hybridScore)} correct with two different LLMs, no invented citations`,
]);
listCard(X0 + 6.01, "Next steps", C.accent3, false, [
  "Concepts + synonyms (DO ↔ putus studi) via MENGATUR",
  "Clause-level embeddings for long articles",
  "Ontology in Protégé + a reasoner",
  "Derived regulations: 28 articles delegate details",
  "Test with real student questions",
]);

// ================================================================ 20. Closing
s = cover("Thank you. Open the Q&A; keep the app and Neo4j Browser ready to show if asked.");
text(s, "Thank\nYou", 3.67, 2.0, 6, 2.6, { fontSize: 72, bold: true, color: C.accent1, align: "center", valign: "middle", lineSpacingMultiple: 0.9 });
text(s, "GraphRAG for ITS Academic Regulations · Neo4j knowledge graph + Z3 rule engine", 2.92, 4.75, 7.5, 0.6, { fontSize: 13, color: C.text2, align: "center" });
text(s, "Questions & answers", 3.67, 5.45, 6, 0.45, { fontSize: 16, bold: true, color: C.accent1, align: "center" });

(async () => {
  await pres.writeFile({ fileName: OUT });
  const { applyTheme } = require("./apply_theme.js");
  await applyTheme(OUT, THEME);
  console.log("->", OUT, `(${slideNo} slides)`);
})();
