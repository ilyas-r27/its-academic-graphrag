"""Figures for the report and slides -> report/figures/*.png

Usage (from repo root):
    python -m report.scripts.figures            # all figures whose inputs exist
Structural figures need only data/processed; evaluation figures need report/results/*.json.
"""
import json
import textwrap
from collections import Counter

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import networkx as nx  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch  # noqa: E402

from kg.config import DATA_PROCESSED, DATA_RAW, ROOT  # noqa: E402

DOC = "PR33-2025"
FIG = ROOT / "report" / "figures"
RES = ROOT / "report" / "results"

INK, MUTED, GRID = "#1f2933", "#6b7280", "#e5e7eb"
NODE = {"Dokumen": "#334e68", "Bab": "#d9822b", "Pasal": "#2f6fb0", "Ayat": "#8a94a6", "Konsep": "#3f9b6b"}
METHOD = {"keyword": "#9aa5b1", "vector": "#2f6fb0", "hybrid": "#d9822b"}
STAGE = {"akuisisi": "#e8f1fb", "representasi": "#fdf0e3", "inferensi": "#e9f6ee", "validasi": "#f3e8fb"}

plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 10, "axes.edgecolor": MUTED, "axes.labelcolor": INK,
    "xtick.color": INK, "ytick.color": INK, "axes.spines.top": False, "axes.spines.right": False,
    "savefig.dpi": 200, "savefig.bbox": "tight", "savefig.facecolor": "white",
})


def load_pasal() -> list[dict]:
    return json.loads((DATA_PROCESSED / f"{DOC}.json").read_text(encoding="utf-8"))["pasal"]


def save(fig, name: str) -> None:
    FIG.mkdir(parents=True, exist_ok=True)
    fig.savefig(FIG / name)
    plt.close(fig)
    print(f"-> report/figures/{name}")


def box(ax, x, y, w, h, text, fill, edge=INK, size=9, bold=False):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.012,rounding_size=0.02",
                                fc=fill, ec=edge, lw=1))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=size, color=INK,
            fontweight="bold" if bold else "normal", wrap=True)


def arrow(ax, p, q, color=INK, style="-|>", rad=0.0, ls="-"):
    ax.add_patch(FancyArrowPatch(p, q, arrowstyle=style, mutation_scale=12, color=color, lw=1.1,
                                 connectionstyle=f"arc3,rad={rad}", linestyle=ls))


# ---------------------------------------------------------------- pipeline


