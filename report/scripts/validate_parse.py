"""Validate the PDF -> JSON step (knowledge acquisition).

Checks:
  1. Reproducibility: re-running the parser gives exactly data/processed/<doc>.json
  2. Structure: pasal/ayat/bab numbering is complete and sequential, no empty text
  3. OCR quality: how much the raw OCR differed from the corrected text, per pasal
  4. Cross references: every MERUJUK_KE edge with its sentence, plus "Pasal N" mentions
     that were (correctly) not turned into edges, for manual audit

Usage (from repo root):
    python -m report.scripts.validate_parse
Output: report/results/parse_validation.json, report/results/rujukan_audit.md
"""
import difflib
import json
import re

from kg.config import DATA_PROCESSED, DATA_RAW, ROOT
from kg.parse_pdf import CORRECTIONS_DIR, RE_REF, extract_lines, load_corrections, parse

DOC = "PR33-2025"
OUT = ROOT / "report" / "results"
# Edges read one by one against their source sentence (2026-12-15). All 28 were correct.
VERIFIED_EDGES = {
    ("3", "2"), ("4", "3"), ("5", "3"), ("6", "3"), ("8", "3"), ("9", "8"), ("10", "8"), ("11", "8"),
    ("12", "8"), ("13", "8"), ("14", "8"), ("15", "14"), ("16", "14"), ("17", "14"), ("18", "14"),
    ("19", "3"), ("23", "22"), ("30", "29"), ("32", "29"), ("33", "29"), ("44", "40"), ("63", "62"),
    ("64", "62"), ("73", "72"), ("75", "58"), ("75", "69"), ("76", "69"), ("87", "86"),
}
ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"]


def check(name: str, ok: bool, detail: str = "") -> dict:
    print(f"[{'OK' if ok else 'GAGAL'}] {name}{': ' + detail if detail else ''}")
    return {"cek": name, "lulus": ok, "detail": detail}


def structure_checks(pasal: list[dict], corrected: list[dict]) -> list[dict]:
    nums = [int(re.match(r"\d+", p["nomor"]).group()) for p in pasal]
    babs = list(dict.fromkeys(p["bab"] for p in pasal))
    bad_ayat = [
        p["nomor"] for p in pasal
        if p["ayat"] and [int(a["nomor"]) for a in p["ayat"]] != list(range(1, len(p["ayat"]) + 1))
    ]
    known = {p["nomor"] for p in pasal}
    dangling = [(p["nomor"], r) for p in pasal for r in p["rujukan"] if r not in known]
    self_ref = [p["nomor"] for p in pasal if p["nomor"] in p["rujukan"]]
    ayat_ids = [a["id"] for p in pasal for a in p["ayat"]]
    return [
        check("Parser reproducible (hasil parse ulang == JSON di repo)", corrected == pasal),
        check("Nomor pasal lengkap dan berurutan", nums == list(range(1, max(nums) + 1)),
              f"Pasal 1 sampai {max(nums)}, {len(pasal)} pasal"),
        check("Urutan BAB berurutan I, II, III, ...", babs == ROMAN[: len(babs)], f"{len(babs)} bab"),
        check("Setiap BAB punya judul", all(p["bab_judul"] for p in pasal)),
        check("Tidak ada pasal kosong", all(p["isi"].strip() for p in pasal)),
        check("Nomor ayat dalam setiap pasal berurutan (1, 2, 3, ...)", not bad_ayat,
              f"menyimpang: {bad_ayat}" if bad_ayat else f"{len(ayat_ids)} ayat"),
        check("Id ayat unik", len(ayat_ids) == len(set(ayat_ids))),
        check("Semua rujukan menunjuk ke pasal yang ada", not dangling, str(dangling) if dangling else ""),
        check("Tidak ada pasal merujuk dirinya sendiri", not self_ref),
    ]


def ocr_quality(raw: list[dict], final: list[dict], corrections: dict) -> list[dict]:
    raw_by = {p["nomor"]: p["isi"] for p in raw}
    rows = []
    for p in final:
        n = p["nomor"]
        if n in corrections.get("isi", {}):
            jenis = "diketik ulang"
        elif n in corrections.get("pasal", {}):
            jenis = "koreksi kata"
        else:
            jenis = "tanpa koreksi khusus"
        ratio = difflib.SequenceMatcher(None, raw_by.get(n, ""), p["isi"], autojunk=False).ratio()
        rows.append({"nomor": n, "jenis": jenis, "kemiripan_ocr": round(ratio, 4), "panjang": len(p["isi"])})
    return rows


def sentence_around(text: str, start: int, end: int) -> str:
    left = max(text.rfind("\n", 0, start), text.rfind(". ", 0, start))
    right_candidates = [i for i in (text.find("\n", end), text.find(". ", end)) if i != -1]
    right = min(right_candidates) if right_candidates else len(text)
    return " ".join(text[left + 1: right + 1].split())


