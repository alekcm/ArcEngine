# Europa Universalis: atlas presentation

## Direction

The reference is the `nemesis` branch at
`43a77dd44b9c9de642f2afbe5929443889780b3f`: a board-led composition, tangible pieces,
recognisable card faces and contextual controls rather than a screen of forms.
Its science-fiction palette and game logic are not copied into Europa Universalis.

The EU client uses:

- A north-up relief atlas with cities, mountain borders, coastlines and five
  distant-board insets. Land selects an **Area**; a city medallion selects a
  **Province**. Political and terrain modes preserve this distinction.
- Original infantry/fleet models on faction bases, with screen-space strength
  standards. Selection and movement destinations remain readable when zooming.
- A heraldic **S2-01** campaign lobby, resource rail, phase track, clockwise realm
  roster, province search and a contextual event/map/journal drawer.
- Illustrated action cards, paid/unpaid states and a keyboard-accessible native
  card dialog. Unsupported illustrations use a neutral face, not a different card.
- Phase-specific commands, host-controlled bot steps, cleanup discard and visible
  connection loss. A single-player campaign uses the same server as a network game.

The renderer consumes `EUView`. `EURules`, state schemas, authoritative ownership,
movement rules and the game server are unchanged. The view additionally exposes
public scenario metadata (closed Areas, first player and starting year). The client
sends existing intents and waits for the corresponding authoritative snapshots;
it does not manufacture a starting state or resolve rules locally.

## Board audit: Areas, towns and relief

References checked for the refinement:

- `EU4/Карты/Делюкс 1444.jpg` — the original western/eastern/distant boards.
- `EU4/Карты/S2-01.PNG` — the scenario's board, including shaded-out regions.
- `EU4/review/areas.md` and `EU4/transcription/data/geography.json` — named cities,
  Area membership, capitals and the board's typed border graph.
- `EU4/transcription/rules/02-map-board.md` — white Area borders, mountain symbols,
  city locations within Areas, underlined capitals and small-cap Area names.

### Visual hierarchy

There are **159 displayed Areas and 377 city anchors**. The generator dissolves
its internal cells into one surface per Area. Internal city edges are not drawn,
including between cities belonging to different realms. Hover, selection and
march outlines also use Area boundaries, not province-cell boundaries. Occupation
marks encircle the affected town only.

Cities have individually pickable, ownership-coloured medallions and little
buildings. Close pairs such as Berlin/Potsdam and Venezia/Treviso use smaller pads,
not shifted coordinates. City medallions are Babylon instances grouped by enamel;
static rims and buildings are merged. Capitals have underlined labels; Area names
are uppercase, placed inside their own Area and away from the cities. Clicking
land opens the Area's list of towns and owners; clicking a town opens its details.

An Area can contain several owners. Its uniform wash blends its cities' colours;
**the city medallion and inspector, not the whole Area wash, identify ownership**.
Terrain mode keeps these owner markers. NPR ownership resolves the public `npr`
sentinel to the actual realm.

### Placement corrections

| Anchor | Reviewed display longitude / latitude |
| --- | --- |
| Wessex | −3.20 / 50.70 |
| Lancashire | −2.72 / 53.76 |
| Savoie | 5.92 / 45.56 |
| Kyzyl-Yar | 32.62 / 46.64 |
| Yedi Shkul | 35.37 / 46.85 |
| Perm | 56.25 / 58.01 |

The main projection now reaches 58° E: Perm is no longer moved west to fit an
artificial 53° E cutoff. The generator and runtime read the same exported
projection, so cities, labels and sea anchors stay aligned. Land-only guide sites
preserve narrow printed Area contacts in Cantabria, Royal Hungary/Carpathians,
Taurus and Vologda without displacing towns.

The old six decorative mountain ranges are replaced by **all 47 mountain borders
in the board data**, including previously missing Carpathian and Atlas sections.
There are 244 low-relief peaks, each 13–19 units high with a 10–13 unit radius
(previously 36–75 high and 34–57 radius). Every footprint is on land and leaves
at least 34 units between its edge and a city anchor. A fine border engraving
continues through gaps where a peak would obstruct a city.

**Area outlines remain a stylized, land-clipped atlas layout, not historical
boundaries or a pixel-exact tracing of the printed white lines.** The city/Area
membership and mountain-edge pairs are checked against the existing board data.
Ordinary movement adjacency still comes exclusively from `EUGeography.book().edges`,
never from touching display polygons.

## Starting S2-01

Only **S2-01 · The Grand Campaign / Большая кампания** is offered by the 3D lobby.
The shared rules engine retains its other scenarios; the atlas does not advertise
unimplemented scenario choices or silently fall back to a generic four-seat game.

1. Select a realm and press **Подготовить S2-01**. The client creates a real room
   with `scenario: 'S2-01'` and waits for its six-seat roster.
2. Choose **two starting missions** from the private options supplied by `EUView`.
   They are not auto-picked for a human. Only the owner sees the lobby choices.
3. Network guests select their own realm/missions and confirm readiness. The host
   waits for them; an unclaimed human seat is not a vacancy to replace with a bot.
4. **Начать S2-01** fills genuinely empty seats with the remaining printed realms,
   acknowledges each setup step, then sends `start`. Existing bots are not duplicated.

The printed clockwise order is **Ottomans → France → Castile → England → Austria →
Poland**, with the Ottomans first in round one, regardless of connection order.
The server applies the 1444 setup cards, S2-01 event/trade decks and chosen missions.
The 23 off-limits Areas are shaded, identifiable in the inspector and excluded from
march suggestions; the server remains responsible for rejecting illegal actions.
Their trade-node availability is not changed by the visual shading.