def fig_pipeline() -> None:
    fig, ax = plt.subplots(figsize=(15, 5.8))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    w, h = 0.148, 0.15
    build = [
        ("PDF hasil scan\nPR 33/2025\n(56 halaman)", "akuisisi"),
        ("Ekstraksi teks\n(PyMuPDF, OCR)", "akuisisi"),
        ("Parser regex\nBAB > Pasal > Ayat\n+ koreksi OCR manual", "akuisisi"),
        ("JSON terstruktur\n91 pasal, 358 ayat\n28 rujukan", "representasi"),
        ("Load Neo4j\n(MERGE, idempoten)\n+ constraint", "representasi"),
        ("Embedding e5-small\n(dim 384)\n+ vector index", "representasi"),
    ]
    xs = [0.02 + i * 0.163 for i in range(len(build))]
    y1 = 0.70
    ax.text(0.02, 0.93, "A. Membangun knowledge graph (offline, sekali jalan)", fontsize=11, fontweight="bold", color=INK)
    for x, (t, st) in zip(xs, build):
        box(ax, x, y1, w, h, t, STAGE[st], size=8.5)
    for a, b in zip(xs, xs[1:]):
        arrow(ax, (a + w, y1 + h / 2), (b, y1 + h / 2))
    # validation strip under the build row
    box(ax, xs[2], 0.50, xs[5] + w - xs[2], 0.10,
        "Validasi otomatis\nstruktur + audit rujukan (validate_parse)  |  graph == JSON, integritas, embedding (validate_kg)",
        STAGE["validasi"], size=8)
    for x in (xs[3], xs[5]):
        arrow(ax, (x + w / 2, 0.60), (x + w / 2, y1), color="#7c3aed", ls="--")

    ax.text(0.02, 0.40, "B. Menjawab pertanyaan (online, per permintaan)", fontsize=11, fontweight="bold", color=INK)
    y2 = 0.12
    ask = [
        ("Pertanyaan\nmahasiswa", "inferensi"),
        ("Retrieval\nvector | hybrid | cypher", "inferensi"),
        ("Konteks:\npasal + rujukan\n(dari graph)", "representasi"),
        ("LLM menyusun jawaban\nhanya dari konteks\n+ sitasi pasal", "inferensi"),
        ("Jawaban + sumber\n+ subgraph\n(explanation)", "inferensi"),
    ]
    xs2 = [0.02 + i * 0.163 for i in range(len(ask))]
    for x, (t, st) in zip(xs2, ask):
        box(ax, x, y2, w, h + 0.03, t, STAGE[st], size=8.5)
    for a, b in zip(xs2, xs2[1:]):
        arrow(ax, (a + w, y2 + (h + 0.03) / 2), (b, y2 + (h + 0.03) / 2))
    box(ax, xs[5], y2, w, h + 0.03, "Rule engine Z3\nbatas SKS (Pasal 51)\njawaban pasti,\ntanpa LLM", STAGE["validasi"], size=8.5)

    legend = [("Akuisisi pengetahuan", "akuisisi"), ("Representasi", "representasi"),
              ("Inferensi / penjelasan", "inferensi"), ("Validasi / aturan pasti", "validasi")]
    for i, (lab, st) in enumerate(legend):
        ax.add_patch(FancyBboxPatch((0.02 + i * 0.2, 0.015), 0.018, 0.035, boxstyle="round,pad=0.003", fc=STAGE[st], ec=INK, lw=0.6))
        ax.text(0.045 + i * 0.2, 0.032, lab, va="center", fontsize=8.5, color=INK)
    save(fig, "01_pipeline.png")


# ---------------------------------------------------------------- schema


def fig_schema() -> None:
    fig, ax = plt.subplots(figsize=(9, 6))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")
    pos = {"Dokumen": (0.30, 0.86), "Bab": (0.30, 0.62), "Pasal": (0.30, 0.38), "Ayat": (0.30, 0.12), "Konsep": (0.78, 0.38)}
    props = {
        "Dokumen": "id, judul, tahun", "Bab": "id, nomor, judul", "Pasal": "id, nomor, isi, bagian_judul,\nembedding[384]",
        "Ayat": "id, nomor, isi", "Konsep": "nama",
    }
    w, h = 0.24, 0.13
    for n, (x, y) in pos.items():
        ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0.01,rounding_size=0.03",
                                    fc=NODE[n], ec="none"))
        ax.text(x, y + 0.025, f":{n}", ha="center", va="center", color="white", fontsize=12, fontweight="bold")
        ax.text(x, y - 0.03, props[n], ha="center", va="center", color="white", fontsize=7.5)
    for a, b in [("Bab", "Dokumen"), ("Pasal", "Bab"), ("Ayat", "Pasal")]:
        (x1, y1), (x2, y2) = pos[a], pos[b]
        arrow(ax, (x1, y1 + h / 2), (x2, y2 - h / 2))
        ax.text(x1 + 0.01, (y1 + y2) / 2, "BAGIAN_DARI", fontsize=8, color=INK)
    x, y = pos["Pasal"]
    arrow(ax, (x - w / 2, y + 0.03), (x - w / 2, y - 0.03), rad=1.6, color=NODE["Pasal"])
    ax.text(x - w / 2 - 0.17, y, "MERUJUK_KE\n(28 relasi)", fontsize=8, color=NODE["Pasal"], ha="center")
    arrow(ax, (x + w / 2, y), (pos["Konsep"][0] - w / 2, y), color=NODE["Konsep"], ls="--")
    ax.text((x + pos["Konsep"][0]) / 2, y + 0.02, "MENGATUR", fontsize=8, color=NODE["Konsep"], ha="center")
    ax.text(pos["Konsep"][0], y - 0.13, "(tahap berikutnya:\nekstraksi konsep)", fontsize=7.5, color=MUTED, ha="center")
    x, y = pos["Dokumen"]
    arrow(ax, (x + w / 2, y + 0.03), (x + w / 2, y - 0.03), rad=-1.6, color=NODE["Dokumen"], ls="--")
    ax.text(x + w / 2 + 0.14, y, "MENGGANTIKAN\n(versi peraturan)", fontsize=8, color=NODE["Dokumen"], ha="center")
    save(fig, "02_schema.png")


