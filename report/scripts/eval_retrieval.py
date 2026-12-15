"""Retrieval evaluation (no LLM): keyword (BM25) vs vector vs hybrid (vector + graph).

Ground truth: eval/questions.jsonl, field pasal_acuan (checked against the pasal text).
Only categories with a retrievable answer are scored (not 'struktural' or 'luar-cakupan').

Metrics per method:
    Hit@k     : at least one pasal_acuan in the first k results
    Recall@5  : share of pasal_acuan found in the first 5 (matters for multi-pasal questions)
    MRR       : 1 / rank of the first correct pasal (0 if not in the first 10)
Hybrid starts from the vector top-5 and appends graph neighbours, so it is scored on the whole
set it returns (seeds + expansion) and its average context size is reported next to it.

Usage (Neo4j must be running):
    python -m report.scripts.eval_retrieval
Output: report/results/retrieval_eval.json, report/results/retrieval_per_question.csv
"""
import csv
import json
import re
import time

from kg.config import ROOT, get_driver
from kg.retrieve import hybrid_search, vector_search

OUT = ROOT / "report" / "results"
QUESTIONS = ROOT / "eval" / "questions.jsonl"
SCORED = ["faktual", "aturan", "parafrase", "multi-pasal"]
MAX_K = 10

Q_FULLTEXT = """
CALL db.index.fulltext.queryNodes('pasal_fulltext', $q) YIELD node, score
RETURN node.nomor AS nomor, score LIMIT $k
"""
LUCENE_SPECIAL = re.compile(r'[+\-&|!(){}\[\]^"~*?:\\/]')


def load_questions() -> list[dict]:
    rows = [json.loads(l) for l in QUESTIONS.read_text(encoding="utf-8").splitlines() if l.strip()]
    return [q for q in rows if q["kategori"] in SCORED]


def keyword_search(driver, question: str, k: int) -> list[str]:
    q = LUCENE_SPECIAL.sub(" ", question)
    with driver.session() as s:
        return [r["nomor"] for r in s.execute_read(lambda tx: tx.run(Q_FULLTEXT, q=q, k=k).data())]


def scores(got: list[str], gold: list[str], k_hit: tuple[int, ...] = (1, 3, 5, 10)) -> dict:
    out = {f"hit@{k}": int(any(g in got[:k] for g in gold)) for k in k_hit}
    out["recall@5"] = sum(g in got[:5] for g in gold) / len(gold)
    rank = next((i + 1 for i, n in enumerate(got[:MAX_K]) if n in gold), None)
    out["rr"] = 1 / rank if rank else 0.0
    out["rank"] = rank
    return out


def hybrid_scores(items: list[dict], gold: list[str]) -> dict:
    got = [i["nomor"] for i in items]
    rank = next((i + 1 for i, n in enumerate(got) if n in gold), None)
    return {
        "hit@set": int(rank is not None),
        "recall@set": sum(g in got for g in gold) / len(gold),
        "rr": 1 / rank if rank else 0.0,
        "rank": rank,
        "jumlah_pasal": len(got),
        "dari_graph": [i["nomor"] for i in items if i["sumber"] != "vector" and i["nomor"] in gold],
    }


def mean(xs: list[float]) -> float:
    return round(sum(xs) / len(xs), 4) if xs else 0.0


def summarize(rows: list[dict], method: str, keys: list[str]) -> dict:
    sel = [r[method] for r in rows]
    out = {k: mean([s[k] for s in sel]) for k in keys}
    out["n"] = len(sel)
    return out


