// Response shapes from docs/api.md. Change both together.

export type Mode = "hybrid" | "vector" | "cypher";

export interface Health {
  status: "ok" | "degraded";
  neo4j: boolean;
  llm_configured: boolean;
  dokumen: string[];
  jumlah_pasal: number;
}

export interface Source {
  id: string;
  nomor: string;
  dokumen: string;
  isi: string;
  score: number | null;
  sumber: "vector" | "rujukan" | "konsep";
  dari: string | null;
  dikutip: boolean;
}

export interface AskRequest {
  question: string;
  mode: Mode;
  k?: number;
  doc?: string | null;
  include_context?: boolean;
}

export interface AskResponse {
  question: string;
  mode: Mode;
  answer: string;
  sources: Source[];
  cypher: string | null;
  error: string | null;
  context: string | null;
  elapsed_ms: number;
}

export interface Ayat {
  id: string;
  nomor: string;
  isi: string;
}

export interface PasalDetail {
  id: string;
  nomor: string;
  dokumen: string;
  bab: { nomor: string; judul: string };
  bagian_judul: string | null;
  isi: string;
  ayat: Ayat[];
  merujuk_ke: string[];
  dirujuk_oleh: string[];
  konsep: string[];
}

export type NodeType = "Pasal" | "Bab" | "Konsep";

export interface GraphNode {
  id: string;
  label: string;
  type: NodeType;
  nomor?: string;
  judul?: string;
  requested?: boolean;
}

export interface GraphLink {
  source: string;
  target: string;
  type: "MERUJUK_KE" | "BAGIAN_DARI" | "MENGATUR";
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export interface SksResult {
  ips: number;
  max_sks: number;
  sumber: string;
  catatan: string;
}