def reference_audit(pasal: list[dict]) -> tuple[list[dict], list[dict]]:
    edges, skipped = [], []
    for p in pasal:
        for m in RE_REF.finditer(p["isi"]):
            ctx = sentence_around(p["isi"], m.start(), m.end())
            target = m.group(1)
            row = {"dari": p["nomor"], "sebutan": m.group(0), "kalimat": ctx}
            if target in p["rujukan"] or (m.group(2) and m.group(2) in p["rujukan"]):
                edges.append(row)
            else:
                reason = "diri sendiri" if target == p["nomor"] else "peraturan lain"
                skipped.append({**row, "alasan": reason})
    return edges, skipped


def missed_mentions(pasal: list[dict]) -> list[str]:
    """Recall check: any 'pasal' word (incl. OCR forms like 'Pasa1') not caught by the reference regex."""
    missed = []
    for p in pasal:
        caught = {m.start() for m in RE_REF.finditer(p["isi"])}
        for m in re.finditer(r"(?i)\bpa[s5]a[l1I]\b", p["isi"]):
            if m.start() not in caught:
                missed.append(f"Pasal {p['nomor']}: ...{p['isi'][max(0, m.start() - 40): m.end() + 40]}...")
    return missed


def write_audit_md(pasal: list[dict], edges: list[dict], skipped: list[dict]) -> None:
    lines = ["# Audit rujukan antar pasal (MERUJUK_KE)", "",
             f"Total relasi: {sum(len(p['rujukan']) for p in pasal)}. "
             "Kolom 'Benar?': hasil membaca kalimat sumber satu per satu (VERIFIED_EDGES di script).", "",
             "| Dari | Ke | Kalimat sumber | Benar? |", "|---|---|---|---|"]
    for p in pasal:
        for r in p["rujukan"]:
            ctx = next((e["kalimat"] for e in edges if e["dari"] == p["nomor"]
                        and re.search(rf"Pasal\s+{r}\b", e["kalimat"])), "(rentang 'sampai dengan')")
            mark = "Ya" if (p["nomor"], r) in VERIFIED_EDGES else "BELUM DICEK"
            lines.append(f"| {p['nomor']} | {r} | {ctx[:220].replace('|', '/')} | {mark} |")
    lines += ["", "## Sebutan 'Pasal N' yang tidak dijadikan relasi", "",
              "| Di pasal | Sebutan | Alasan | Kalimat |", "|---|---|---|---|"]
    for s in skipped:
        lines.append(f"| {s['dari']} | {s['sebutan']} | {s['alasan']} | {s['kalimat'][:200].replace('|', '/')} |")
    (OUT / "rujukan_audit.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    stored = json.loads((DATA_PROCESSED / f"{DOC}.json").read_text(encoding="utf-8"))
    pasal = stored["pasal"]
    lines = extract_lines(DATA_RAW / stored["dokumen"]["file"])
    corrections = load_corrections(CORRECTIONS_DIR / f"{DOC}.json")
    corrected = parse(lines, DOC, corrections)
    raw = parse(lines, DOC, {})

    checks = structure_checks(pasal, corrected)
    ocr = ocr_quality(raw, pasal, corrections)
    edges, skipped = reference_audit(pasal)
    missed = missed_mentions(pasal)
    checks.append(check("Semua sebutan 'pasal' di teks tertangkap regex rujukan", not missed,
                        f"{len(missed)} terlewat" if missed else ""))
    write_audit_md(pasal, edges, skipped)

    summary = {
        "jumlah": {
            "pasal": len(pasal),
            "ayat": sum(len(p["ayat"]) for p in pasal),
            "bab": len({p["bab"] for p in pasal}),
            "rujukan": sum(len(p["rujukan"]) for p in pasal),
            "baris_pdf": len(lines),
        },
        "koreksi": {
            "pasal_diketik_ulang": len(corrections.get("isi", {})),
            "pasal_dengan_koreksi_kata": len(corrections.get("pasal", {})),
            "jumlah_koreksi_kata": sum(len(v) for v in corrections.get("pasal", {}).values()),
            "frasa_global": len(corrections.get("semua", [])),
            "judul_bab": len(corrections.get("bab_judul", {})),
        },
        "cek_struktur": checks,
        "kualitas_ocr": ocr,
        "rujukan_tidak_dijadikan_relasi": len(skipped),
        "rujukan_terverifikasi": sum((p["nomor"], r) in VERIFIED_EDGES for p in pasal for r in p["rujukan"]),
    }
    (OUT / "parse_validation.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    changed = [r for r in ocr if r["kemiripan_ocr"] < 0.999]
    print(f"Pasal yang teks OCR-nya berubah setelah koreksi: {len(changed)}/{len(ocr)}")
    print(f"Hasil: {OUT / 'parse_validation.json'}, {OUT / 'rujukan_audit.md'}")


if __name__ == "__main__":
    main()
