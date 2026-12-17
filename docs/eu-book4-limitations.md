# Book IV integration: remaining limitations

This file lists unfinished work and open verification, not a history of completed
changes. Automatic handling is not proof that a rule is correct.

## Events

- Every Event ID of the main S4-01–S4-10 decks has a script, and the 46 DD
  cards outside those decks (S4-05 optional Ages II–III, Book IV variants of
  S1–S3, Flavor Packs) are scripted too (`tools/eu-event-content.mjs`, section
  "Defying Destiny cards outside the main S4 decks"). Only 14 legacy base-game
  "all players choose" cards (151B, 152B, 153B, 159B, 21A-2, 254B, 33A-2,
  34A-2, 351B, 354B, 43A-1, 44A-1, 451B, 454B) still use the older program
  kind. Approximations in the 46 new scripts:
  - 270B B "free *Influence* Action placing 2 Influence" is a free placement of
    2 Influence in Areas adjacent to the actor (no Influence-action command);
  - 328-2 A: the 4 extra Artillery dice apply to the first Round and the
    attacker rolls 2 fewer base dice afterwards (`firstRoundDice` /
    `laterDicePenalty` on the Battle);
  - 327-1 A `borrowMerchant` swaps the Merchant exhausted by the granted Trade
    Action for an unexhausted Merchant of a chosen human Opponent (Trade Power
    stays the actor's); Bot Merchants are not offered;
  - 419-1 A `seizeEmperorship` compares Influence in Elector Areas (ties keep
    the Emperor) and transfers the Imperial Authority and gray cubes directly,
    outside the printed election procedure;
  - 423-2 A counts the actor's "non-Core Provinces on the Main Map" through the
    `townToVassal` selector; when the Realm owns fewer than 5 such Towns, all
    of them are replaced;
  - 435-2 reads †-marked Sea Zones from the printed `marker` of the zone (the
    earlier `daggerSea` filter read a missing `dagger` field and matched none);
  - 463B/464B/323-2 create `dnpr-rhine`, `dnpr-qing`, `dnpr-dzungar` with the
    first free colour (463B) and record the underlined Province as the DNPR
    Capital (`state.dnprCapital`); the DNPR has no printed Base Tax record;
  - 219-1 A, 232-2 B, 320-2 B "reject"/"discard the Ruler from the game" use
    the `reject` step; Rulers of Realms absent from the table are skipped.
- The 135 scripts added for the main decks were checked against the text
  transcriptions (one mismatch fixed: 130-1 A claims ISFAHAN). Remaining
  approximations in `scriptDdExtra` (`EURules.js`):
  - `relocateUnits` (372B) measures "nearest Friendly Area" by Land adjacency
    (own or Allied Areas; ties are the owner's pick), not by Sea movement;
  - `claimedTowns` (22A-3) converts Provinces one by one through `province`
    steps; the faith comparison uses the Area's faith token;
  - `navalJoin` (266B B) lets PR Allies at War with the other side sail one
    place's whole Fleet in along a §9b route; partial Fleets are not offered;
  - `jointActivation` (460B B) fixes the Ally's destination to the actor's
    space; "within range" is the normal Activation range of each Fleet/Army;
  - `nprToDnpr` (21A-3): one colour per DNPR in play, so every unused colour
    counts as "most available tokens" and the actor picks among them.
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
