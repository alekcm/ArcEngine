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

- Trade Node ↔ Area adjacency: maritime Nodes still use the Areas with a port on
  a Sea Zone adjacent to the Node (`seas.tradeZones`). Inland Nodes now use a
  table read from the printed deluxe board,
  `EURulesData.TRADE.INLAND_NODE_AREAS` (Areas whose border touches the node
  circle; Maghreb/Aleppo per §02 "all named Areas that share a border with the
  desert"). `EUTrade.nodeAreas()` is the single accessor; it feeds PSB-2/8/10
  (`powerStruggleNodeAreas`), DD RAID (`provincesNearTradeNode`), Trade
  reachability (§12.2) and Event `inlandInfluence`. The table is a visual
  reading of the map — borderline circles (Champagne/Burgundy, Saxony/
  Rhineland, Krakow/Wielkopolska, Kazan/Central Russia) may need a second look.
  Tests: `tests/eu-trade-node-areas.test.mjs`.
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

## Audit: Mercenary Leaders, scenario victory, DD Ideas / Milestones / Government Forms

- Mercenary Leaders (dd-new-rules): Religious-Family match, option A (named PR /
  no Home Areas / Capital in or land-adjacent to a Home Area) and option B
  General/Admiral are enforced (`mercenaryLeaderEligible`, `leaderEligible`
  on choices). Not applied: Note 1 (playing without the Mercenary rules) and
  Note 2 (using any Mercenary Event as a B-Event when building a custom
  scenario deck) — both are table-side deck-construction choices, not engine
  rules; the printed Scenario decks already list which cards they include.
- Scenario victory conditions (S1–S3 books): instant wins (S1-03 Distant 16
  Towns, S1-06 three capitals, S2-03 four Mediterranean objectives, S2-06 /
  S2-07 Mission + Tax Income vs Bots, S4-08 OttomanBot) and the Final-Scoring
  extras (S1-03 Distant table, S1-05 Spain I/II and Netherlands, S2-05
  Protestant/Catholic Areas, S3-06 Baltic, S3-03/S3-08 no Final Scoring) are
  in `scenarioInstantVictory` / `scenarioExtraScore` (`EURules.js`).
  Nothing missing was found in this pass.
- DD Milestones (32): dealt per Age/category like the base sheets when
  `allowDdMilestones`; reward corners (Power/Ducats) are paid. As with the
  base sheets, the printed requirement is not verified by the engine
  (`scoreMilestone` is an honour claim; Bots use the Focus type).
- DD Ideas (9) and Government Forms (3): researchable from the display when
  `allowDdIdeas`; Government Form "max. 1" is enforced. Engine-enforced
  passives (`tests/eu-dd-ideas.test.mjs`): Government Bonds (7 Loans and 10
  Ducats ignored for Corruption while Stability is positive), Grand Army
  (pooled +4 MC source per Recruit; Regular/Mercenary recruits in Allies'
  Areas), Superior Firepower (4 Artillery dice replace the basic 3 when the
  side has Artillery/Ships), Trade Privileges (Vassals count as Owned Key
  Provinces; Light Ships may be built in Vassal Ports), Republic (NPR Allies'
  Capitals count in Trade), Theocracy (Mercenary Leader as Ruler only under
  the Realm's flag; +1 ADM card in 1B with positive Stability), Steppe Horde
  (extra cavalry step; 2 Unrest in 3A at Peace; no War Unrest in 3H),
  Adaptability (`drawCards {extra}` pays 1 ADM for one more card; the hand
  panel offers one button per deck; Change National Focus redraws as many
  cards as it discards), Marcher Lords (on `declareWar` each side entering the War from
  Peace gets 1 Allied Infantry per 2 Vassals, max 4, in its Capital Area from
  the black pool — the card does not print a location). Also: Transcontinental
  Unity's Core status (`missionCoreOwner`: a Distant Province with the
  Realm's Large, unoccupied Town and no DNPR token, bordering by land an Area
  with a starting Core or a Core token — `touchesCore`), Far-Reaching Dynasty
  (`farReachingPartner`: a Distant Realm bordering such a Core by land is a
  Royal Marriage target when the Realm holds 1+ DIP in place of Influence; a
  married partner may then be Subjugated, Diplomatic Power covering the
  Influence the price lacks — `dipPaid` in the log; the other "DIP counts as
  Influence" interactions, e.g. Call to Arms, are not extended). Not
  enforced: Guarantor (optional CB token on NPR wars —
  left to the table because an unused CB costs Prestige in 3A), Republic's
  Phase 1A Ruler swap, the "Instant effect" lines of Transcontinental Unity /
  Guarantor / Trade Privileges / Superior Firepower, and Grand Army's +4 MC as
  a per-Area rather than pooled bonus.
- Base-game Idea passives (not Book IV, but audited alongside). Enforced
  (`tests/eu-idea-passives.test.mjs` and older suites): Absolute Monarchy,
  Cabinet, Cannons, Mercantilism (bots), Revolutionary Regime, Tolerance,
  Scientific Revolution, Quest for the New World, Line Infantry, Military
  Drill, Noble Knights, Tercios/Janissaries, and now Bureaucracy (Phase 4B
  +2 +1/10 Base Tax), Church Attendance Duty (−1 ADM on Increase Stability —
  the same helper `stabilityIncreaseCost` now also applies the §19.2 Papal
  Controller and §15 Orthodox discounts, which the basic Action had ignored),
  National Bank (8/9 Ducat Loans; the "fewer Interest from Events / none
  from Gold cards" line is not enforced), Mass Conscription (6 per Power; no
  Serfdom research), Serfdom (`refreshManpower {unrestTowns}` — Unrest
  instead of Power, 4 per Unrest; the Army panel's refresh button picks the
  calm Towns in mat order; the 3G extra Unrest per Rebel Town is not
  enforced), Colonization Policy (−1 cost), Inquisition (−1 ADM/−1 Ducat on
  Convert Area; not on the *Man of the Church* card), Pride and Glory (1 Claim
  per DIP; `fabricateClaims` also accepts a Main Map Area facing a Sea Zone
  where the Realm has strictly the most Ships among the PRs), Shrewd Trade Practices
  (4 Trade Cards), Glorious Arms (+2 Prestige), Constitutional Monarchy (3A:
  +1 DIP at Peace, +1 Stability when all adjacent Opponents are at Peace),
  Free Trade (third Merchant into the supply on Research; lost when
  Mercantilism is researched — `ideaResearched` hook shared by the Action and
  the Event path), Mass Conscription discarding Serfdom.
  Also enforced: Deus Vult's Mercenary discount (−1 Ducat while at War with a
  Realm of another faith) and its permanent Holy War CB (`deusVultCasus`:
  `declareWar`/`warOnNpr` against a Realm of another faith — fellow Christians
  excepted for a Christian PR — or an adjacent Distant Realm count as having
  a CB, so no Stability is lost; Event CB checks read it too), Efficient
  Spies (Spy Network −1 DIP) and Inquisition's Man of the Church discount —
  both priced in `relationCardFace`, the one price the panel and the rule
  share. "Instant effect" lines applied on Research by `ideaInstantEffect`
  (both the Action and the Event path; rules/08 "bonus gained instantly upon
  Researching"): Church Attendance Duty (optional Unrest removal, asked),
  Colonization Policy (+2 Colonists), Inquisition (+1 Cardinal if Catholic),
  National Bank (half the Interest tokens removed, rounded in the player's
  favour), Mass Conscription (all Manpower refreshed, 2 Unrest asked, −1
  Stability unless Revolutionary Regime), Serfdom (+1 Manpower per fully Owned
  Area, max 4), Defensive Mentality / Glorious Arms (2 MIL cards), Efficient
  Spies (a Spy Network from the DIP discards, kept paid), Constitutional
  Monarchy (optional 3 DIP → 1 Stability, asked), Absolute Monarchy (−1
  Stability, 2 Power of a chosen type, then an optional Display Card from any
  deck's discards — `displayFromDiscard`, with the usual replace-when-full
  question).
  Note: Event 34A-2 (Divine Right) now costs 2 Stability in total for option
  A, the Event's own 1 plus the Idea's instant 1.
  Also enforced: Benign Diplomas (`influence` allows 3 per Area per Action,
  `bonus: area` places the free cube when 3+ are paid at once, and the
  turn-start reach adds the Areas washed by a Sea Zone holding one of the
  Realm's Ships), Trade Companies (`tradeReachable`: for a node on a Distant
  Continent a non-Hostile Distant Sea Zone faced by one of the Realm's Ports
  or Colonies counts as held without a Ship), Defensive Mentality (on
  `siege` the owner rolls an Artillery Die per besieged Province; an
  Artillery face costs the besieger a Casualty and, when the owner has 1 MIL,
  it is paid automatically and the whole Siege fails — the besieger's Power is
  still spent; the log carries `defensive`/`failed`), Industrial Revolution
  (when the last seat passes, each holder is asked once per Round — a free
  Trade Action with any Merchant and cards from the top of the discard pile,
  a free Small→Large development, or nothing — before Phase 3 begins; bots
  are skipped). Approximation: Defensive Mentality's "may pay 1 MIL" is not
  asked of the owner. Further instant lines applied by `ideaInstantEffect`:
  Free Trade (a free Trade Action), Trade Privileges (one exhausted Merchant
  refreshed, then a free Trade Action), Superior Firepower (an optional
  Recruit of up to 4 Artillery at half cost — the card's own grant, so the
  Cannons gate is waived for it), Guarantor (1 Influence anywhere, asked),
  Transcontinental Unity (a Small Distant Town developed, asked). Scientific
  Revolution's Research discount (`researchCost`, −1; the panel shows the
  discounted price) and its Minor Action `swapIdea {idea, replacement}` (1
  ADM; an unpicked display Idea for another of the same deck that is neither
  on display nor researched and whose Age has come; no Turn spent; the Ideas
  panel shows a pick-and-swap control under each unpicked slot). The card text
  is shown to the player.

## Verification

Final run of this pass (types via `tsc -p tsconfig.json`, every
`tests/*.test.mjs` file run one by one with `node --test`): types are clean;
99 test files, 1758 tests, all pass. The earlier failure `HRE and Italy off-map
powers cannot be subjugated or have their capital occupied` is fixed:
`peaceTermReason` now refuses Full Annexation of an off-map Realm (its Main
Flag cannot be Sieged, HRE/Italy p. 11).

- Three legacy-path tests (`eu-effects`, `eu-events`, `eu-tokens`) were moved
  from 369B/118-1/122-1 (now scripted) to unscripted 433-1/219-1/202-3; the
  legacy behaviour they assert is unchanged.
- S4-05 Optional Rules 17–19 are now executed by the engine
  (`optionalRule(state, code)` reads `scenario.rules.optionalRules`; tests in
  `tests/eu-s4-05-optional-rules.test.mjs`), with these approximations:
  - OR17 "NPR Alliances": an Event Alliance between two NPRs (an NPR `who`
    with a `relation`/`alliance` gain and an NPR target) calls `mergeNprs()`:
    the weaker Realm's Provinces are mapped onto the stronger via `dnprLand`,
    the DNPR colour is the stronger existing DNPR's, else the first free one.
    Alliances/Wars/Truces/CBs naming the absorbed Realm are renamed. Event
    text that allies two NPRs by name through other ops (e.g. `relationCommit`
    from a PR) does not merge.
  - OR18 "Imperial Solidarity": (a) an NPR Emperor adds a `imperial-solidarity`
    faction of 2 × IA Units to a Land Battle where an HRE Member NPR defends
    against a PR whose Capital is outside the HRE, and IA extra Units when it
    defends itself against an HRE-Capital PR; a won solidarity Battle gives
    IA +1 (`battle.solidarityAuthority`); NPR invasions (`nprInvasion`) add IA
    Units. (b) `warOnNpr` on an HRE Member NPR also declares on up to 2 other
    Member NPRs of the same Capital Area against which the PR holds a CB token
    or a Claim in that Area (treated as the "Guarantee"), logged as
    `solidarity`. (c) At the start of Phase 2 (`imperialSolidarityPhase2`) a PR
    holding 3+ non-Core Provinces in an HRE Area without a Claim there is at
    War with the NPR Emperor (or gets a CB from a PR Emperor). (d) Fully
    Annexing an HRE Member costs the Victor 1 Influence in HRE Areas per Tax
    gained (`detail.solidarityInfluence`). Influence to lose is taken from the
    highest HRE Areas, not chosen by the player. The DD "Guarantee" marker is
    modelled as a Claim on the Area.
  - OR19 "Advanced Imperial Elections": `queueAdvancedElection()` fires once
    per trigger per Round for an NPR/Bot Emperor: Wien not Controlled by
    ›Austria at the start of Phase 3, IA ≤ 1, or no NPR Capital left in
    Westphalia/Rhineland. Electors (`advancedElectors`) are controlled by a PR
    Capital, else by the only PR with a Vassal in an Area without NPR Capital,
    else by most Influence (ties abstain). Humans vote through a `choice`
    question, Bots back themselves or the most influential eligible PR; a tie
    keeps the Emperor; the winner takes the title and IA (+1 if below the
    Election floor) and may add an Elector Area (`electorArea`) while ≤ 5
    exist (must while ≤ 3). The NPR Emperor die (§18.8) is unchanged.
- Printed Scenario variants (every "N-Player Variant", "Variant with N Bots",
  "No Bots", "Shorter"/"One and Three Age", "Alternative Events", "Flavor
  Pack", DD p. 23 "7-Player Variants", map variants) are transcribed in
  `tools/eu-scenario-variants.mjs` → `scenarios.json` `variants[]` and
  switched on in the lobby with `setVariants {ids}` (`state.opts.variants`;
  `setSeventh` remains as the older shape and sets the same list).
  `EURules.scenarioOf()` returns the page with the chosen variants applied
  (cached per choice): Realms removed/added/replaced at their printed place in
  the Turn order (`order`, `after`, `last`, an explicit new order for S2-02 6p),
  required Bots, Cardinals (`openingCuria`, incl. the Roma slot for S3-01 w/
  ›Papal States), composed Mission decks and underlined starting Missions, the
  per-Age Event lines (add / remove / "→" swaps / "A- and B-Events instead"),
  DNPR additions/removals (`forced` entries survive the host's DNPR pick),
  Areas/Seas/Trade cards brought into play, `rounds` for Shorter/Longer games
  (the page's "(optional)" Age deck is kept as `optionalEventDecks` and dealt by
  "Three Age"), `noPlusOneEvent` (display = number of PRs), `twoPlayers`
  (§20.2 by rule) and rule overrides. `EUState.MAX_SEATS` is 7. Tests:
  `tests/eu-scenario-variants.test.mjs`, `tests/eu-seven-player.test.mjs`.
  Executable since this pass: the Flavor Pack 1 (Britannia) and 2 (HRE) cards
  are transcribed (`cards/fp1-events-britannia.md`, `cards/fp2-events-hre.md`)
  and scripted (`tools/eu-event-content.mjs`), so every "Flavor Pack" swap
  deals its cards (`tests/eu-fp-events.test.mjs`); expansion cards (`/dd-`,
  `/fpN-`) never enter the base-game deck. S4-04 "Even Faster" sets
  `rules.eventActions: 1` and the starred decks; S4-05 "Imperial Favors" sets
  `rules.imperialFavors` and runs the S3-04 token rules: `changeFocus {favor}`
  (most Elector Influence, 1 DIP, Supply of 6, a green DNPR Expansion per
  token), a token for accepting a CtA from ›Austria / an HRE member, a battle
  `ruleChoice` to add IA×2 Allied Units, `nprEmperor {favorSeat, favorDelta}`
  for the host's die, and Phase 5 B1 keeping the ›Austrian DNPR Alliance
  (`tests/eu-variant-rules.test.mjs`). S2-06/S2-07 "More Bots" and S3-06
  "Solo with Two Bots" were already run by `scenarioBotReplacementSteps` /
  `soloBotReplacement`; their records are no longer `manual`.
  The 1618 Setup Cards 001-2 … 018-2 (sheet `EU4/cards/setup-cards-1618-sheet.png`,
  transcriptions `EU4/transcription/cards/setup-1618-*.md`) are now dealt by
  `EUPlayers.mat` (Rulers with Battle Dice / Ill Health / Regent restrictions,
  printed Emperor Authority, distant Vassals, Interregnum DoW rules), so no
  variant is `manual` any more: the Team variants (S1-05 ›England+›Spain II;
  S2-03 three Teams from Age III on the 1618 side — `startYear`/`startAge`,
  Team instant win `objectivesTeam`, `tradeAllInPlay`, printed Curia order,
  ›Venice's 3 Galleys `extraUnits`), S3-06 1618-Start (`startWithRulerPower`
  + 3 of choice, ›Sweden 15 Ducats and +2 Manpower, ›Russia at War with the
  Commonwealth, NPR Emperor +1 IA, no Missions/Curia, N&C Asia closed,
  Milestone removals, `noResearchPrestige`, `noFinalScoring`) and the HRE &
  Italy / Asian Continent map variants (`board` / `closeRegions` replace or
  narrow the page's off-limits lists in `applyVariants`; `EUGeography.scenarioRules`
  reads the variant-applied page). S3-06 1618-Start now runs OR9 "Aggressive
  DNPRs" (`dnprCandidates` offers PR Provinces, `secondaryDNPR` removes the
  Area's Core token, declares the War — unless a Truce/Alliance/War already
  restricts it — places `NPR.AGGRESSIVE_DNPR_UNITS` and queues `phaseBattle`),
  363B option B (`rules.eventOptions`) and ›Ottomans' printed NPR Strength 36
  (`state.nprStrengthOffset`, fixed at the start and carried along as the
  land changes). Off-map PRs on the HRE & Italy board stand in unnamed
  `<REALM> MAIN FLAG` Areas (`rules.offMapFlags`, DD p. 17): Recruiting in the
  Flag Area and in Areas adjacent to it, the Flag Area's Fleet as the Port,
  other Realms barred from the Flag Area, Full Annexation refused; the ›Danish
  Ship move (`rules.shipMoves`) and the Szepes token (`rules.manpowerTokens`,
  read as DD's +1 Manpower token since the printed icon is not in the
  transcription) are applied. Team Play: an Event that names a Team's Realm
  (by name in its script, or its own card) opens with a choice for the Team
  member first in Turn order (Scenarios II p. 1: "the first Team member due to
  make a choice will make the choice for both") naming who receives the
  effect; `scriptRealm` then resolves that name to the pick, except Ruler ops
  (S2-01: "the historical Rulers of ›Castile/›Spain Events always go to
  ›Spain I"). The S2-01 clause "if only one of them can pay a cost or be hit
  by a bad effect … it must be applied to that Team member" is enforced
  first: `teamMemberAffected` reads the steps addressed to the Team's name
  (`pay` costs via `scriptCanPay`; negative `gain` — Ducats always hit through
  a forced Loan, a Power/Stability at its floor cannot; casualties/unrest/
  claim/alliance losses against what the member has), and when exactly one
  member qualifies the effect goes there with no question. Bots resolving a DNPR Expansion take an
  NPR Province: that is the printed Auto-resolution (§16b "Annex an adjacent
  NPR Province"); OR9's PR target is "may select" for a resolving player.
  Approximations: an added Realm is dealt its printed Setup Card (S3-02
  AustriaBot's "Towns on all Core Provinces, 4 Units" is not special-cased);
  Eastern Europe / America boards named by a variant stay as the base page has
  them; "+1 Manpower" token instructions (S1-06 3 Bots, S4-06 4p) are notes;
  colours of added Realms are informational. Printed anomalies kept as
  printed: S4-02 Bots variant repeats 108-1/208-1/308-1/408-1 in the second
  halves; S4-03 5p lists 229-1 without 229-2.
- DD p. 24 "New Bot Realms": `bots.json ddBots` now carries each row
  correctly (realms, setup cards, Manpower, four removals per Age);
  `EUBot.ddBot(realm)`/`deckFor` use them (GermanyBot for ›Bavaria/›Saxony,
  ItalyBot, HordeBot, BarbaryBot, NorwayBot, ScotlandBot, PersiaBot,
  TeutonicBot), a Bot gets the printed +1 Manpower at setup. Commands `botRaid`
  (HordeBot/BarbaryBot: d6 → Node, foreign Merchants Exhausted, a Battleground
  Province per affected PR, +2 Prestige) and `botCleanseHeresy` (TeutonicBot:
  +1 Manpower, shield = Claim on an adjacent Area of another faith, else one
  Small Town → Large) exist. The printed Military/Diplomatic flowcharts of
  these eight Bots are transcribed (`boards/bot-targeting-dd-*.md`, 29 bots in
  `targeting.json`); `EUBotTarget.chart(realm)` finds a DD chart through the
  Bot's Realm list, and RAID / CLEANSE HERESY are played when the Military
  chart's die lands on its printed "6 → RAID*" / "6 → *CLEANSE HERESY" face
  (the special-Action fallback without a chart is kept). DD node shapes read
  by `EUBotTarget.parse`: "Realm in Bot's/own Capital Area" (another Realm with
  land in the Bot's Capital Area), "NPR in [Area]" / "1-Tax NPR in [Area]"
  (an NPR of the Area, lowest Base Tax ≤ cap first), "NPR adjacent (by land)
  to [Province]" (an NPR touching that Province's Area — the "by land" part is
  not distinguished from sea adjacency), ">Castile/Spain"-style double names
  (the first the boards know), ">Mantova" → Mantua. Chart names the boards
  have no Realm for (">Dalmatia", ">Muscovy/Russia" when neither is seated or
  an NPR) fall to the printed Invalid-Target repair walk. ScotlandBot prints two
  two-way arcs (København↔Stockholm, Aragon↔Portugal): one direction each is
  transcribed so the chart stays a tree. "Province adjacent to the Trade Node" is read
  as a Town/Vassal in an Area adjacent to the Node (printed inland table or, for
  maritime Nodes, an Area facing one of the node's Sea Zones); the Province is
  the first unmarked one on the mat. HordeBot-as-›Crimea setup extras (Merchant
  in Astrakhan, 2 Units, +1 Manpower token, 3 printed icons) are not applied.
  Tests: `tests/eu-dd-bots.test.mjs`.
- Remaining Priority 3–4 items (off-map PR recruitment and land adjacency)
  were not implemented in this pass.