# ---------------------------------------------------------------- graph pictures


def _component_layout(g: nx.DiGraph) -> dict:
    """Lay out each connected cluster on its own, then pack clusters in a grid (largest first)."""
    comps = sorted(nx.weakly_connected_components(g), key=len, reverse=True)
    pos, cols = {}, 4
    for i, comp in enumerate(comps):
        sub = g.subgraph(comp).to_undirected()
        local = nx.kamada_kawai_layout(sub) if len(comp) > 2 else {n: (j * 0.95 - 0.475, 0) for j, n in enumerate(comp)}
        scale = 1.0
        row, col = divmod(i, cols)
        for n, (x, y) in local.items():
            pos[n] = (col * 2.6 + x * scale, -row * 1.55 + y * scale)
    return pos


def fig_rujukan_network(pasal: list[dict]) -> None:
    g = nx.DiGraph()
    bab_of = {p["nomor"]: p["bab"] for p in pasal}
    for p in pasal:
        for r in p["rujukan"]:
            g.add_edge(p["nomor"], r)
    babs = sorted({bab_of[n] for n in g}, key=lambda b: [p["bab"] for p in pasal].index(b))
    cmap = plt.get_cmap("tab10")
    color = {b: cmap(i % 10) for i, b in enumerate(babs)}
    pos = _component_layout(g)
    fig, ax = plt.subplots(figsize=(10, 8))
    ax.axis("off")
    indeg = dict(g.in_degree())
    sizes = [420 + 170 * indeg[n] for n in g]
    nx.draw_networkx_edges(g, pos, ax=ax, edge_color=MUTED, arrows=True, arrowsize=12, width=1.0,
                           node_size=sizes, connectionstyle="arc3,rad=0.08")
    nx.draw_networkx_nodes(g, pos, ax=ax, node_color=[color[bab_of[n]] for n in g], node_size=sizes,
                           edgecolors="white", linewidths=1.2)
    nx.draw_networkx_labels(g, pos, ax=ax, labels={n: n for n in g}, font_size=8, font_color="white", font_weight="bold")
    titles = {p["bab"]: p["bab_judul"].title() for p in pasal}
    handles = [plt.Line2D([], [], marker="o", ls="", color=color[b], ms=8, label=f"BAB {b}  {titles[b][:48]}") for b in babs]
    ax.legend(handles=handles, loc="upper center", bbox_to_anchor=(0.5, -0.01), ncol=2, fontsize=9, frameon=False)
    ax.set_title(f"Jaringan rujukan antar pasal (MERUJUK_KE): {g.number_of_edges()} relasi, {g.number_of_nodes()} pasal\n"
                 "Panah: pasal yang menyebut -> pasal yang disebut. Ukuran = berapa kali dirujuk", fontsize=11, color=INK, loc="left")
    ax.margins(0.08)
    save(fig, "03_rujukan_network.png")


