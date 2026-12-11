// Sample backend used when NEXT_PUBLIC_API_URL is not set (see lib/api.ts).
// It is NOT the real retrieval: /ask ranks pasal by keyword overlap and never calls an LLM.
// Pasal text comes from data/processed/PR33-2025.json (mocks/pasal.json is generated from it).

import { ApiError } from "@/lib/api";
import { citedNumbers } from "@/lib/citations";
import type {
  AskRequest,
  AskResponse,
  GraphData,
  GraphLink,
  GraphNode,
  Health,
  PasalDetail,
  SksResult,
  Source,
} from "@/lib/types";
import pasalData from "./pasal.json";

const PASAL = pasalData as PasalDetail[];
const BY_NOMOR = new Map(PASAL.map((p) => [p.nomor, p]));
const BY_ID = new Map(PASAL.map((p) => [p.id, p]));
const DOC = "PR33-2025";

// Copied from rules/sks_rules.py (Pasal 51 ayat (2)) so the demo shows the same result as Z3.
const SKS_RULES: [number, number, number][] = [
  [0.0, 2.5, 18],
  [2.5, 3.0, 20],
  [3.0, 3.5, 22],
  [3.5, 4.01, 24],
];

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4);
}

function rank(question: string, k: number): { pasal: PasalDetail; score: number }[] {
  const words = new Set(tokens(question));
  const scored = PASAL.map((pasal) => {
    const hits = tokens(pasal.isi).filter((t) => words.has(t)).length;
    return { pasal, hits };
  })
    .filter((s) => s.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, k);
  const top = scored[0]?.hits ?? 1;
  return scored.map((s) => ({ pasal: s.pasal, score: Number((0.6 + (0.35 * s.hits) / top).toFixed(4)) }));
}

function toSource(pasal: PasalDetail, extra: Pick<Source, "score" | "sumber" | "dari">): Source {
  return { id: pasal.id, nomor: pasal.nomor, dokumen: pasal.dokumen, isi: pasal.isi, dikutip: false, ...extra };
}

export async function health(): Promise<Health> {
  return { status: "ok", neo4j: true, llm_configured: true, dokumen: [DOC], jumlah_pasal: PASAL.length };
}

export async function ask(body: AskRequest, signal?: AbortSignal): Promise<AskResponse> {
  const started = performance.now();
  await delay(1100, signal);

  if (body.mode === "cypher") {
    return {
      question: body.question,
      mode: "cypher",
      answer:
        "**Mode demo.** Backend belum terhubung, jadi Text2Cypher tidak dijalankan. Di backend asli, LLM menulis query read-only di bawah ini lalu menjawab dari hasilnya.",
      sources: [],
      cypher: "MATCH (p:Pasal)-[:BAGIAN_DARI]->(b:Bab)\nWHERE toLower(p.isi) CONTAINS 'cuti'\nRETURN p.nomor, b.judul, p.isi\nLIMIT 5",
      error: null,
      context: null,
      elapsed_ms: Math.round(performance.now() - started),
    };
  }

  const ranked = rank(body.question, Math.min(body.k ?? 5, 3));
  const sources: Source[] = ranked.map(({ pasal, score }) => toSource(pasal, { score, sumber: "vector", dari: null }));
  const first = ranked[0]?.pasal;
  for (const nomor of first?.merujuk_ke ?? []) {
    const target = BY_NOMOR.get(nomor);
    if (target && !sources.some((s) => s.id === target.id)) {
      sources.push(toSource(target, { score: null, sumber: "rujukan", dari: first!.id }));
    }
  }

  const named = ranked.slice(0, 2).map(({ pasal }) => `Pasal ${pasal.nomor}`);
  const answer = named.length
    ? `**Mode demo.** Backend belum terhubung, jadi ini bukan jawaban LLM. Pasal yang paling cocok dengan kata kunci pertanyaanmu adalah ${named.join(" dan ")}. Buka pasalnya di bawah untuk membaca isi lengkapnya.`
    : "Informasi tidak ditemukan di knowledge graph.";
  const cited = citedNumbers(answer);

  return {
    question: body.question,
    mode: body.mode,
    answer,
    sources: sources.map((s) => ({ ...s, dikutip: cited.has(s.nomor) })),
    cypher: null,
    error: null,
    context: null,
    elapsed_ms: Math.round(performance.now() - started),
  };
}

export async function pasal(nomor: string): Promise<PasalDetail> {
  await delay(250);
  const found = BY_NOMOR.get(nomor);
  if (!found) throw new ApiError(`Pasal ${nomor} tidak ditemukan.`, 404);
  return found;
}

export async function graph(ids: string[]): Promise<GraphData> {
  await delay(300);
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];
  const addPasal = (p: PasalDetail, requested: boolean) => {
    if (!nodes.has(p.id) || requested) {
      nodes.set(p.id, { id: p.id, label: `Pasal ${p.nomor}`, type: "Pasal", nomor: p.nomor, requested });
    }
  };

  for (const id of ids) {
    const p = BY_ID.get(id);
    if (!p) continue;
    addPasal(p, true);
    const babId = `${DOC}:BAB-${p.bab.nomor}`;
    nodes.set(babId, { id: babId, label: `BAB ${p.bab.nomor}`, type: "Bab", judul: p.bab.judul });
    links.push({ source: p.id, target: babId, type: "BAGIAN_DARI" });
    for (const nomor of p.merujuk_ke) {
      const target = BY_NOMOR.get(nomor);
      if (!target) continue;
      addPasal(target, ids.includes(target.id));
      links.push({ source: p.id, target: target.id, type: "MERUJUK_KE" });
    }
  }
  return { nodes: [...nodes.values()], links };
}

export async function maxSks(ips: number): Promise<SksResult> {
  await delay(200);
  if (!(ips >= 0 && ips <= 4)) throw new ApiError("IPS harus di antara 0 dan 4.", 422);
  const rule = SKS_RULES.find(([lo, hi]) => ips >= lo && ips < hi)!;
  return {
    ips,
    max_sks: rule[2],
    sumber: "Pasal 51 ayat (2) Peraturan Rektor ITS No. 33 Tahun 2025",
    catatan:
      "Berlaku untuk Program Sarjana dan Sarjana Terapan semester III dan seterusnya. Semester I dan II paling banyak 20 sks (Pasal 51 ayat (1)).",
  };
}
