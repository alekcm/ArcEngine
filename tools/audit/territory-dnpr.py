"""DNPR census. Compare live rows, PR tokens and explicit underlays separately."""

import json, csv, sys, re, unicodedata
from pathlib import Path
from collections import Counter

base = Path("EU4/transcription/data")
load = lambda p: json.loads(p.read_text())
scenarios = {s["id"]: s for s in load(base / "scenarios.json")["scenarios"]}
realms = {r["id"]: r for r in load(base / "realms.json")["realms"]}
g = load(base / "geography.json")
out = []
rosters = {}
explicit = {}
for line in Path(__file__).with_name("dnpr-book.txt").read_text().splitlines():
    if not line or line.startswith("#"):
        continue
    name, _, body = line.partition(" ")
    if "/" in name:
        explicit[tuple(name.split("/"))] = body.split("; ")
        continue
    rosters[name] = dict(r.split(":") for r in body.split())
for f in sorted(Path(sys.argv[1]).glob("S*.json")):
    t = load(f)
    sid = t["scenario"]
    s = scenarios[sid]
    year = str(t["year"])
    geo = g["years"][year]
    hold = dict(
        re.findall(
            r"^([^\n—]+?) — ([a-z-]+)$",
            Path("EU4/review/holdings-" + year + ".txt").read_text(),
            re.M,
        )
    )
    rules = s["rules"]
    ds = dict(rosters[sid])
    if sid == "S1-04":
        del ds[
            (
                "denmark"
                if any(d["realm"] == "poland" for d in t["dnpr"]["printed"])
                else "poland"
            )
        ]
    assert {d["realm"]: d["colour"] for d in t["dnpr"]["printed"]} == {
        r: c.rstrip("+*") for r, c in ds.items()
    }, sid
    tokens = {}
    want = {}
    mat = {
        z.get("name") or z.get("area"): m
        for m, mm in t["mats"].items()
        for z in mm["towns"] + mm["vassals"] + mm["colonies"]
    }
    city = t["cities"]
    land = t["land"] or {}
    act = {z["name"]: z["npr"] for z in t["rows"] if z.get("owner") == "npr"}
    active = {d["realm"] for d in (t["dnpr"] or {}).get("printed", [])}

    key = lambda x: re.sub(
        "[^a-z0-9]",
        "",
        unicodedata.normalize("NFKD", x.lower().replace("ø", "o").replace("ł", "l")),
    )
    ix = {key(k): k for k in geo["provinces"]}
    alias = {key(a): v for a, v in g["provinceAliases"].items()}

    def canon(n):
        return ix.get(key(n), alias.get(key(n), n.upper()))

    def closed(n):
        return geo["provinces"].get(n, {}).get("area", n) in s[
            "offLimitsAreas"
        ] or n in rules.get("closedProvinces", [])

    for raw, r in hold.items():
        n = canon(raw)
        lord = realms.get(r, {}).get("overlordId" + year)
        if r in ds and not closed(n):
            want[n] = r
            if "*" in ds[r]:
                tokens[n] = r
        # Vassals contribute their current provinces, not a shield beneath a
        # PR town (S4-08: Lithuanian Edisanas is not Moldavian land).
        if lord in ds and "+" in ds[lord] and not closed(n) and n not in mat:
            want[n] = tokens[n] = lord
    for r in ds:
        names = explicit.get((sid, r), [])
        for raw in names:
            n = canon(raw)
            if not closed(n):
                want[n] = tokens[n] = r
    for n in sorted(set(want) | {n for n, r in act.items() if r in ds} | set(land)):
        e = want.get(n)
        a = act.get(n)
        m = mat.get(n)
        tok = tokens.get(n)
        observed = land.get(n)
        ui = city.get(n, {}).get("owner")
        errs = []
        if e and e not in active:
            errs.append("нет DNPR")
        if tok != observed:
            errs.append("жетон")
        owner = m or e
        if not m and e != a:
            errs.append("держатель")
        if n in city and not m and owner != ui:
            errs.append("инспектор")
        out.append(
            [
                sid,
                t["room"],
                n,
                e or "",
                tok or "",
                observed or "",
                m or "",
                a or "",
                ui or "",
                ", ".join(errs) or "совпало",
            ]
        )
with open(sys.argv[2], "w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f)
    w.writerow(
        [
            "Сценарий",
            "Комната",
            "Территория",
            "DNPR по раскладке",
            "Явный жетон по книге",
            "Жетон на столе",
            "PR поверх жетона / на гербе",
            "Держатель NPR",
            "Держава в инспекторе",
            "Итог",
        ]
    )
    w.writerows(out)
print(Counter(r[-1] for r in out))
print(*[r for r in out if r[-1] != "совпало"][:80], sep="\n")

if not list(Path(sys.argv[1]).glob("S*.json")) or any(r[-1] != "совпало" for r in out):
    sys.exit(1)