def run() -> list[dict]:
    rows = []
    with get_driver() as driver:
        for q in load_questions():
            gold = q["pasal_acuan"]
            t0 = time.perf_counter()
            vec = vector_search(q["pertanyaan"], MAX_K)
            t_vec = time.perf_counter() - t0
            t0 = time.perf_counter()
            hyb = hybrid_search(q["pertanyaan"], 5)
            t_hyb = time.perf_counter() - t0
            kw = keyword_search(driver, q["pertanyaan"], MAX_K)
            rows.append({
                "id": q["id"], "kategori": q["kategori"], "pertanyaan": q["pertanyaan"], "acuan": gold,
                "keyword": {**scores(kw, gold), "hasil": kw},
                "vector": {**scores([v["nomor"] for v in vec], gold), "hasil": [v["nomor"] for v in vec],
                           "ms": round(t_vec * 1000)},
                "hybrid": {**hybrid_scores(hyb, gold), "hasil": [h["nomor"] for h in hyb], "ms": round(t_hyb * 1000)},
            })
            print(f"{q['id']} kw={rows[-1]['keyword']['rank']} vec={rows[-1]['vector']['rank']} "
                  f"hyb={rows[-1]['hybrid']['rank']} acuan={gold}")
    return rows


def hit_curve(rows: list[dict], method: str) -> list[float]:
    return [mean([int(any(g in r[method]["hasil"][:k] for g in r["acuan"])) for r in rows]) for k in range(1, MAX_K + 1)]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rows = run()
    flat_keys = ["hit@1", "hit@3", "hit@5", "hit@10", "recall@5", "rr"]
    summary = {
        "jumlah_pertanyaan": len(rows),
        "keseluruhan": {
            "keyword": summarize(rows, "keyword", flat_keys),
            "vector": summarize(rows, "vector", flat_keys),
            "hybrid": summarize(rows, "hybrid", ["hit@set", "recall@set", "rr", "jumlah_pasal"]),
        },
        "per_kategori": {},
        "kurva_hit": {m: hit_curve(rows, m) for m in ("keyword", "vector")},
        "ditemukan_hanya_lewat_graph": [
            {"id": r["id"], "pasal": r["hybrid"]["dari_graph"]} for r in rows
            if r["hybrid"]["dari_graph"] and not any(p in r["vector"]["hasil"][:5] for p in r["hybrid"]["dari_graph"])
        ],
        "latensi_ms": {m: mean([r[m]["ms"] for r in rows]) for m in ("vector", "hybrid")},
    }
    for cat in SCORED:
        sel = [r for r in rows if r["kategori"] == cat]
        summary["per_kategori"][cat] = {
            "keyword": summarize(sel, "keyword", flat_keys),
            "vector": summarize(sel, "vector", flat_keys),
            "hybrid": summarize(sel, "hybrid", ["hit@set", "recall@set", "rr", "jumlah_pasal"]),
        }
    (OUT / "retrieval_eval.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    with (OUT / "retrieval_per_question.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["id", "kategori", "acuan", "rank_keyword", "rank_vector", "rank_hybrid",
                    "recall5_vector", "recall_hybrid", "top5_vector", "hybrid_set", "pertanyaan"])
        for r in rows:
            w.writerow([r["id"], r["kategori"], " ".join(r["acuan"]), r["keyword"]["rank"], r["vector"]["rank"],
                        r["hybrid"]["rank"], r["vector"]["recall@5"], r["hybrid"]["recall@set"],
                        " ".join(r["vector"]["hasil"][:5]), " ".join(r["hybrid"]["hasil"]), r["pertanyaan"]])
    o = summary["keseluruhan"]
    print(f"\nkeyword  hit@5={o['keyword']['hit@5']:.0%} MRR={o['keyword']['rr']:.3f}")
    print(f"vector   hit@1={o['vector']['hit@1']:.0%} hit@5={o['vector']['hit@5']:.0%} recall@5={o['vector']['recall@5']:.0%} MRR={o['vector']['rr']:.3f}")
    print(f"hybrid   hit={o['hybrid']['hit@set']:.0%} recall={o['hybrid']['recall@set']:.0%} rata-rata {o['hybrid']['jumlah_pasal']} pasal")


if __name__ == "__main__":
    main()