def fig_hierarchy(pasal: list[dict]) -> None:
    d = {p["nomor"]: p for p in pasal}
    g = nx.DiGraph()
    g.add_node("doc", label="Dokumen\nPR33-2025", t="Dokumen")
    g.add_node("bab", label="BAB IV", t="Bab")
    g.add_edge("bab", "doc")
    for n in ("29", "30", "32", "33"):
        g.add_node(n, label=f"Pasal {n}", t="Pasal")
        g.add_edge(n, "bab")
    for a in d["33"]["ayat"]:
        k = f"33.{a['nomor']}"
        g.add_node(k, label=f"Ayat ({a['nomor']})", t="Ayat")
        g.add_edge(k, "33")
    pos = {"doc": (0, 3), "bab": (0, 2), "29": (-2.4, 1), "30": (-0.9, 1), "32": (0.6, 1), "33": (2.4, 1)}
    for i, a in enumerate(d["33"]["ayat"]):
        pos[f"33.{a['nomor']}"] = (0.4 + i * 0.8, 0)
    fig, ax = plt.subplots(figsize=(11, 5.5))
    ax.axis("off")
    hier = [(u, v) for u, v in g.edges]
    nx.draw_networkx_edges(g, pos, edgelist=hier, ax=ax, edge_color=MUTED, arrows=True, arrowsize=10, node_size=2600)
    refs = [(n, r) for n in ("30", "32", "33") for r in d[n]["rujukan"]]
    g.add_edges_from(refs)
    nx.draw_networkx_edges(g, pos, edgelist=refs, ax=ax, edge_color=NODE["Pasal"], style="dashed", width=1.6,
                           arrows=True, arrowsize=14, node_size=2600, connectionstyle="arc3,rad=0.3")
    for t, c in NODE.items():
        nodes = [n for n in g if g.nodes[n].get("t") == t]
        nx.draw_networkx_nodes(g, pos, nodelist=nodes, ax=ax, node_color=c, node_size=2600 if t != "Ayat" else 1700,
                               node_shape="o")
    nx.draw_networkx_labels(g, pos, labels={n: g.nodes[n]["label"] for n in g if "label" in g.nodes[n]},
                            ax=ax, font_size=7.5, font_color="white", font_weight="bold")
    ax.text(-3.2, 3.95, "Contoh potongan graph: BAB IV (Proses Pembelajaran), Pasal 33 Semester Antara", fontsize=11, fontweight="bold", color=INK)
    ax.text(-3.2, 3.7, "panah abu-abu = BAGIAN_DARI, panah putus-putus biru = MERUJUK_KE "
                        "(Pasal 30, 32, 33 menyebut Pasal 29)", fontsize=8.5, color=MUTED)
    ax.set_xlim(-3.3, 5.6)
    ax.set_ylim(-0.6, 4.1)
    save(fig, "04_hierarki_contoh.png")


def fig_counts(pasal: list[dict]) -> None:
    per_bab = Counter(p["bab"] for p in pasal)
    order = list(dict.fromkeys(p["bab"] for p in pasal))
    ayat = Counter()
    for p in pasal:
        ayat[p["bab"]] += len(p["ayat"])
    fig, ax = plt.subplots(figsize=(10, 3.6))
    x = range(len(order))
    ax.bar([i - 0.2 for i in x], [per_bab[b] for b in order], 0.4, color=NODE["Pasal"], label="Pasal")
    ax.bar([i + 0.2 for i in x], [ayat[b] for b in order], 0.4, color=NODE["Ayat"], label="Ayat")
    for i, b in enumerate(order):
        ax.text(i - 0.2, per_bab[b] + 0.8, per_bab[b], ha="center", fontsize=7.5, color=INK)
        ax.text(i + 0.2, ayat[b] + 0.8, ayat[b], ha="center", fontsize=7.5, color=INK)
    ax.set_xticks(list(x), [f"BAB {b}" for b in order], rotation=45, ha="right", fontsize=8)
    ax.set_ylabel("Jumlah node")
    ax.grid(axis="y", color=GRID)
    ax.set_axisbelow(True)
    ax.legend(frameon=False)
    ax.set_title(f"Isi knowledge graph per BAB (total {len(pasal)} pasal, {sum(ayat.values())} ayat)",
                 loc="left", fontsize=10, color=INK)
    save(fig, "05_jumlah_per_bab.png")


