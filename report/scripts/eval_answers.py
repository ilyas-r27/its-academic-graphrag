"""Answer evaluation through kg.retrieve.answer() (uses the LLM in .env).

Automatic metrics:
    grounded      : every pasal cited in the answer was in the retrieved context (no invented citation)
    cites_acuan   : the answer cites at least one pasal_acuan
    refused       : for 'luar-cakupan' questions, the answer says the information is not found
Correctness ("nilai" 0 / 0.5 / 1) is graded by hand against jawaban_acuan.

Usage:
    python -m report.scripts.eval_answers [--modes hybrid vector cypher] [--sleep 3] [--tag haiku]
Output: report/results/answers_<mode>[_<tag>].jsonl (re-running skips questions already answered).
Use --tag when evaluating another LLM so its results never mix with the default run.
"""
import argparse
import json
import re
import time

from kg import config
from kg.config import ROOT
from kg.retrieve import answer

OUT = ROOT / "report" / "results"
QUESTIONS = ROOT / "eval" / "questions.jsonl"
CITE = re.compile(r"Pasal\s+(\d+[A-Z]?)")
REFUSAL = re.compile(r"tidak (ditemukan|terdapat|ada|disebutkan|diatur|tercantum)|tidak memuat", re.IGNORECASE)
# cypher mode is only meaningful for structural questions; the rest go through vector/hybrid
MODE_CATEGORIES = {
    "cypher": {"struktural"},
    "hybrid": {"faktual", "aturan", "parafrase", "multi-pasal", "struktural", "luar-cakupan"},
    "vector": {"faktual", "aturan", "parafrase", "multi-pasal", "struktural", "luar-cakupan"},
}


def context_pasal(res: dict) -> set[str]:
    if res["mode"] == "cypher":  # context is the raw query rows; any quoted number counts as a pasal there
        return set(re.findall(r"'(\d+[A-Z]?)'", res["context"]))
    return {i["nomor"] for i in res["items"]}


def grade(q: dict, res: dict) -> dict:
    cited = sorted(set(CITE.findall(res["answer"])), key=lambda n: int(re.match(r"\d+", n).group()))
    ctx = context_pasal(res)
    return {
        "dikutip": cited,
        "grounded": all(c in ctx for c in cited) if cited else None,
        "cites_acuan": any(c in q["pasal_acuan"] for c in cited) if q["pasal_acuan"] else None,
        "refused": bool(REFUSAL.search(res["answer"])) if q["kategori"] == "luar-cakupan" else None,
    }


def run_mode(mode: str, questions: list[dict], pause: float, tag: str = "") -> None:
    path = OUT / (f"answers_{mode}_{tag}.jsonl" if tag else f"answers_{mode}.jsonl")
    done = {json.loads(l)["id"] for l in path.read_text(encoding="utf-8").splitlines()} if path.exists() else set()
    with path.open("a", encoding="utf-8") as f:
        for q in questions:
            if q["kategori"] not in MODE_CATEGORIES[mode] or q["id"] in done:
                continue
            t0 = time.perf_counter()
            try:
                res = answer(q["pertanyaan"], mode=mode)
            except Exception as e:  # rate limit or provider error: stop, the next run resumes here
                print(f"{q['id']} {mode} GAGAL: {e}")
                return
            row = {"id": q["id"], "kategori": q["kategori"], "mode": mode, "llm": config.LLM_MODEL,
                   "pertanyaan": q["pertanyaan"],
                   "jawaban_acuan": q["jawaban_acuan"], "pasal_acuan": q["pasal_acuan"],
                   "jawaban": res["answer"], "pasal_diambil": [i["nomor"] for i in res.get("items", [])],
                   "cypher": res.get("cypher"), "error": res.get("error"),
                   "ms": round((time.perf_counter() - t0) * 1000), **grade(q, res), "nilai": None}
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
            f.flush()
            print(f"{q['id']} {mode} {row['ms']}ms dikutip={row['dikutip']} grounded={row['grounded']}")
            time.sleep(pause)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--modes", nargs="+", default=["hybrid", "vector", "cypher"])
    ap.add_argument("--sleep", type=float, default=3.0, help="pause between LLM calls (free-tier rate limits)")
    ap.add_argument("--tag", default="", help="suffix for the output files, e.g. the LLM name")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    questions = [json.loads(l) for l in QUESTIONS.read_text(encoding="utf-8").splitlines() if l.strip()]
    for mode in args.modes:
        run_mode(mode, questions, args.sleep, args.tag)


if __name__ == "__main__":
    main()
