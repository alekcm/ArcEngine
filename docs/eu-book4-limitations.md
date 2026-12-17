# Book IV integration: remaining limitations

The scenario data retains the printed rules, but the following are not yet fully automated:

- All printed Power Struggle criteria now have automatic scoring paths, but some depend on unverified map interpretations or tie handling. Automated coverage is not proof of rules correctness.
- PSB-2, PSB-8 and PSB-10 use coastal Areas of Sea Zones adjacent to each Trade Node as a provisional approximation; the available transcription does not establish direct Area-to-node adjacency. PS-3 in older saves without a starting Tax Income snapshot cannot automatically score its Age threshold.
- Off-map HRE/Italy NPR Strength is calculated, but off-map military capacity, fleet strength and other special interactions still need implementation. The `hreAdjacentForEvents` and `asianBoardExtra` flags have no dedicated consumers. Event adjacency and extra Asian-board setup therefore need further implementation and verification.
- S4-04 now excludes the Roma slot from the opening Curia while Papal States is a PR. The separate scenario wording about a Roma symbol while owning Roma still needs clarification; automatic transfer and restrictions of the Roma Cardinal are not comprehensively implemented across the game.

The face-up-card panel and scoring result expose machine-readable warnings for manual or provisional rules. Manual scoring is not yet a complete in-game workflow: there is no general-purpose score correction command. PSB-2, PSB-8 and PSB-10 still apply approximate node adjacency automatically, so their results must not be treated as verified.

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
| PSB-3 Holy League | Same-faith Alliances; Realm Area thresholds | Automated; faith and relationship edge cases need review. |
| PSB-4 Italian Wars | Curia Controller; Realm Area thresholds | Automated; Curia-disabled scenarios need verification. |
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
separate HRE & Italy and Asian Continent replacement boards are not present.
