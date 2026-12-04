"""Gulf of Lion full check (all borders, not only the north coast). Uses merged data."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from sea_check import load_merged, verify, build

_, m = load_merged()
errors, _ = verify(m)
S = build(m)
GOL = "GULF OF LION"
fails = list(errors)

def zones_of(name):
    return {z for p in m["ports"] if p["port"] == name for z in p["zones"]}

# ports that must be in GULF OF LION (coast facing the gulf, incl. the boundary ports)
for name in ["Barcelona", "Montpellier", "Provence", "Baleares", "Valencia", "Pisa", "Corsica"]:
    if GOL not in zones_of(name): fails.append(f"{name} must be in GULF OF LION")
# Genova: Ligurian coast facing the gulf, uncertain in data
if GOL not in zones_of("Genova"): fails.append("Genova must be in GULF OF LION")
# ports that must NOT be in GULF OF LION
for name in ["Murcia", "Bizerte"]:
    pass
for name in ["Murcia", "Bizerte"]:
    if GOL in zones_of(name): fails.append(f"{name} must not be in GULF OF LION")
# boundaries
pairs = {frozenset(b["zones"]) for b in m["bounds"] if len(b["zones"]) == 2}
for other in ["WESTERN MEDITERRANEAN", "CENTRAL MEDITERRANEAN"]:  # Pisa-Corsica line is the north/south border
    if frozenset({GOL, other}) not in pairs: fails.append(f"missing boundary GULF OF LION | {other}")
# neighbours in the summary
if set(S[GOL]["neighbors"]) != {"WESTERN MEDITERRANEAN", "CENTRAL MEDITERRANEAN"}:
    fails.append(f"GULF OF LION neighbours {S[GOL]['neighbors']}")
# Genoa touches GoL, WM and CM
if "Genoa" not in S[GOL]["trade_nodes"]: fails.append("Genoa node must touch GULF OF LION")

print("GULF OF LION ports:", S[GOL]["ports"])
print("neighbours:", S[GOL]["neighbors"])
if fails:
    print("FAILURES:"); [print(" -", f) for f in fails]; sys.exit(1)
print("GULF OF LION CHECKS PASSED")
