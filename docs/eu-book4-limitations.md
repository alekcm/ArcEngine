# Book IV integration: remaining limitations

The scenario data retains the printed rules, but the following are not yet fully automated:

- All printed Power Struggle criteria now have automatic scoring paths, but some depend on unverified map interpretations or tie handling. Automated coverage is not proof of rules correctness.
- PSB-2, PSB-8 and PSB-10 use coastal Areas of Sea Zones adjacent to each Trade Node as a provisional approximation; the available transcription does not establish direct Area-to-node adjacency. PS-3 in older saves without a starting Tax Income snapshot cannot automatically score its Age threshold.
- HRE/Italy off-map NPR Strength and fleet capacity, Alliance cost and restrictions on Subjugate and capital occupation have implementation paths. Off-map Base Manpower has a provisional land-Battle MC source for Areas reachable via a printed Fleet Strength Sea Zone; it observes hostile-Sea blocking and shared per-Turn capacity. It models the off-map manpower as one indivisible source. Land-only adjacency to Main Flags, the precise replacement-board sea topology, and any finer allocation of off-map manpower still need a dedicated board graph and verification. Board boundaries, fleet blocking, peace terms, infectious faith on Main Flags and the full replacement-board interactions also need work. Asian Continent adds scenario-specific Yarkand/Tibet and links; their tax, size, religion and some boundaries remain provisional. Event-only HRE adjacency is consumed by 23A-4, not by a general Event adjacency mechanism; other affected Events still need review. 23A-4 distinguishes owned, controlled Towns from Vassals and occupied or Rebel Towns when determining whether an Area is in the actor’s Realm.
- S4-04 now excludes the Roma slot from the opening Curia while Papal States is a PR. The original `EU_Scenarios_DD-2025-09-22.pdf` (physical page 6) clarifies that the Papal States may have ordinary Cardinals while owning Roma; the ambiguous “Roma symbol” in the TXT transcription was an OCR error. Elsewhere, Roma control changes transfer its Cardinal and remove the controlling Catholic PR’s regular Cardinals; gaining further regular Cardinals while controlling Roma is blocked. Loss of an Alliance now removes an Alliance-based Roma Cardinal, but gaining or transferring that slot by Alliance and all intermediate event/battle transitions still need implementation or independent review.

The face-up-card panel and scoring result expose machine-readable warnings for manual or provisional rules. Manual scoring is not yet a complete in-game workflow: there is no general-purpose score correction command. PSB-2, PSB-8 and PSB-10 still apply approximate node adjacency automatically, so their results must not be treated as verified.

## Event automation gap

Book IV Event automation is **not complete**. Many printed Defying Destiny
A- and B-Events, including 21A-3, 32A-3, 265B and 365B, do not have dedicated
script programs in `tools/eu-event-content.mjs`. Their generated `program` may
be null and the legacy Event path handles only the effects it can interpret;
choices, conditions, targeted effects, and continuation rules must not be
assumed to execute in full. Event 367B now has a dedicated program for the
active player and the other PRs, including Merchant refresh; its Area adjacency
still uses the shared Event adjacency model and needs map-rule review. A
card-by-card comparison against the printed cards and regression coverage is
still required.

The non-Core Event selector and Imperial Intervention eligibility now use the
shared Core predicate, including secondary and acquired Cores, rather than only
the primary printed Core owner. This correction and its regression are untested.

## Verification status

The shared scoring path has regression coverage for occupation of PR and NPR
Provinces, Rebel control, Small and Large Vassal tax, diplomatic scoring without local Towns,
and Defying Destiny's starting pieces and Age thresholds. Those tests do not
prove every card-specific rule correct. In particular, direct node adjacency,
Influence split between Areas, ties, and several card-specific ownership versus
Control distinctions still require independent review against the physical maps
and complete rules. Listed cards with automated criteria should be treated as
implemented, not as fully verified. Legacy saves without an initial Tax snapshot still need separate handling.

## Card-by-card automation inventory

This is an implementation inventory, not a certification against the physical board.
Every card continues to expose its printed criteria in the scoring result.

