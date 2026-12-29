# Europa Universalis: atlas presentation

## Direction

The reference is the `nemesis` branch at
`43a77dd44b9c9de642f2afbe5929443889780b3f`: a board-led composition, tangible pieces,
recognisable card faces and contextual controls rather than a screen of forms.
Its science-fiction palette and game logic are not copied into Europa Universalis.

**Resource costs are always a number and the board resource icon.** Use
`EUPresentation.costHtml({adm, dip, mil, ducats, influence, colonists, …})`
for prices and `mpChip(kind, amount)` for a single amount. This applies to
orders, forecasts, payment choices, results and the journal. Keep the resource
name in the accessible label or tooltip, not in the visible price.

The EU client uses:

- A north-up relief atlas with cities, mountain borders, coastlines and five
  distant-board insets. Land selects an **Area**; a city medallion selects a
  **Province**. Political, terrain, religion and HRE modes preserve this distinction.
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
All four map modes keep these owner markers. NPR ownership resolves the public `npr`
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

## Religion and imperial layers

The bottom-left instrument offers four exclusive, keyboard-accessible modes:
**Державы**, **Рельеф**, **Религия** and **СРИ**. Switching a mode is local presentation,
not a game intent. Incoming views, card draws and a network reconnect preserve the
selected mode, city/Area selection and troop markers. Returning to the political
mode restores the current ownership wash, not an old cached screenshot.

### Religion

The land colour represents **Area faith**, not the owning realm's state religion.
It reads `view.religion.faiths`, including conversions and explicit `null` overrides;
printed `EUGeography` metadata is only the fallback before a view arrives. There is
no inference from city ownership or invented Sunni/Shia subdivision. For example,
Ottoman Macedonia & Thrace remains Orthodox and Bohemia is Diverse at the start.

The shared palette in `EUPresentation` covers the board's six identifiers:

| Identifier | Russian legend | Colour |
| --- | --- | --- |
| `catholic` | Католичество | `#d8c687` |
| `orthodox` | Православие | `#a39ac6` |
| `muslim` | Ислам | `#75aa91` |
| `protestant` | Протестантизм | `#6d9fbe` |
| `counter-reformed` | Контрреформация | `#be7969` |
| `diverse` | Смешанная вера | `#c79d7f` |
| unknown / null | Не указана | `#929b95` |

The legend lists the faiths actually present and updates on new snapshots. Hover
and both inspectors use the same current faith and vocabulary. Off-limits Areas
remain dimmed and have a separate legend swatch in both thematic modes.

### Holy Roman Empire

The **1444 printed boundary** follows the province flags imported from
`EU4/review/hre-boundary.md`: **70 cities across 19 Areas**, including 13 wholly
inside and six divided Areas (Jutland, Flanders & Wallonia, Burgundy, Wielkopolska,
Venetia and Central Italy). It is not inferred from realm ownership, nor does it
mistakenly include all cities in a partial Area.

At build time `make-eu-atlas.py` dissolves the inside cells at full precision into
one imperial footprint. The renderer uses its exterior/hole boundaries as two
thin ribbons: **gold inside, red outside**. It does not outline every imperial city
or add internal city borders. The displayed outline is an approximation in this
stylized atlas, not a pixel trace of the printed board or historical borders.
The 1618 board is not offered by this S2-01 client.

Imperial land has a gold wash; the five printed elector Areas use a lighter shade.
Public `view.hre.left` (Not HRE tokens) changes the affected land's colour, **not the
printed line**. Both the legend and inspectors distinguish printed territory from
current exclusion and the owner's membership. The current emperor, if exposed by
the public view, appears in the key.

Imperial fills/ribbons are unpickable and sit below town medallions and selection
marks. Ordinary borders, hover and selection still separate only Areas. Towns keep
their independent ownership colours and all armies/fleets remain visible.

The thematic key sits below the phase clock and is absent in political/terrain
mode. On a phone it yields to the opened information drawer and returns when the
drawer closes; all four layer buttons remain accessible. Narrow/short layouts keep
the key, tools and hand separate, with compact cards in landscape orientation.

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
| `tools/eu-distant-nodes.mjs`, `tools/make-eu-distant-pieces.py` | Pre-cut distant-land pieces (`distantPieces`, one land polygon per distant town/Territory, Voronoi of the node-and-road stars clipped to land and off Europe) and whole-board theatre shades (`distantBoards`), written into the atlas for both sides: `python tools/make-eu-atlas.py --skip-art && node tools/eu-distant-nodes.mjs /tmp/eu-distant-nodes.json && python tools/make-eu-distant-pieces.py /tmp/eu-distant-nodes.json` (needs shapely + numpy + pillow; the pieces step must follow every atlas rebuild) |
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

## Label/camera synchronization (2026-12-14 follow-up)

At the time, city names and army standards were DOM buttons projected from the rendered scene.
They were accidentally inheriting the HUD's **150 ms transform transition**, so
positions kept catching up with the camera. The label-pose cache also rounded
angles to .01 radians, skipping visible changes during slow orbit/tilt.