# ---------------------------------------------------------------- acquisition quality


def fig_ocr_example() -> None:
    import pymupdf

    with pymupdf.open(DATA_RAW / "PR33-2025.pdf") as doc:
        page = doc[26]  # printed page 27: Pasal 32 (Semester Reguler)
        clip = pymupdf.Rect(40, 505, 595, 665)
        pix = page.get_pixmap(dpi=170, clip=clip)
        path = FIG / "_crop.png"
        FIG.mkdir(parents=True, exist_ok=True)
        pix.save(path)
        raw = page.get_text()
    start = raw.index("Bagian Keempat")
    raw_snip = raw[start: raw.index("Bagian Kelima")].strip()
    pasal = {p["nomor"]: p for p in load_pasal()}
    final = "\n".join(f"({a['nomor']}) {a['isi']}" for a in pasal["32"]["ayat"])

    fig = plt.figure(figsize=(13, 2.3))
    ax1 = fig.add_axes([0.0, 0.12, 0.38, 0.8], anchor="N")
    ax1.imshow(plt.imread(path))
    ax1.axis("off")
    ax1.set_title("1. Gambar halaman PDF (sumber)", loc="left", fontsize=10, color=INK)
    for i, (title, body, col) in enumerate([
        ("2. Teks hasil OCR (mentah)", raw_snip, "#fdecea"),
        ("3. Setelah parser + koreksi (JSON / graph)", f"Pasal 32  [BAB IV, Semester Reguler]\n{final}", "#e9f6ee"),
    ]):
        ax = fig.add_axes([0.40 + i * 0.30, 0.12, 0.29, 0.8])
        ax.axis("off")
        ax.set_title(title, loc="left", fontsize=10, color=INK)
        wrapped = "\n".join(textwrap.fill(line, 52) for line in body.splitlines())
        ax.text(0.0, 1.0, wrapped, va="top", ha="left", fontsize=7.6, family="DejaVu Sans Mono",
                bbox=dict(boxstyle="round,pad=0.6", fc=col, ec="none"), transform=ax.transAxes)
    fig.text(0.0, 0.0, 'Kesalahan OCR: "Sam semester" (seharusnya "Satu semester"), nomor ayat (1) dan (2) hilang dari '
                       'kalimatnya (terbaca di bagian lain halaman). Diperbaiki lewat data/corrections/PR33-2025.json, '
                       'dicek ke gambar halaman.', fontsize=8, color=MUTED)
    save(fig, "06_ocr_contoh.png")
    path.unlink()


def fig_ocr_quality() -> None:
    v = json.loads((RES / "parse_validation.json").read_text(encoding="utf-8"))
    rows = v["kualitas_ocr"]
    col = {"diketik ulang": "#c2410c", "koreksi kata": "#d9822b", "tanpa koreksi khusus": "#2f6fb0"}
    fig, (ax, ax2) = plt.subplots(1, 2, figsize=(13, 3.8), gridspec_kw={"width_ratios": [3.2, 1]})
    ax.bar(range(len(rows)), [1 - r["kemiripan_ocr"] for r in rows], color=[col[r["jenis"]] for r in rows], width=0.85)
    ax.set_xticks(range(0, len(rows), 5), [rows[i]["nomor"] for i in range(0, len(rows), 5)], fontsize=8)
    ax.set_xlabel("Nomor pasal")
    ax.set_ylabel("Porsi teks yang diubah\n(1 - kemiripan OCR vs final)")
    ax.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0))
    ax.grid(axis="y", color=GRID)
    ax.set_axisbelow(True)
    handles = [plt.Rectangle((0, 0), 1, 1, color=c) for c in col.values()]
    ax.legend(handles, col.keys(), frameon=False, fontsize=8, loc="upper left")
    ax.set_title("Seberapa banyak teks OCR yang harus diperbaiki, per pasal", loc="left", fontsize=10, color=INK)
    cnt = Counter(r["jenis"] for r in rows)
    ax2.barh(list(col), [cnt[k] for k in col], color=list(col.values()))
    for i, k in enumerate(col):
        ax2.text(cnt[k] + 0.8, i, str(cnt[k]), va="center", fontsize=9)
    ax2.invert_yaxis()
    ax2.set_xlabel("Jumlah pasal")
    ax2.set_title("Jenis penanganan", loc="left", fontsize=10, color=INK)
    save(fig, "07_ocr_koreksi.png")


