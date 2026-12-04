"""Far East acceptance checks. Uses the same merged data as sea_check.py.
Failures are printed, not hidden. Exit 1 if any check fails."""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from sea_check import load_merged, verify, build

EXPECTED_PORTS = {"EAST INDIES": 12, "SEA OF JAPAN": 7}
EXPECTED_LETTERS = {"EAST INDIES": {"E", "H"}, "SEA OF JAPAN": {"F", "G"}, "GREAT AUSTRALIAN BIGHT": {"I"}}
EXPECTED_BOTH = {"Philippines": {"EAST INDIES", "SEA OF JAPAN"}}
EXPECTED_ONE = {"Canton": {"SEA OF JAPAN"}, "Hangzhou": {"SEA OF JAPAN"}}

_, m = load_merged()
errors, _ = verify(m)
summary = build(m)
failures = list(errors)

for zone, want in EXPECTED_PORTS.items():
    got = sorted(set(p.rstrip("?") for p in summary[zone]["ports"]))
    print(f"{zone}: {len(got)} of {want}: {', '.join(got)}")
    if len(got) != want:
        failures.append(f"{zone}: {len(got)} ports, expected {want}")

for name, want in EXPECTED_BOTH.items():
    have = {z for p in m["ports"] if p["port"] == name for z in p["zones"]}
    if have != want: failures.append(f"{name}: zones {sorted(have)}, expected {sorted(want)}")
for name, want in EXPECTED_ONE.items():
    have = {z for p in m["ports"] if p["port"] == name for z in p["zones"]}
    if have != want: failures.append(f"{name}: zones {sorted(have)}, expected {sorted(want)}")

for zone, want in EXPECTED_LETTERS.items():
    have = {L["letter"] for L in m["letters"] if zone in (L["from_zone"], L["to_zone"])}
    print(f"{zone}: letters {sorted(have)}")
    if want - have: failures.append(f"{zone}: missing letters {sorted(want - have)}")

if failures:
    print("\nFAILURES:")
    for f in failures: print(" -", f)
    sys.exit(1)
print("\nFAR EAST CHECKS PASSED")
