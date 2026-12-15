"""Validate the JSON -> Neo4j step (knowledge representation) and the read-only query guard.

Every number the graph returns is compared with an independent computation over
data/processed/<doc>.json, so a wrong loader or a wrong Cypher query shows up as a mismatch.

Usage (Neo4j must be running):
    python -m report.scripts.validate_kg [--idempotency]
Output: report/results/kg_validation.json
"""
import argparse
import json
import math
from collections import Counter

from kg.config import DATA_PROCESSED, ROOT, VECTOR_INDEX, get_driver
from kg.retrieve import _run_read

DOC = "PR33-2025"
OUT = ROOT / "report" / "results"

Q_COUNTS = """
RETURN COUNT { (:Dokumen) } AS dokumen,
       COUNT { (:Bab) } AS bab,
       COUNT { (:Pasal) } AS pasal,
       COUNT { (:Ayat) } AS ayat,
       COUNT { (:Pasal)-[:MERUJUK_KE]->(:Pasal) } AS merujuk_ke,
       COUNT { (:Bab)-[:BAGIAN_DARI]->(:Dokumen) } AS bab_ke_dokumen,
       COUNT { (:Pasal)-[:BAGIAN_DARI]->(:Bab) } AS pasal_ke_bab,
       COUNT { (:Ayat)-[:BAGIAN_DARI]->(:Pasal) } AS ayat_ke_pasal
"""

QUERIES = {
    "pasal_bukan_tepat_1_bab": "MATCH (p:Pasal) WHERE COUNT { (p)-[:BAGIAN_DARI]->(:Bab) } <> 1 RETURN p.nomor AS x",
    "ayat_bukan_tepat_1_pasal": "MATCH (a:Ayat) WHERE COUNT { (a)-[:BAGIAN_DARI]->(:Pasal) } <> 1 RETURN a.id AS x",
    "bab_tanpa_dokumen": "MATCH (b:Bab) WHERE NOT (b)-[:BAGIAN_DARI]->(:Dokumen) RETURN b.id AS x",
    "pasal_bab_tidak_konsisten": "MATCH (p:Pasal)-[:BAGIAN_DARI]->(b:Bab) WHERE p.bab <> b.nomor RETURN p.nomor AS x",
    "node_yatim": "MATCH (n) WHERE NOT n:Dokumen AND NOT (n)--() RETURN labels(n)[0] + ':' + coalesce(n.id, n.nama) AS x",
}


def check(name: str, ok: bool, detail: str = "") -> dict:
    print(f"[{'OK' if ok else 'GAGAL'}] {name}{': ' + detail if detail else ''}")
    return {"cek": name, "lulus": ok, "detail": detail}


def read(s, query: str, **params) -> list[dict]:
    return s.execute_read(lambda tx: tx.run(query, **params).data())


def expected_counts(pasal: list[dict]) -> dict:
    n_ayat = sum(len(p["ayat"]) for p in pasal)
    n_bab = len({p["bab"] for p in pasal})
    return {
        "dokumen": 1, "bab": n_bab, "pasal": len(pasal), "ayat": n_ayat,
        "merujuk_ke": sum(len(p["rujukan"]) for p in pasal),
        "bab_ke_dokumen": n_bab, "pasal_ke_bab": len(pasal), "ayat_ke_pasal": n_ayat,
    }


def count_checks(s, pasal: list[dict]) -> tuple[list[dict], dict]:
    got = read(s, Q_COUNTS)[0]
    exp = expected_counts(pasal)
    rows = [check(f"Jumlah {k} di graph == JSON", got[k] == v, f"graph {got[k]}, JSON {v}") for k, v in exp.items()]
    return rows, {"graph": got, "json": exp}


def integrity_checks(s) -> list[dict]:
    out = []
    for name, q in QUERIES.items():
        bad = [r["x"] for r in read(s, q)]
        out.append(check(f"Integritas: {name.replace('_', ' ')}", not bad, str(bad[:10]) if bad else "0 pelanggaran"))
    return out


def content_checks(s, pasal: list[dict]) -> list[dict]:
    g_pasal = {r["nomor"]: r["isi"] for r in read(s, "MATCH (p:Pasal {dokumen: $d}) RETURN p.nomor AS nomor, p.isi AS isi", d=DOC)}
    g_ayat = {r["id"]: r["isi"] for r in read(s, "MATCH (a:Ayat) RETURN a.id AS id, a.isi AS isi")}
    g_ref = {(r["a"], r["b"]) for r in read(s, "MATCH (a:Pasal)-[:MERUJUK_KE]->(b:Pasal) RETURN a.nomor AS a, b.nomor AS b")}
    j_ayat = {a["id"]: a["isi"] for p in pasal for a in p["ayat"]}
    j_ref = {(p["nomor"], r) for p in pasal for r in p["rujukan"]}
    diff_pasal = [p["nomor"] for p in pasal if g_pasal.get(p["nomor"]) != p["isi"]]
    diff_ayat = [k for k, v in j_ayat.items() if g_ayat.get(k) != v]
    return [
        check("Teks setiap pasal di graph identik dengan JSON", not diff_pasal, f"beda: {diff_pasal}" if diff_pasal else f"{len(g_pasal)} pasal"),
        check("Teks setiap ayat di graph identik dengan JSON", not diff_ayat, f"beda: {diff_ayat[:5]}" if diff_ayat else f"{len(g_ayat)} ayat"),
        check("Himpunan relasi MERUJUK_KE identik dengan JSON", g_ref == j_ref,
              f"hanya di graph {sorted(g_ref - j_ref)}, hanya di JSON {sorted(j_ref - g_ref)}" if g_ref != j_ref else f"{len(g_ref)} relasi"),
    ]