Map buttons now transition only their colours, never their projected positions.
The pose cache uses full precision, includes target height and field of view, and
still skips writes for an unchanged camera. Labels continue to update immediately
**after** the scene render, using that frame's view/projection matrices.

- Reproduced before the fix in a real S2-01 browser session: up to **13.8 CSS px**
  city-label drift while panning at 1280×800, and 3.7 px during slow orbit.
- Repeated the per-frame DOM-rectangle versus Babylon-projection checks after the
  fix at 1280×800 and 390×844: **under .001 CSS px** discrepancy for cities, army
  standards and other labels during pan, slow orbit, tilt and zoom. Panning was
  also checked in all four map modes. Actual left drag, right drag and mouse wheel
  input passed too.
- **107/107 focused tests**, including five new label-sync regressions. The new
  tests reproduced the CSS/angle-cache failures before the fix. Build passes;
  browser warnings/errors are zero. Types remain at the same 115 baseline game
  diagnostics, with no additions; editor types pass.
- The complete rule suite was not rerun for this CSS/projection-only fix. Its last
  full result belongs to the thematic-layer change documented below.

## Verification (2026-12-14 thematic layers)

- **Focused regressions: 102/102 pass.** Includes 13 new layer regressions for the
  shared faith vocabulary, real `EUView` conversions/nulls, legend/pressed states,
  explicit controller dispatch, fixed HRE geometry/partial Areas and renderer
  updates. Babylon NullEngine also checks winding, picking, off-limits tint,
  selection preservation and absence of geometry churn.
- **Real browser:** S2-01 with an Austrian browser host, French network test client
  and four bots. All four modes switch through native buttons; land and town picks
  still work over the imperial overlay. Authoritative card-draw snapshots and
  reconnect keep the layer. A separate, explicitly injected view fixture verifies
  conversion/Not HRE colour changes; these are not claimed as live game actions.
- **Renderer:** zero scene-lint findings in all four modes. Eighty repeated mode
  switches add zero meshes or materials. City instances and troop records remain
  intact. The imperial overlay has 19 fill meshes and two dissolved ribbons.
- **Responsive:** inspected 1600×1000, 1366×768, 780×700, and a fresh touch session
  at 390×844, 390×667 and 667×390. Mobile independently prepared S2-01, selected its
  missions, started and drew cards. Legends/controls clear the hand and other HUD
  panels, drawer opening hides only the mobile key, no horizontal overflow.
  Desktop and final mobile checks reported no browser/HTTP errors or rejected game
  commands; the short-landscape layout was rechecked after its spacing correction.
- **Build:** `node tools/build.mjs --no-zip` passes without `--force`.
- **Full suite: 638/641 pass**, with the same three baseline rule-test failures
  listed below. **115 existing game type diagnostics, no new ones; editor types
  pass.** No game rules, state schemas or server semantics were changed.

```sh
node --test --test-concurrency=2 \
  tests/eu-map-layers.test.mjs tests/eu-atlas-render.test.mjs \
  tests/eu-atlas-geography.test.mjs tests/eu-map-layout.test.mjs \
  tests/eu-3d-client.test.mjs tests/eu-3d-scenario.test.mjs \
  tests/eu-hud-state.test.mjs tests/eu-hud-lobby.test.mjs \
  tests/eu-scenario.test.mjs tests/asset-scan.test.mjs \
  tests/debug3d.test.mjs tests/eu-guard.test.mjs tests/skills.test.mjs
```

## Previous verification (2026-12-14 Area/scenario refinement)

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

## Map inscriptions on the board

City names are low 3D cartouches and Area and sea-zone names are printed flat
on the map, not DOM labels. `EUBoardLabels` packs their pre-rendered text into
shared atlases and builds geographically culled batches. A board-space spatial
grid places Area names around the city discs, fixed city names, harbours and
Area influence, claim and core tokens. City plaques stay immediately south of
their city, even where they overlap another feature or an Area boundary. Their
batched geometry renders above map lines, including sea and Area boundaries. Area
names prefer their own outline; in crowded places an Area name or token may
move outside its Area, and an Area name without a free nearby position is hidden.
Layout is
recomputed when visibility or game state changes, not on each camera movement;
perspective at steep camera angles can still cause apparent screen-space
overlap. The city plaques and heraldic shields keep a fixed world orientation.
An overlord uses the main shield, with the vassal represented by a smaller
shield at its lower-right. A neutral Realm's alliance or marriage marker remains on the city
disc with harbour and resource tokens. Clicking a city/Area plaque selects it;
clicking a shield opens its Realm. Language changes repaint the name atlas;
game state changes replace the appropriate shield/marker geometry.

Army standards, trade labels, territory numbers, continents and Realm names
remain screen-space UI. `EUWorld3D.startPerformanceSample()` followed by
`EUWorld3D.stopPerformanceSample()` returns accumulated render and remaining
DOM-label CPU timings; divide by `frames` for averages. These are CPU wall times,
not GPU timings, and do not by themselves measure overall FPS or the update loop.

In distant lands, selecting or hovering an Area with a city resolves to that
city, so both the inspector and map selection use the same city entity.
