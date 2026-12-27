"""Compare live mat inventories with the actual province cells in the scenario books.
Run from repo root: python tools/audit/territory-book.py SNAPSHOT_DIR OUTPUT.csv
"""

import csv, json, re, sys, unicodedata
from pathlib import Path
from collections import Counter

root = Path("EU4/transcription")


def data(name):
    return json.loads((root / "data" / (name + ".json")).read_text())


def key(s):
    return re.sub(
        "[^a-z0-9]",
        "",
        unicodedata.normalize(
            "NFKD", s.lower().replace("ø", "o").replace("ł", "l").replace("æ", "ae")
        ),
    )


geo = data("geography")
scenarios = {s["id"]: s for s in data("scenarios")["scenarios"]}
raw = {}
alias = {
    "prussia": "brandenburg-prussia",
    "greatbritain": "england",
    "cuscoinca": "inca",
    "habsburgs": "castile",
    "ottoman": "ottomans",
    "papalstates": "papal-states",
    "poland": "polish-lithuania",
    "protestantl": "brandenburg",
    "protestantleague": "brandenburg",
    "venetian": "venice",
    "spanish": "spain",
}
for sid, sc in scenarios.items():
    text = (root / sc["source"]).read_text()
    data_section = re.split(
        r"^#{2,3} (?:Player(?: and Bot)? Realm Setups|Player Realms? Setup).*?$",
        text,
        flags=re.M | re.I,
    )[-1]
    hdr = ""
    raw[sid] = {}
    for line in data_section.splitlines():
        if line.startswith("### "):
            hdr = line[4:]
            continue
        if line.startswith("- **Provinces:**"):
            name, cell = hdr, line.split("**Provinces:**")[1]
        elif line.startswith("|"):
            fields = [x.strip() for x in line.strip("|").split("|")]
            cell = next(
                (
                    x
                    for x in fields[1:4]
                    if re.match(r"(?:t:|(?:[–—-] )?same setup)", x, re.I)
                ),
                None,
            )
            if cell is None:
                continue
            name = fields[0]
        else:
            continue
        n = key(re.split(r" \(", name.replace("Bot", ""))[0])
        allowed = sc["realms"]
        names = {
            "spaini": "castile",
            "spainii": "aragon",
            "ottomansi": "ottomans",
            "ottomansii": "mamluks",
            "russian": "russia",
            **alias,
        }
        realm = next((r for r in allowed if key(r) == n), names.get(n, n))
        if realm not in allowed:
            continue
        raw[sid].setdefault(realm, cell)


def resolve(sid, r, trail=()):
    cell = raw[sid].get(r, "")
    ref = re.search(r"same setup as in (S\d-\d\d)", cell, re.I)
    return (
        resolve(ref[1].upper(), r, trail + (sid,))
        if ref and ref[1] not in trail
        else cell
    )


