#!/usr/bin/env python3
"""Build and verify the sea summary from EU4/transcription/data/sea-links.json.

Rules (see counting_method in the JSON):
- Sea zones are only named seas; Areas (land) are not zones.
- Sea boundary = a dark line between two zones; ports on it belong to both.
- Trade nodes are not zones; they list the zones they touch.
- Letters (Distant Continents) link zones on different boards.
Writes the derived sea_summary back into the JSON and exits 1 on any error.
"""
import json, sys
from collections import defaultdict

PATH = "EU4/transcription/data/sea-links.json"
AREA_NAMES = {"CORSICA & SARDINIA", "EASTERN AUSTRALIA", "CENTRAL ITALY"}
NOT_PORTS = {"Yedi Shkul", "Bordeaux", "Genoa", "Alexandria"}  # trade nodes / not ports on the map

def main():
    d = json.load(open(PATH, encoding="utf-8"))
    errors, warnings = [], []
    zones = set(d["zones_seen"])

    # 1. no area names among zones
    for a in AREA_NAMES & zones:
        errors.append(f"area listed as sea zone: {a}")

    # 2. every zone reference must be a known zone
    def check_zone(z, where):
        if z not in zones:
            errors.append(f"unknown zone '{z}' in {where}")
    for p in d["ports"]:
        for z in p["zones"]:
            check_zone(z, f"port {p['port']}")
        if p["confidence"] != "open" and not p["zones"]:
            errors.append(f"port {p['port']} has no zone but is not open")
        if p["port"] in NOT_PORTS:
            errors.append(f"'{p['port']}' is not a port (node/area/not port)")
    for b in d["sea_boundaries"]:
        for z in b["zones"]:
            check_zone(z, f"boundary {b['zones']}")
    for n in d["trade_nodes_adjacency"]:
        for z in n["zones"]:
            check_zone(z, f"node {n['node']}")
    for s in d["sea_adjacency"]:
        check_zone(s["a"], "sea_adjacency"); check_zone(s["b"], "sea_adjacency")
    for L in d["letter_links"]:
        check_zone(L["from_zone"], f"letter {L['letter']}")
        if L["to_zone"] != "open":
            check_zone(L["to_zone"], f"letter {L['letter']}")

    # 3. duplicates
    seen = defaultdict(int)
    for p in d["ports"]:
        seen[p["port"]] += 1
    for k, v in seen.items():
        if v > 1:
            errors.append(f"duplicate port {k}")

    # 4. node names must not be ports
    node_names = {n["node"] for n in d["trade_nodes_adjacency"]}
    for p in d["ports"]:
        if p["port"] in node_names:
            warnings.append(f"port and trade node share the name '{p['port']}' (both exist on the map)")

    # 5. build adjacency (boundaries + sea_adjacency + letters)
    nb = defaultdict(set)
    def add(a, b):
        if a in zones and b in zones and a != b:
            nb[a].add(b); nb[b].add(a)
    for b in d["sea_boundaries"]:
        if len(b["zones"]) == 2:
            add(*b["zones"])
    for s in d["sea_adjacency"]:
        add(s["a"], s["b"])
    for L in d["letter_links"]:
        if L["confidence"] != "open" and L["to_zone"] != "open":
            add(L["from_zone"], L["to_zone"])

    nodes = defaultdict(list)
    for n in d["trade_nodes_adjacency"]:
        for z in n["zones"]:
            nodes[z].append(n["node"])
    ports = defaultdict(list)
    for p in d["ports"]:
        for z in p["zones"]:
            ports[z].append(p["port"] + ("" if p["confidence"] == "sure" else "?"))

    summary = {}
    for z in sorted(zones):
        summary[z] = {
            "neighbors": sorted(nb.get(z, [])),
            "trade_nodes": sorted(set(nodes.get(z, []))),
            "ports": sorted(ports.get(z, [])),
        }
    d["sea_summary"] = summary
    c = defaultdict(int)
    for p in d["ports"]:
        c[p["confidence"]] += 1
    d["counts"] = {"ports": len(d["ports"]), "sure": c["sure"], "uncertain": c["uncertain"], "open": c["open"]}

    json.dump(d, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    for z in sorted(zones):
        s = summary[z]
        print(f"{z}\n  соседи: {', '.join(s['neighbors']) or '—'}\n  узлы: {', '.join(s['trade_nodes']) or '—'}\n  порты: {', '.join(s['ports']) or '—'}")
    print("\ncounts:", d["counts"])
    for w in warnings: print("WARN:", w)
    for e in errors: print("ERROR:", e)
    return 1 if errors else 0

if __name__ == "__main__":
    sys.exit(main())
