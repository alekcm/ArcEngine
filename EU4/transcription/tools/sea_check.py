#!/usr/bin/env python3
"""Merge sea-links.json + far-east.json, verify, and write sea-summary.json.

Source files are never rewritten here. Output: EU4/transcription/data/sea-summary.json
Exit 1 on any error. Warnings do not fail.
"""
import json, sys
from collections import defaultdict

BASE = "EU4/transcription/data/sea-links.json"
FAR = "EU4/transcription/data/far-east.json"
OUT = "EU4/transcription/data/sea-summary.json"
AREA_NAMES = {"CORSICA & SARDINIA", "EASTERN AUSTRALIA", "CENTRAL ITALY"}
NOT_PORTS = {"Yedi Shkul", "Bordeaux", "Genoa", "Alexandria"}

def load_merged():
    base = json.load(open(BASE, encoding="utf-8"))
    far = json.load(open(FAR, encoding="utf-8"))
    ports = list(base["ports"])
    for p in far["ports"]:
        ports.append({**p, "crop": "far-east"})
    nodes = list(base["trade_nodes_adjacency"]) + [
        {"node": n["node"], "zones": n["zones"], "confidence": n["confidence"], "note": "far-east"} for n in far["trade_nodes"]]
    bounds = list(base["sea_boundaries"]) + [
        {"zones": b["zones"], "confidence": b["confidence"], "line": "far-east", "note": "far-east"} for b in far["boundaries"]]
    letters = list(base["letter_links"]) + [
        {"letter": L["letter"], "from_zone": L["from_zone"], "to_zone": L["to_zone"], "confidence": L["confidence"]} for L in far["letters"]]
    return base, {"ports": ports, "nodes": nodes, "bounds": bounds, "letters": letters,
                  "zones": set(base["zones_seen"]), "adj": base.get("sea_adjacency", [])}

def verify(m):
    errors, warnings = [], []
    zones = m["zones"]
    for a in AREA_NAMES & zones:
        errors.append(f"area listed as sea zone: {a}")
    def cz(z, where):
        if z not in zones:
            errors.append(f"unknown zone '{z}' in {where}")
    seen = defaultdict(int)
    for p in m["ports"]:
        seen[(p["port"], tuple(sorted(p["zones"])))] += 1
        for z in p["zones"]: cz(z, f"port {p['port']}")
        if p["confidence"] != "open" and not p["zones"]:
            errors.append(f"port {p['port']} has no zone but is not open")
        if p["port"] in NOT_PORTS:
            errors.append(f"'{p['port']}' is not a port")
    for (name, z), n in seen.items():
        if n > 1: errors.append(f"duplicate port {name} {list(z)}")
    names = defaultdict(set)
    for p in m["ports"]: names[p["port"]].update(p["zones"])
    for b in m["bounds"]:
        for z in b["zones"]: cz(z, f"boundary {b['zones']}")
    for n in m["nodes"]:
        for z in n["zones"]: cz(z, f"node {n['node']}")
    for s in m["adj"]:
        cz(s["a"], "sea_adjacency"); cz(s["b"], "sea_adjacency")
    for L in m["letters"]:
        cz(L["from_zone"], f"letter {L['letter']}")
        if L["to_zone"] != "open": cz(L["to_zone"], f"letter {L['letter']}")
    nodes_names = {n["node"] for n in m["nodes"]}
    for name in names:
        if name in nodes_names:
            warnings.append(f"port and trade node share the name '{name}' (both exist)")
    return errors, warnings

def build(m):
    nb = defaultdict(set)
    def add(a, b):
        if a in m["zones"] and b in m["zones"] and a != b:
            nb[a].add(b); nb[b].add(a)
    for b in m["bounds"]:
        if len(b["zones"]) == 2: add(*b["zones"])
    for s in m["adj"]: add(s["a"], s["b"])
    for L in m["letters"]:
        if L["confidence"] != "open" and L["to_zone"] != "open":
            add(L["from_zone"], L["to_zone"])
    nodes = defaultdict(list)
    for n in m["nodes"]:
        for z in n["zones"]: nodes[z].append(n["node"])
    ports = defaultdict(list)
    for p in m["ports"]:
        for z in p["zones"]:
            ports[z].append(p["port"] + ("" if p["confidence"] == "sure" else "?"))
    out = {}
    for z in sorted(m["zones"]):
        out[z] = {"neighbors": sorted(nb.get(z, [])),
                  "trade_nodes": sorted(set(nodes.get(z, []))),
                  "ports": sorted(set(ports.get(z, [])))}
    return out

def main():
    base, m = load_merged()
    errors, warnings = verify(m)
    summary = build(m)
    json.dump({"summary": summary}, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    for z in sorted(summary):
        s = summary[z]
        print(f"{z}: соседи[{', '.join(s['neighbors']) or '—'}] узлы[{', '.join(s['trade_nodes']) or '—'}] порты[{', '.join(s['ports']) or '—'}]")
    for w in warnings: print("WARN:", w)
    for e in errors: print("ERROR:", e)
    return 1 if errors else 0

if __name__ == "__main__":
    sys.exit(main())
