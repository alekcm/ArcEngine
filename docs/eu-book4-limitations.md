# Book IV integration: remaining limitations

The scenario data retains the printed rules, but the following are not yet fully automated:

- Power Struggle PSB-2 does not resolve its trade-node-adjacent Battleground Areas. The additional, card-specific criteria below the line on Power Struggle cards are displayed but not generally scored automatically; the standard Battleground scoring is applied.
- The scenario flags `hreAdjacentForEvents`, `hreItalyOffMap`, and `asianBoardExtra` have no dedicated consumers. Event adjacency, off-map HRE/Italy setup, and extra Asian-board setup therefore need further implementation and verification.
- S4-04's `noRomaCardinal` is not enforced: the source also describes a Roma symbol even when Roma is owned, so that interaction needs clarification before implementation.

Players should apply these printed instructions manually until they are supported by the engine.
