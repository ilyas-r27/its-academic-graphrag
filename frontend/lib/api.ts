import type {
  AskRequest,
  AskResponse,
  GraphData,
  Health,
  PasalDetail,
  SksResult,
} from "./types";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ?? "";

/** Without NEXT_PUBLIC_API_URL the app runs on the sample data in `mocks/`. */
export const isDemo = BASE_URL === "";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const loadMock = () => import("@/mocks");

function detailMessage(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (status === 422) return "Permintaan tidak valid. Pertanyaan harus 3 sampai 500 karakter.";
  if (status === 404) return "Data tidak ditemukan.";
  return `Backend mengembalikan status ${status}.`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(
      `Backend tidak bisa dihubungi di ${BASE_URL}. Jalankan "uvicorn api.main:app --port 8000" lalu coba lagi.`,
      0,
    );
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(detailMessage(res.status, body), res.status);
  }
  return res.json() as Promise<T>;
}

export async function getHealth(): Promise<Health> {
  if (isDemo) return (await loadMock()).health();
  return request("/health");
}

export async function ask(body: AskRequest, signal?: AbortSignal): Promise<AskResponse> {
  if (isDemo) return (await loadMock()).ask(body, signal);
  return request("/ask", { method: "POST", body: JSON.stringify(body), signal });
}

export async function getPasal(nomor: string, doc = "PR33-2025"): Promise<PasalDetail> {
  if (isDemo) return (await loadMock()).pasal(nomor);
  const query = new URLSearchParams({ doc });
  return request(`/pasal/${encodeURIComponent(nomor)}?${query}`);
}

/** The API accepts at most 20 ids. */
export async function getGraph(ids: string[]): Promise<GraphData> {
  const capped = ids.slice(0, 20);
  if (isDemo) return (await loadMock()).graph(capped);
  return request(`/graph?${new URLSearchParams({ ids: capped.join(",") })}`);
}

export async function getMaxSks(ips: number, signal?: AbortSignal): Promise<SksResult> {
  if (isDemo) return (await loadMock()).maxSks(ips);
  return request("/rules/sks", { method: "POST", body: JSON.stringify({ ips }), signal });
}
