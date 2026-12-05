import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
import sea_check  # noqa: F401  (runs main only under __main__)

d = json.load(open("EU4/transcription/data/sea-links.json", encoding="utf-8"))
P = {p["port"]: p for p in d["ports"]}
S = d["sea_summary"]

def ok(cond, msg):
    if not cond:
        raise SystemExit("FAIL: " + msg)
    print("ok:", msg)

ok("Yedi Shkul" not in P, "Yedi Shkul is not a port")
ok(P["Azov"]["zones"] == ["BLACK SEA"], "Azov belongs to BLACK SEA only")
ok(set(P["Constantinopel"]["zones"]) == {"BLACK SEA", "AEGEAN SEA"}, "Constantinopel belongs to two seas")
for name in ["Menteşe", "Morea", "Creta", "Rhodes"]:
    ok(set(P[name]["zones"]) == {"AEGEAN SEA", "EASTERN MEDITERRANEAN"}, f"{name} is on the Aegean / Eastern Med border")
ok("EASTERN MEDITERRANEAN" in S["AEGEAN SEA"]["neighbors"], "AEGEAN SEA neighbors EASTERN MEDITERRANEAN")
ok("BLACK SEA" in S["AEGEAN SEA"]["neighbors"], "AEGEAN SEA neighbors BLACK SEA")
ok("Alexandria" in S["AEGEAN SEA"]["trade_nodes"], "Alexandria node touches AEGEAN SEA")
ok("Black Sea" in S["AEGEAN SEA"]["trade_nodes"], "Black Sea node touches AEGEAN SEA")
ok("SEA OF JAPAN" in S["EAST INDIES"]["neighbors"], "EAST INDIES neighbors SEA OF JAPAN")
ok("China & Japan" in S["EAST INDIES"]["trade_nodes"] and "China & Japan" in S["SEA OF JAPAN"]["trade_nodes"], "China & Japan node touches EAST INDIES and SEA OF JAPAN")
ok(not any("unnamed" in z.lower() or "безымян" in z.lower() for z in S), "no unnamed water zone")
ok("SOUTHEASTERN ATLANTIC" not in S["CARIBBEAN SEA"]["neighbors"], "letter C (open) does not link CARIBBEAN SEA to SOUTHEASTERN ATLANTIC")
ok("CORSICA & SARDINIA" not in S, "CORSICA & SARDINIA is not a sea zone")
ok("DOGGERBANK" in S, "DOGGERBANK is a zone")
ok(set(S["GULF OF LION"]["trade_nodes"]) == {"Genoa"}, "Genoa node is listed under GULF OF LION")
print("ALL CHECKS PASSED")
