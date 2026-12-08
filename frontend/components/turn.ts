import type { AskResponse, Mode, SksResult } from "@/lib/types";

/** One question and its answer. Lives only in memory: refreshing the page clears it. */
export interface Turn {
  id: string;
  question: string;
  mode: Mode;
  status: "loading" | "done" | "error";
  result?: AskResponse;
  /** Z3 result when the question asks for the SKS limit at a given IPS. */
  rule?: SksResult | null;
  ips?: number | null;
  error?: string;
}
