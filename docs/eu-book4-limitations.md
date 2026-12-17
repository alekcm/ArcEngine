# Book IV integration: remaining limitations

The scenario data retains the printed rules, but the following are not yet fully automated:

- The additional, card-specific criteria below the line on Power Struggle cards are not generally scored automatically; the standard Battleground scoring is applied. PS-2, PS-3, PS-4, PS-6, PSB-1, PSB-2, PSB-3, PSB-4, PSB-6, and PSB-9 additionally score their printed bonuses and penalties.
- PSB-2 uses coastal Areas of Sea Zones adjacent to each Trade Node as a provisional approximation; the available transcription does not establish direct Area-to-node adjacency. PS-3 in older saves without a starting Tax Income snapshot cannot automatically score its Age threshold.
- Off-map HRE/Italy NPR Strength is calculated, but off-map military capacity, fleet strength and other special interactions still need implementation. The `hreAdjacentForEvents` and `asianBoardExtra` flags have no dedicated consumers. Event adjacency and extra Asian-board setup therefore need further implementation and verification.
- S4-04's `noRomaCardinal` is not enforced: the source also describes a Roma symbol even when Roma is owned, so that interaction needs clarification before implementation.

The face-up-card panel and scoring result expose machine-readable warnings for manual or provisional rules. Manual scoring is not yet a complete in-game workflow: there is no general-purpose score correction command. PSB-2 still applies its approximate Areas and scores automatically, so its results must not be treated as verified.

## Verification status

The shared scoring path has regression coverage for occupation of PR and NPR
Provinces, Rebel control, Small and Large Vassal tax, diplomatic scoring without local Towns,
and Defying Destiny's starting pieces and Age thresholds. Those tests do not
prove every card-specific rule correct. In particular, direct node adjacency,
Influence split between Areas, ties, and several card-specific ownership versus
Control distinctions still require independent review against the physical maps
and complete rules. Listed cards with automated criteria should be treated as
implemented, not as fully verified. Unsupported card criteria must be resolved
manually rather than inferred from the common score.

## Card-by-card automation inventory

This is an implementation inventory, not a certification against the physical board.
Every card continues to expose its printed criteria in the scoring result.

| Card | Additional criteria | Status / review note |
| --- | --- | --- |
| PS-1 Barbary Pirate Menace | Ports, Merchants, Pirates, Ships | Manual; sea-zone scoring differs from the standard land-Area score. |
| PS-2 Imperial Balance | Exclusive Influence; ignore starting Cores | Automated; Influence across several Areas and tie semantics need verification. |
| PS-3 Defying Destiny | Ignore starting Provinces; Age-scaled starting Tax | Automated for games with starting Tax snapshot; old saves may require manual threshold scoring. |
| PS-4 Silk Route | Most Units; Realm Town thresholds | Automated; equal-most tie semantics need verification. |
| PS-5 El Dorado | Heavy Ships and net Treasury comparisons | Manual. |
| PS-6 Pontic Steppes | Ignore starting Cores; Realm Area thresholds | Automated; Town and Core interpretation needs further review. |
| PSB-1 Balkans | Most Units; Realm Town thresholds | Automated; equal-most tie semantics need verification. |
| PSB-2 Distant Trade | Node exclusivity and Realm thresholds | Provisional: direct node-to-Area adjacency has not been established from the available sources. |
| PSB-3 Holy League | Same-faith Alliances; Realm Area thresholds | Automated; faith and relationship edge cases need review. |
| PSB-4 Italian Wars | Curia Controller; Realm Area thresholds | Automated; Curia-disabled scenarios need verification. |
| PSB-5 Thirty Years' War | Elector faith, Authority, Emperor and Allies | Manual. |
| PSB-6 Great Northern War | Realm Area thresholds | Automated. |
| PSB-7 The Deluge | Poland's loss and adjacent PR thresholds | Manual. |
| PSB-8 Spanish Succession | Castilian relations / North America; Realm thresholds | Manual. |
| PSB-9 Napoleonic Wars | Starting Core Areas and occupied Capital | Automated; starting Core identification is based on the available historical holdings data. |
| PSB-10 Seven Years' War | Distant node Town and Ship exclusivity | Manual; direct node-to-Area adjacency is not established. |
