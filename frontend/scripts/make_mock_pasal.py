"""Build frontend/mocks/pasal.json in the GET /pasal/{nomor} response shape (docs/api.md)."""
import json
import sys

src, dst = sys.argv[1], sys.argv[2]
data = json.load(open(src, encoding="utf-8"))
pasal = data["pasal"]

cited_by = {p["nomor"]: [] for p in pasal}
for p in pasal:
    for target in p["rujukan"]:
        cited_by.setdefault(target, []).append(p["nomor"])

out = [
    {
        "id": p["id"],
        "nomor": p["nomor"],
        "dokumen": p["dokumen"],
        "bab": {"nomor": p["bab"], "judul": p["bab_judul"]},
        "bagian_judul": p["bagian_judul"],
        "isi": p["isi"],
        "ayat": p["ayat"],
        "merujuk_ke": p["rujukan"],
        "dirujuk_oleh": cited_by.get(p["nomor"], []),
        "konsep": [],
    }
    for p in pasal
]
json.dump(out, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(out), "pasal ->", dst)