# ---------------------------------------------------------------- evaluation


def fig_retrieval() -> None:
    r = json.loads((RES / "retrieval_eval.json").read_text(encoding="utf-8"))
    o = r["keseluruhan"]
    fig, ax = plt.subplots(figsize=(8.5, 3.8))
    groups = ["Hit@1", "Hit@3", "Hit@5", "Recall@5", "MRR"]
    vals = {
        "keyword": [o["keyword"][k] for k in ("hit@1", "hit@3", "hit@5", "recall@5", "rr")],
        "vector": [o["vector"][k] for k in ("hit@1", "hit@3", "hit@5", "recall@5", "rr")],
    }
    width = 0.36
    for i, (m, ys) in enumerate(vals.items()):
        xs = [g + (i - 0.5) * width for g in range(len(groups))]
        ax.bar(xs, ys, width, color=METHOD[m], label={"keyword": "Keyword (BM25)", "vector": "Vector (e5)"}[m])
        for x, y in zip(xs, ys):
            ax.text(x, y + 0.015, f"{y:.0%}" if groups[xs.index(x)] != "MRR" else f"{y:.2f}", ha="center", fontsize=8)
    ax.set_xticks(range(len(groups)), groups)
    ax.set_ylim(0, 1.12)
    ax.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0))
    ax.grid(axis="y", color=GRID)
    ax.set_axisbelow(True)
    ax.legend(frameon=False, loc="upper left", ncol=2)
    ax.set_title(f"Retrieval: keyword vs vector ({r['jumlah_pertanyaan']} pertanyaan berkunci jawaban)",
                 loc="left", fontsize=10, color=INK)
    save(fig, "08_retrieval_keseluruhan.png")

    fig, ax = plt.subplots(figsize=(7, 3.8))
    ks = list(range(1, len(r["kurva_hit"]["vector"]) + 1))
    for m, lab in (("keyword", "Keyword (BM25)"), ("vector", "Vector (e5)")):
        ax.plot(ks, r["kurva_hit"][m], marker="o", ms=4, color=METHOD[m], label=lab)
    ax.axvline(5, color=MUTED, ls=":", lw=1)
    ax.text(5.1, 0.05, "k = 5 dipakai sistem", fontsize=8, color=MUTED)
    ax.set_xlabel("k (jumlah pasal teratas yang diambil)")
    ax.set_ylabel("Hit@k")
    ax.set_ylim(0, 1.05)
    ax.set_xticks(ks)
    ax.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0))
    ax.grid(color=GRID)
    ax.legend(frameon=False, loc="lower right")
    ax.set_title("Hit@k terhadap jumlah pasal yang diambil", loc="left", fontsize=10, color=INK)
    save(fig, "09_hit_at_k.png")

    cats = list(r["per_kategori"])
    fig, ax = plt.subplots(figsize=(9, 3.8))
    width = 0.27
    series = [("keyword", "hit@5", "Keyword hit@5"), ("vector", "hit@5", "Vector hit@5"), ("hybrid", "hit@set", "Hybrid (vector + graph)")]
    for i, (m, key, lab) in enumerate(series):
        ys = [r["per_kategori"][c][m][key] for c in cats]
        xs = [c + (i - 1) * width for c in range(len(cats))]
        ax.bar(xs, ys, width, color=METHOD[m], label=lab)
        for x, y in zip(xs, ys):
            ax.text(x, y + 0.015, f"{y:.0%}", ha="center", fontsize=7.5)
    ax.set_xticks(range(len(cats)), [f"{c}\n(n={r['per_kategori'][c]['vector']['n']})" for c in cats])
    ax.set_ylim(0, 1.15)
    ax.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0))
    ax.grid(axis="y", color=GRID)
    ax.set_axisbelow(True)
    ax.legend(frameon=False, ncol=3, loc="upper left", fontsize=8)
    ax.set_title("Retrieval per kategori pertanyaan", loc="left", fontsize=10, color=INK)
    save(fig, "10_retrieval_per_kategori.png")



