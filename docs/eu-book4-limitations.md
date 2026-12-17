# Book IV integration: remaining limitations

This file lists unfinished work and open verification, not a history of completed
changes. Automatic handling is not proof that a rule is correct.

## Events

- Every Event ID of the main S4-01–S4-10 decks now has a script, but 46 DD
  cards outside those decks (S4-05 optional Ages II–III, Book IV variants of
  S1–S3, Flavor Packs: 219-1, 220-2, 268B, 270B, 202-3, 232-1/2, 319-x…335-x,
  419-x…435-x, 463B–465B) still run through the legacy text path, which
  interprets only some effects.
- The 135 scripts added in this pass were written from the transcriptions and
  passed an automatic both-options run on a plain table (one legal answer per
  decision), not a line-by-line comparison with the printed cards. Review each
  card, in particular the following approximations in `scriptDdExtra`
  (`EURules.js`):
  - `personalUnion` (269B A) offers married NPRs only, not married Vassals;
  - `partitionSettle` (44A-3) expects Towns marked `partition`, which the
    Town placement of the A option does not yet set, so the "2+ PRs" removal
    does not fire;
  - `jointActivation` (460B B) grants two independent Activations instead of a
    common destination;
  - `iceAgeAid` (34A-4) uses the Event's affected list for "lost Towns";
  - `harvestDraw` (13A-3 B) draws the revealed cards round-robin from ADM,
    DIP, MIL instead of letting the player choose decks;
  - `offerWhitePeace` (352-2) pays 1 Prestige per peace instead of per Tax;
  - `freeCta`/`callToArms` add the Ally to the current Wars without checking
    range or the printed CtA procedure;
  - `nprToDnpr` (21A-3) picks the first free DNPR colour, not the one with the
    most tokens in supply; `townToDnpr` (230-2) names the DNPR after the Town;
  - `relocateUnits` (372B) uses graph distance for "nearest Friendly Area"
    ignoring Sea Zones;
  - `navalAllies` (266B) only sets a flag; PR Allies joining a Naval Battle is
    not implemented;
  - `claimedTowns` (22A-3) converts Provinces one by one through `province`
    steps; the faith comparison uses the Area's faith token.
- Trade grants (`ignorePirates`, `bonusNodes`, `doubleIncome`, `draw`,
  `distantOnly`, `redrawIfNone`) are read by `EURules.tradeSheet` for the
  granted seat only; the secondary-node branch of `EUTrade.sheet` does not
  apply them.
- `rulerHealth`, `govForm`, `moveCapital` and `electorArea` write state
  fields (`illHealth`, `governmentForm`, `capitalTokens`, `extraElectorAreas`)
  whose downstream rules (Ill Health mortality, Government Form effects,
  Capital token limits) need their own review.
- 367B uses the shared Event Area-adjacency model, which needs map-rule review.
- 370B and 461B reuse the existing 455B coalition implementation. Verify its
  declaration, coalition-war representation and existing-war edge cases against
  the printed rules; their secondary effects remain card-specific.
- S4-03 Event-only HRE adjacency is currently consumed by 23A-4 rather than by
  a general Event adjacency mechanism. Other affected Events need review.

## Power Struggles

- PSB-2, PSB-8 and PSB-10 infer node-adjacent coastal Areas from Sea Zones; the
  sources have not established this as direct node-to-Area adjacency. Results
  are provisional. The maps `EU4/Карты/Делюкс 1444.jpg` and `Делюкс 1618.jpg`
  alone do not resolve this interpretation.
- PS-3 cannot calculate the Age threshold in older saves lacking the starting
  Tax Income snapshot.
- Check most/least tie handling, Influence split across Areas, and each card's
  ownership-versus-control distinctions. In particular PS-2, PS-4, PS-5,
  PSB-1 and PSB-6 need tie review; PSB-5 needs absent-Emperor/setup review;
  PSB-7 needs ownership/adjacency review; PSB-9 uses historical holdings to
  identify starting Cores. The exact Realm/Town/Core thresholds in PS-6 also
  need independent review.
- Manual and provisional criteria are exposed as warnings, but there is no
  general-purpose in-game score correction command.

## Scenario geography and Curia

- HRE/Italy off-map Battle MC is provisional: it uses Areas reachable through a
  printed Fleet Strength Sea Zone and treats Base Manpower as one indivisible
  source. Land-only Main Flag adjacency, recruitment, finer capacity allocation,
  board sea topology, fleet blocking, peace terms and infectious faith need a
  verified board graph and rule review. The board image is
  `EU4/Допчик/27131f88-ab46-41f8-8a74-62c77cce7859.webp`.
- Asian Continent Yarkand/Tibet tax, size, faith and some boundaries are
  provisional. Review the replacement board
  `EU4/Допчик/ddaeff23-f6bc-49e7-b6f5-61f65500ee18.webp` and old-save migration.
- Roma Cardinal acquisition and transfer through Papal Alliance are incomplete.
  Control synchronization happens at command boundaries, so effects consulting
  Curia mid-command and intermediate battle/Event transitions need review.

## Verification

`node tools/check.mjs` was run at the end of this pass: types are clean;
1688 tests, 1687 pass. The one failure, `HRE and Italy off-map powers cannot
be subjugated or have their capital occupied`, also fails on the base commit
`ee4cf96` and is unrelated to the Event work; it remains open.

- Three legacy-path tests (`eu-effects`, `eu-events`, `eu-tokens`) were moved
  from 369B/118-1/122-1 (now scripted) to unscripted 433-1/219-1/202-3; the
  legacy behaviour they assert is unchanged.
- Priority 3–4 items of the handoff (S4-05 OR17–OR19 / Imperial Solidarity,
  7-player setups, new Bot schemes and RAID, direct Trade Node/Area adjacency,
  off-map PR recruitment and land adjacency) were not implemented in this pass.
