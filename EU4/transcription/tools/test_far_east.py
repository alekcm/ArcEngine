"""Far East acceptance checks against counts and letters given by the user.
A failing check is reported explicitly, not hidden."""
import json, sys

PATH = "EU4/transcription/data/sea-links.json"
EXPECTED_PORTS = {"EAST INDIES": 12, "SEA OF JAPAN": 7}          # user-stated counts
EXPECTED_LETTERS = {"EAST INDIES": {"E", "H"}, "SEA OF JAPAN": {"F", "G"}, "GREAT AUSTRALIAN BIGHT": {"I"}}

d = json.load(open(PATH, encoding="utf-8"))
ports_by_zone = {}
for p in d["ports"]:
    for z in p["zones"]:
        ports_by_zone.setdefault(z, []).append(p["port"])
open_ports = [p["port"] for p in d["ports"] if p["confidence"] == "open"]

failures = []
for zone, want in EXPECTED_PORTS.items():
    got = sorted(set(ports_by_zone.get(zone, [])))
    print(f"{zone}: {len(got)} of {want} ports -> {', '.join(got)}")
    if len(got) != want:
        failures.append(f"{zone}: {len(got)} ports, expected {want}. Open ports without a zone: {', '.join(open_ports)}")

for zone, want in EXPECTED_LETTERS.items():
    have = set()
    for L in d["letter_links"]:
        if L["from_zone"] == zone: have.add(L["letter"])
        if L["to_zone"] == zone: have.add(L["letter"])
    missing = want - have
    print(f"{zone}: letters {sorted(have)} (need {sorted(want)})")
    if missing:
        failures.append(f"{zone}: missing letters {sorted(missing)}")

if failures:
    print("\nFAILURES:")
    for f in failures: print(" -", f)
    sys.exit(1)
print("\nFAR EAST CHECKS PASSED")