def _answers(mode: str) -> list[dict]:
    p = RES / f"answers_{mode}.jsonl"
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()] if p.exists() else []


def fig_answers() -> None:
    """Manually graded answer quality: hybrid per category, and cypher before/after the context fix."""
    hybrid = [r for r in _answers("hybrid") if r.get("nilai") is not None]
    if not hybrid:
        return
    cats = ["faktual", "aturan", "parafrase", "multi-pasal", "struktural", "luar-cakupan"]
    fig, (ax, bx) = plt.subplots(1, 2, figsize=(11, 3.8), gridspec_kw={"width_ratios": [3.2, 1]})
    ys, ns = [], []
    for c in cats:
        rows = [r for r in hybrid if r["kategori"] == c]
        ns.append(len(rows))
        ys.append(sum(r["nilai"] for r in rows) / len(rows) if rows else 0)
    ax.bar(range(len(cats)), ys, 0.6, color=METHOD["hybrid"])
    for i, y in enumerate(ys):
        ax.text(i, y + 0.02, f"{y:.0%}", ha="center", fontsize=9)
    ax.set_xticks(range(len(cats)), [f"{c}\n(n={n})" for c, n in zip(cats, ns)], fontsize=8.5)
    ax.set_title("Mode hybrid: jawaban benar per kategori (dinilai manual)", loc="left", fontsize=10, color=INK)
    cy = [("sebelum", _answers("cypher_v1")), ("sesudah", _answers("cypher"))]
    vals = [sum(r["nilai"] or 0 for r in rows) for _, rows in cy]
    bx.bar([0, 1], [v / 6 for v in vals], 0.55, color=["#c9ced6", NODE["Konsep"]])
    for i, v in enumerate(vals):
        bx.text(i, v / 6 + 0.02, f"{v:g}/6", ha="center", fontsize=9)
    bx.set_xticks([0, 1], ["sebelum", "sesudah"], fontsize=8.5)
    bx.set_title("Mode cypher, 6 soal struktural:\nsebelum vs sesudah perbaikan", loc="left", fontsize=10, color=INK)
    for a in (ax, bx):
        a.set_ylim(0, 1.12)
        a.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0))
        a.grid(axis="y", color=GRID)
        a.set_axisbelow(True)
        a.spines[["top", "right"]].set_visible(False)
    fig.tight_layout()
    save(fig, "12_kualitas_jawaban.png")


def main() -> None:
    pasal = load_pasal()
    fig_pipeline()
    fig_schema()
    fig_rujukan_network(pasal)
    fig_hierarchy(pasal)
    fig_counts(pasal)
    fig_ocr_example()
    if (RES / "parse_validation.json").exists():
        fig_ocr_quality()
    if (RES / "retrieval_eval.json").exists():
        fig_retrieval()
    fig_answers()


if __name__ == "__main__":
    main()