| Card | Additional criteria | Status / review note |
| --- | --- | --- |
| PS-1 Barbary Pirate Menace | Ports, Merchants, Pirates, Ships | Automated; controlled Ports and adjacent node/ship data are used. |
| PS-2 Imperial Balance | Exclusive Influence; ignore starting Cores | Automated; Influence across several Areas and tie semantics need verification. |
| PS-3 Defying Destiny | Ignore starting Provinces; Age-scaled starting Tax | Automated for games with starting Tax snapshot; old saves may require manual threshold scoring. |
| PS-4 Silk Route | Most Units; Realm Town thresholds | Automated; equal-most tie semantics need verification. |
| PS-5 El Dorado | Heavy Ships and net Treasury comparisons | Automated; tied most/least values currently award neither bonus nor penalty and need source verification. |
| PS-6 Pontic Steppes | Ignore starting Cores; Realm Area thresholds | Automated; Town and Core interpretation needs further review. |
| PSB-1 Balkans | Most Units; Realm Town thresholds | Automated; equal-most tie semantics need verification. |
| PSB-2 Distant Trade | Node exclusivity and Realm thresholds | Provisional: direct node-to-Area adjacency has not been established from the available sources. |
| PSB-3 Holy League | Same-faith Alliances; Realm Area thresholds | Catholic and Counter-Reformed count as the same faith; Sunni and Shia remain distinct. Relationship edge cases need review. |
| PSB-4 Italian Wars | Curia Controller; Realm Area thresholds | Curia bonus is skipped when the scenario disables Curia; untested. |
| PSB-5 Thirty Years' War | Elector faith, Authority, Emperor and Allies | Uses current active Electorates; absent-Emperor and setup edge cases need further verification. |
| PSB-6 Great Northern War | Realm Area thresholds | Automated. |
| PSB-7 The Deluge | Poland's loss and adjacent PR thresholds | Uses owned Provinces rather than Vassals for Realm adjacency, including a shared Area; other ownership edge cases need review. |
| PSB-8 Spanish Succession | Castilian relations / North America; Realm thresholds | Automated; North America node adjacency is provisional. |
| PSB-9 Napoleonic Wars | Starting Core Areas and occupied Capital | Automated; starting Core identification is based on the available historical holdings data. |
| PSB-10 Seven Years' War | Distant node Town and Ship exclusivity | Automated; direct node-to-Area adjacency is not established. |

## Current untested changes

Rules §17.1 explicitly allows negative Prestige. The previously clamped Power
Struggle, scenario, Crusade, Excommunication, bankruptcy and Bot paths now allow
it as well. The Roma Cardinal now counts towards the total, not just tie-breaking,
and Excommunication removes a regular Cardinal even if its owner has Roma.
These changes and the new regression cases have **not been run**, at the user's
request; previously passing checks do not certify them.

The Distant Continents map images (`EU4/Карты/Делюкс 1444.jpg` and
`Делюкс 1618.jpg`) are available in the repository. They show both the Sea Zones
and node circles; they do not by themselves settle whether a coastal Area is
adjacent to every node touching its Sea Zone. In particular, do not treat the
current transitive inference as verified direct node-to-Area adjacency. The
replacement boards are available as `EU4/Допчик/27131f88-ab46-41f8-8a74-62c77cce7859.webp` and `EU4/Допчик/ddaeff23-f6bc-49e7-b6f5-61f65500ee18.webp`. The image confirms the Yarkand–Tibet, Yarkand–Chagatai and Tibet–Chagatai connections. Their complete interpretation and the new 23A-4 Event program require independent review. No tests or checks have been run on these changes.

The current, untested work also fixes restoration of an NPR holding as a Province record rather than a bare name, and recognizes separately recorded Rebel Towns during Battleground control. Roma control synchronization is command-boundary based; a multi-step effect that consults the Curia before the command finishes still needs review.

Legacy S4-03 saves lacking the Asian-board adjacency overlay are upgraded after their original hash is verified; unrelated graph edges are preserved. Religious spread now excludes Distant Areas and unknown, Orthodox and Muslim faiths (including Shia). These changes are untested.