data_shields = {y: data("holdings" + y)["provinces"] for y in ("1444", "1618")}
rows = []
issues = []
for file in sorted(Path(sys.argv[1]).glob("S*.json")):
    t = json.loads(file.read_text())
    sid = t["scenario"]
    sc = scenarios[sid]
    assert set(sc["realms"]) == set(t["mats"]), (sid, "roster mismatch")
    assert set(sc["requiredBots"]) == {r for r, m in t["mats"].items() if m["bot"]}, (
        sid,
        "bot roster mismatch",
    )
    g = geo["years"][str(t["year"])]
    places = {key(x): x for x in g["provinces"]}
    areas = {key(a["name"]): a for a in g["areas"]}
    places.update({key(a["name"]): a["name"] for a in g["areas"] if a.get("territory")})
    canon = lambda n: places.get(key(n)) or places.get(
        key(geo["provinceAliases"].get(n.lower(), ""))
    )
    for a, n in geo["provinceAliases"].items():
        if key(n) in places:
            places.setdefault(key(a), places[key(n)])
    for a, n in geo["areaAliases"].items():
        if key(n) in areas:
            areas.setdefault(key(a), areas[key(n)])
    areas[key("Brittany & Normandie")] = areas[key("Brittany & Normandy")]
    expected = {}
    actual = {}
    for realm, mat in t["mats"].items():
        cell = resolve(sid, realm)
        # In the S2-01 Ottoman cell the five numbered Areas are the Influence
        # line of card 006-1, not vassal provinces (the transcription says 'v:').
        if realm == "ottomans" and "v: Karaman (2)" in cell:
            cell = cell.split("; v: Karaman (2)")[0]
        base = re.sub(r"<[^>]+>|\*|\([^)]*\)", "", cell)
        base = re.sub(r"Berslagen \[sic[^\]]+\]", "Bergslagen", base)
        base = re.sub(r"\[Town\]", "t", base, flags=re.I)
        base = re.sub(r"\[Vassal token\]", "v", base, flags=re.I)
        chunks = re.split(r"\b(?:Distant )?([tv])\s*:\s*", base, flags=re.I)
        if len(chunks) < 3:
            issues.append((sid, realm, "нет строки", cell))
        for kind, ls in zip(chunks[1::2], chunks[2::2]):
            if "hoose between" in ls:
                ls = ls.split(":")[-1].split(" or ")[t.get("pair", 0)]
            all_areas = bool(re.match(r"\s*all\b", ls, re.I))
            for item in re.split(r"[,;]|\band\b", ls, flags=re.I):
                if re.search(r"\bplus\b", item, re.I):
                    all_areas = False
                n = re.sub(
                    r"^\s*(?:(?:All (?:in )?(?:Provinces )?in|plus):?\s*)",
                    "",
                    item,
                    flags=re.I,
                ).strip(" .,:–")
                if not n or re.match(r"^\d+$", n):
                    continue
                if sid == "S3-03" and realm == "polish-lithuania" and key(n) == "kazan":
                    continue  # duplicate with Russia; documented erratum
                n = {
                    "eukraine": "Eastern Ukraine",
                    "wukraine": "Western Ukraine",
                    "nanatolia": "Northern Anatolia",
                    "crussia": "Central Russia",
                    "vlaanderen": "Brugge",
                }.get(key(n), n)
                if all_areas and key(n) in areas:
                    names = areas[key(n)]["provinces"]
                elif canon(n):
                    names = [canon(n)]
                elif key(n) in areas:
                    names = areas[key(n)]["provinces"]
                else:
                    issues.append((sid, realm, "название", n))
                    continue
                for p in names:
                    if (
                        p in (sc["rules"] or {}).get("closedProvinces", [])
                        or g["provinces"].get(p, {}).get("area", p)
                        in sc["offLimitsAreas"]
                    ):
                        continue
                    if (
                        kind.lower() == "v"
                        and (sc["rules"] or {}).get("features", {}).get("vassals")
                        is False
                    ):
                        continue
                    expected[realm, p] = (
                        "город" if mat["bot"] or kind.lower() == "t" else "вассал"
                    )
        for k in ["towns", "colonies", "vassals"]:
            for z in mat[k]:
                actual[realm, z.get("name") or z["area"]] = (
                    "вассал" if k == "vassals" else "город"
                )
    for r, n in sorted(set(expected) | set(actual)):
        e = expected.get((r, n), "")
        a = actual.get((r, n), "")
        panel = t["cities"].get(n, {}).get("owner")
        political = r
        if e == "вассал":
            political = data_shields.get(str(t["year"]), {}).get(n)
            if sid == "S3-08" and n == "Holstein":
                political = "holstein"  # 008-2 + Western Europe aid, Holstein (Denmark)
        verdict = "совпало" if e == a else "проверить"
        if n not in t["cities"]:
            verdict = "нет инспектора"
        elif panel != political:
            verdict = "инспектор"
        rows.append([sid, t["room"], r, n, e, a, panel, sc["source"], verdict])
with open(sys.argv[2], "w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f)
    w.writerow(
        [
            "Сценарий",
            "Комната",
            "Держава",
            "Место",
            "По книге",
            "На планшете",
            "Инспектор",
            "Источник",
            "Итог",
        ]
    )
    w.writerows(rows)
print(Counter(r[-1] for r in rows))
print(*issues, sep="\n")

if not rows or issues or any(r[-1] != "совпало" for r in rows):
    sys.exit(1)
