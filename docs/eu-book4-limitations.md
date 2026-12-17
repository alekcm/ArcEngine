# Book IV integration: remaining limitations

The scenario data retains the printed rules, but the following are not yet fully automated:

- The additional, card-specific criteria below the line on Power Struggle cards are not generally scored automatically; the standard Battleground scoring is applied. PS-2, PS-4, PS-6, PSB-1, PSB-2, PSB-3, PSB-4, PSB-6, and PSB-9 additionally score their printed bonuses and penalties.
- Off-map HRE/Italy NPR Strength is calculated, but off-map military capacity, fleet strength and other special interactions still need implementation. The `hreAdjacentForEvents` and `asianBoardExtra` flags have no dedicated consumers. Event adjacency and extra Asian-board setup therefore need further implementation and verification.
- S4-04's `noRomaCardinal` is not enforced: the source also describes a Roma symbol even when Roma is owned, so that interaction needs clarification before implementation.

Players should apply these printed instructions manually until they are supported by the engine.