def embedding_checks(s) -> list[dict]:
    rows = read(s, "MATCH (p:Pasal) RETURN p.nomor AS n, p.embedding AS e")
    missing = [r["n"] for r in rows if not r["e"]]
    dims = Counter(len(r["e"]) for r in rows if r["e"])
    norms = [math.sqrt(sum(x * x for x in r["e"])) for r in rows if r["e"]]
    idx = read(s, "SHOW VECTOR INDEXES YIELD name, state WHERE name = $n RETURN state", n=VECTOR_INDEX)
    return [
        check("Semua pasal punya embedding", not missing, f"tanpa embedding: {missing}" if missing else f"{len(rows)} pasal"),
        check("Dimensi embedding seragam (384)", set(dims) == {384}, str(dict(dims))),
        check("Embedding ternormalisasi (panjang vektor = 1)", all(abs(n - 1) < 1e-3 for n in norms),
              f"min {min(norms):.4f}, maks {max(norms):.4f}"),
        check(f"Vector index '{VECTOR_INDEX}' ONLINE", bool(idx) and idx[0]["state"] == "ONLINE", idx[0]["state"] if idx else "tidak ada"),
    ]


def competency_checks(s, pasal: list[dict]) -> list[dict]:
    """Structural questions answered by Cypher vs. by plain Python over the JSON."""
    out = []
    g = {r["bab"]: r["n"] for r in read(s, "MATCH (p:Pasal)-[:BAGIAN_DARI]->(b:Bab) RETURN b.nomor AS bab, count(p) AS n")}
    j = Counter(p["bab"] for p in pasal)
    out.append(check("Jumlah pasal per BAB (Cypher vs JSON)", g == dict(j), f"{len(j)} bab dibandingkan"))
    g = {r["p"]: r["n"] for r in read(s, "MATCH (a:Ayat)-[:BAGIAN_DARI]->(p:Pasal) RETURN p.nomor AS p, count(a) AS n")}
    j = {p["nomor"]: len(p["ayat"]) for p in pasal if p["ayat"]}
    out.append(check("Jumlah ayat per pasal (Cypher vs JSON)", g == j, f"{len(j)} pasal dibandingkan"))
    g = {r["p"]: sorted(r["src"]) for r in read(s, "MATCH (a:Pasal)-[:MERUJUK_KE]->(p:Pasal) RETURN p.nomor AS p, collect(a.nomor) AS src")}
    j: dict[str, list] = {}
    for p in pasal:
        for r in p["rujukan"]:
            j.setdefault(r, []).append(p["nomor"])
    out.append(check("Pasal yang merujuk ke tiap pasal (Cypher vs JSON)", g == {k: sorted(v) for k, v in j.items()},
                     f"{len(j)} pasal tujuan dibandingkan"))
    return out


def guard_checks(s) -> list[dict]:
    """Two layers: regex guard in kg.retrieve, and Neo4j's own read transaction."""
    out = []
    for q in ["CREATE (x:Uji) RETURN x", "MATCH (p:Pasal) SET p.isi = 'x' RETURN p", "MATCH (n) DETACH DELETE n"]:
        try:
            _run_read(q)
            out.append(check(f"Guard menolak: {q}", False, "query lolos!"))
        except PermissionError:
            out.append(check(f"Guard menolak: {q}", True, "ditolak WRITE_PATTERN"))
    try:
        s.execute_read(lambda tx: tx.run("CREATE (x:Uji) RETURN x").consume())
        out.append(check("Transaksi read Neo4j menolak query tulis", False, "query lolos!"))
    except Exception as e:  # noqa: BLE001 - any server refusal is the expected outcome
        out.append(check("Transaksi read Neo4j menolak query tulis", True, type(e).__name__))
    left = read(s, "MATCH (x:Uji) RETURN count(x) AS n")[0]["n"]
    out.append(check("Tidak ada node uji yang tertulis", left == 0))
    return out


def idempotency_check(s, before: dict) -> dict:
    from kg.load_graph import load

    load(DATA_PROCESSED / f"{DOC}.json", None, None)
    after = read(s, Q_COUNTS)[0]
    return check("Load ulang tidak menambah node/relasi (MERGE idempoten)", after == before, f"sebelum {before}, sesudah {after}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--idempotency", action="store_true", help="re-run the loader once and compare counts")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    pasal = json.loads((DATA_PROCESSED / f"{DOC}.json").read_text(encoding="utf-8"))["pasal"]

    with get_driver() as driver, driver.session() as s:
        counts, numbers = count_checks(s, pasal)
        checks = counts + integrity_checks(s) + content_checks(s, pasal) + embedding_checks(s)
        checks += competency_checks(s, pasal) + guard_checks(s)
        if args.idempotency:
            checks.append(idempotency_check(s, numbers["graph"]))

    passed = sum(c["lulus"] for c in checks)
    print(f"\n{passed}/{len(checks)} cek lulus")
    (OUT / "kg_validation.json").write_text(
        json.dumps({"jumlah": numbers, "cek": checks}, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
