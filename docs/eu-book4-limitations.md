# Book IV integration: remaining limitations

The scenario data retains the printed rules, but the following are not yet fully automated:

- The additional, card-specific criteria below the line on Power Struggle cards are not generally scored automatically; the standard Battleground scoring is applied. PS-2, PS-3, PS-4, PS-6, PSB-1, PSB-2, PSB-3, PSB-4, PSB-6, and PSB-9 additionally score their printed bonuses and penalties.
- PSB-2 uses coastal Areas of Sea Zones adjacent to each Trade Node as a provisional approximation; the available transcription does not establish direct Area-to-node adjacency. PS-3 in older saves without a starting Tax Income snapshot cannot automatically score its Age threshold.
- Off-map HRE/Italy NPR Strength is calculated, but off-map military capacity, fleet strength and other special interactions still need implementation. The `hreAdjacentForEvents` and `asianBoardExtra` flags have no dedicated consumers. Event adjacency and extra Asian-board setup therefore need further implementation and verification.
- S4-04's `noRomaCardinal` is not enforced: the source also describes a Roma symbol even when Roma is owned, so that interaction needs clarification before implementation.

Players should apply these printed instructions manually until they are supported by the engine.

## Verification status

The shared scoring path has regression coverage for occupation of PR and NPR
Provinces, Rebel control, Vassal tax, diplomatic scoring without local Towns,
and Defying Destiny's starting pieces and Age thresholds. Those tests do not
prove every card-specific rule correct. In particular, direct node adjacency,
Influence split between Areas, ties, and several card-specific ownership versus
Control distinctions still require independent review against the physical maps
and complete rules. Listed cards with automated criteria should be treated as
implemented, not as fully verified. Unsupported card criteria must be resolved
manually rather than inferred from the common score.
