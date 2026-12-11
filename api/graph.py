"""Read-only Neo4j queries used by the API (everything except retrieval, which lives in kg.retrieve)."""
import re

Q_DOKUMEN = """
MATCH (d:Dokumen)
OPTIONAL MATCH (p:Pasal {dokumen: d.id})
RETURN d.id AS id, count(p) AS jumlah_pasal
ORDER BY id
"""

Q_PASAL = """
MATCH (p:Pasal {dokumen: $doc, nomor: $nomor})
OPTIONAL MATCH (p)-[:BAGIAN_DARI]->(b:Bab)
OPTIONAL MATCH (a:Ayat)-[:BAGIAN_DARI]->(p)
WITH p, b, collect(a {.id, .nomor, .isi}) AS ayat
OPTIONAL MATCH (p)-[:MERUJUK_KE]->(r:Pasal)
WITH p, b, ayat, collect(DISTINCT r.nomor) AS merujuk_ke
OPTIONAL MATCH (s:Pasal)-[:MERUJUK_KE]->(p)
WITH p, b, ayat, merujuk_ke, collect(DISTINCT s.nomor) AS dirujuk_oleh
OPTIONAL MATCH (p)-[:MENGATUR]->(k:Konsep)
RETURN p {.id, .nomor, .dokumen, .isi, .bagian_judul} AS pasal,
       CASE WHEN b IS NULL THEN null ELSE b {.nomor, .judul} END AS bab,
       ayat, merujuk_ke, dirujuk_oleh, collect(DISTINCT k.nama) AS konsep
"""

Q_SUBGRAPH = """
UNWIND $ids AS pid
MATCH (p:Pasal {id: pid})
OPTIONAL MATCH (p)-[:BAGIAN_DARI]->(b:Bab)
OPTIONAL MATCH (p)-[:MERUJUK_KE]->(r:Pasal)
WITH p, b, collect(DISTINCT r {.id, .nomor}) AS rujukan
OPTIONAL MATCH (p)-[:MENGATUR]->(k:Konsep)
RETURN p {.id, .nomor} AS pasal,
       CASE WHEN b IS NULL THEN null ELSE b {.id, .nomor, .judul} END AS bab,
       rujukan, collect(DISTINCT k.nama) AS konsep
"""


def nomor_key(nomor: str) -> tuple[int, str]:
    """Numeric order for "2", "10", "12A" (plain string order would put "10" before "2")."""
    m = re.match(r"(\d+)(.*)", nomor)
    return (int(m.group(1)), m.group(2)) if m else (10**9, nomor)


def _read(driver, query: str, **params) -> list[dict]:
    with driver.session() as s:
        return s.execute_read(lambda tx: tx.run(query, **params).data())


def documents(driver) -> list[dict]:
    return _read(driver, Q_DOKUMEN)


def pasal_detail(driver, doc: str, nomor: str) -> dict | None:
    rows = _read(driver, Q_PASAL, doc=doc, nomor=nomor)
    if not rows:
        return None
    row = rows[0]
    return {
        **row["pasal"],
        "bab": row["bab"],
        "ayat": sorted(row["ayat"], key=lambda a: nomor_key(a["nomor"])),
        "merujuk_ke": sorted(row["merujuk_ke"], key=nomor_key),
        "dirujuk_oleh": sorted(row["dirujuk_oleh"], key=nomor_key),
        "konsep": sorted(row["konsep"]),
    }


def _pasal_node(p: dict, requested: bool) -> dict:
    return {"id": p["id"], "label": f"Pasal {p['nomor']}", "type": "Pasal", "nomor": p["nomor"], "requested": requested}


def subgraph(driver, ids: list[str]) -> dict:
    """Requested pasal + parent Bab + one MERUJUK_KE hop + Konsep via MENGATUR."""
    requested = set(ids)
    nodes: dict[str, dict] = {}
    links: list[dict] = []

    for row in _read(driver, Q_SUBGRAPH, ids=ids):
        p = row["pasal"]
        nodes[p["id"]] = _pasal_node(p, True)
        if row["bab"]:
            b = row["bab"]
            nodes.setdefault(b["id"], {"id": b["id"], "label": f"BAB {b['nomor']}", "type": "Bab", "judul": b["judul"]})
            links.append({"source": p["id"], "target": b["id"], "type": "BAGIAN_DARI"})
        for r in row["rujukan"]:
            nodes.setdefault(r["id"], _pasal_node(r, r["id"] in requested))
            links.append({"source": p["id"], "target": r["id"], "type": "MERUJUK_KE"})
        for nama in row["konsep"]:
            kid = f"konsep:{nama}"
            nodes.setdefault(kid, {"id": kid, "label": nama, "type": "Konsep"})
            links.append({"source": p["id"], "target": kid, "type": "MENGATUR"})

    return {"nodes": list(nodes.values()), "links": links}