An existing unconfigured room must acknowledge `setScenario` before realm/setup
intents proceed. Rejection or disconnection cancels pending startup instead of
replaying it blindly on reconnect. No optional Muscovy or DNPR toggle is added by
this refinement.

## Main files

| File | Responsibility |
| --- | --- |
| `js/eu/EUPresentation.js` | Shared names, colours, heraldry and icons |
| `js/eu/EUMap.js` | Shared projection, city/Area anchors and rules-derived adjacency |
| `js/eu/EUWorld3D.js` | Area surfaces, town instances, border relief, pieces, camera and labels |
| `js/eu/EUHud.js`, `assets/eu/eu3d.css` | Scenario/mission lobby, cards, HUD and responsive layouts |
| `js/eu/EUGame3D.js`, `js/eu/EUClient.js` | Authoritative-view adapter, setup sequencing and intent dispatch |
| `js/eu/EUView.js` | Public scenario metadata and existing private mission options |
| `js/eu/EUAtlasData.js`, `js/eu/EUCardArt.js` | Generated presentation data |
| `tools/make-eu-atlas.py`, `tools/eu-atlas-coordinates.json` | Offline atlas/art generation and reviewed anchors/guides |
| `assets/eu/CREDITS.md` | Asset provenance, font licenses and regeneration |

No runtime npm dependencies, remote fonts or CDN requests were added. Optional
atlas regeneration needs Python geometry/image packages; the checked-in output is
ready to run. The existing game server is required for play.

```sh
node tools/eu-server.mjs --host=0.0.0.0 --port=8090 --no-open
```

Controls: left drag pans; right drag orbits; the wheel zooms. M toggles march, H
collapses the hand, `/` focuses province search, and Escape closes a dialog or
cancels selection. The mobile drawer can be collapsed using “Сведения”.

## Verification (2026-12-14 refinement)

- **Real-browser network game:** Ottoman host, French guest and four bots. Only
  S2-01 offered; both humans chose their own missions; starting while the guest
  was unready did not replace them. Six realms, Ottoman first player, clockwise
  HUD order, correct mission hands and 23 closed Areas verified.
- **Complete round:** both players drew/resolved cards, the host recruited, both
  took events/passed, the bots acted, both collected income, then the table entered
  round two and drew again. The action loop completed in 45 steps after recruitment.
  No rejected commands, browser exceptions, console warnings/errors or HTTP errors.
- **Map interaction:** real canvas clicks distinguish Area ground from town pads;
  an Area inspector lists its four towns in Seine. Selection stays limited to the
  intended Area/town across frames. NPR ownership, political/terrain modes, left
  pan/right orbit and guest reconnect to the same scenario/realm verified.
- **Responsive:** 1600×1000, 1366×768 and a fresh 390×844 touch session. The mobile
  game independently prepared S2-01, chose missions, started with five bots and
  drew cards. No horizontal overflow; camera controls clear the hand by 10 px;
  drawer collapse/toggle works. Laptop map controls also clear the legend.
- **Scene lint:** zero findings after instancing city medallions. Actual local
  Babylon/NullEngine tests cover surfaces, relief, pickability, non-overlapping
  city pads, Area-only outlines, normals, transparency and camera inputs.
- **Build:** `node tools/build.mjs --no-zip` passed without `--force`.
- **Focused regressions:** 89 passed, including the existing scenario suite and
  new controller-to-real-Rules/View integration, lobby permissions/private choices,
  city/Area containment, exact mountain pairs and exclusion footprints.
- **Full test suite:** 625/628 passed. Only the three previously reproduced baseline
  failures below remain; the architecture guard passes in the full run too.

```sh
node --test --test-concurrency=2 \
  tests/eu-atlas-render.test.mjs tests/eu-atlas-geography.test.mjs \
  tests/eu-map-layout.test.mjs tests/eu-3d-client.test.mjs \
  tests/eu-3d-scenario.test.mjs tests/eu-hud-state.test.mjs \
  tests/eu-hud-lobby.test.mjs tests/eu-scenario.test.mjs \
  tests/asset-scan.test.mjs tests/debug3d.test.mjs \
  tests/eu-guard.test.mjs tests/skills.test.mjs
node --test --test-concurrency=2 tests/*.test.mjs
```

### Existing checker failures

The whole-project checker is **not green**. These are not hidden by the focused run:

- Game type checking still reports **115 diagnostics**, unchanged from the approved
  atlas commit `e86ff71`; no new diagnostics. The original unchanged base
  (`65cc99921929f2fedabdf2689461d76ce6b84597`) reported 141. Editor types pass.
- `eu-empire.test.mjs:131`: a printed imperial-limit explanation is null rather
  than the expected string.
- `eu-naval.test.mjs:1182`: the Trade/sea-chain refusal text differs from the test's
  regular expression.
- `eu-walk.test.mjs:60`: command coverage misses `setScenario`, `coreToken`,
  `swapMission`, `leaveHre`, `electEmperor`, `nprEmperor`, `rejoinHre`, `subjugate`.

All three rule-test failures were independently reproduced on the original base
before this refinement and recur with the same assertions in the full rerun.
They were not changed as part of the visual/scenario-lobby work. This is not a
claim that every printed mechanic is implemented. Card/mission rule text is
retained from the original data; Russian presentation names are not a complete
rules localisation.
