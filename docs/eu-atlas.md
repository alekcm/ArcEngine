# Europa Universalis: atlas presentation

## Direction

The reference is the `nemesis` branch at
`43a77dd44b9c9de642f2afbe5929443889780b3f`: a board-led composition, tangible pieces,
recognisable card faces and contextual controls rather than a screen of forms.
Its science-fiction palette and game logic are not copied into Europa Universalis.

The EU client now uses:

- A north-up relief atlas with cities, mountains, coastlines and five distant-board
  insets. Political and terrain views share the same pickable province geometry.
- Original infantry/fleet models on faction bases, with screen-space strength
  standards. Selection and movement destinations remain readable when zooming.
- A heraldic campaign lobby, resource rail, phase track, realm roster, province
  search and a contextual event/province/journal drawer.
- Illustrated action cards, paid/unpaid states and a keyboard-accessible native
  card dialog. Unsupported illustrations use a neutral face, not a different card.
- Phase-specific commands, host-controlled bot steps, cleanup discard and visible
  connection loss. A fresh single-player campaign still uses a real server room.

The renderer consumes `EUView`. `EURules`, state schemas, authoritative ownership,
movement rules and the game server are unchanged. New controls only send existing
intents. In particular, the NPR ownership sentinel is resolved to its actual realm
for display, and starting a network campaign never replaces an existing human seat.

**Province cells are a visual layout, not historically accurate boundaries.** They
are land-clipped Voronoi regions around curated city anchors. Rules adjacency is
still taken from `EUGeography.book().edges`, not from touching atlas polygons.

## Main files

| File | Responsibility |
| --- | --- |
| `js/eu/EUPresentation.js` | Shared names, colours, heraldry and icons |
| `js/eu/EUMap.js` | Presentation anchors and rules-derived area adjacency |
| `js/eu/EUWorld3D.js` | Relief, pieces, overlays, camera and projected labels |
| `js/eu/EUHud.js`, `assets/eu/eu3d.css` | Lobby, cards, HUD and responsive layouts |
| `js/eu/EUGame3D.js` | Authoritative-view adapter and intent dispatch |
| `js/eu/EUAtlasData.js`, `js/eu/EUCardArt.js` | Generated presentation data |
| `tools/make-eu-atlas.py` | Offline atlas/art generation |
| `assets/eu/CREDITS.md` | Asset provenance, font licenses and regeneration |

No runtime npm dependencies, remote fonts or CDN requests were added. Optional
atlas regeneration needs Python geometry/image packages; the checked-in output is
ready to run. The build scanner resolves local CSS font URLs and includes all new
runtime files. The existing server is still required for play.

```sh
node tools/eu-server.mjs --host=0.0.0.0 --port=8090 --no-open
```

Controls: left drag pans; right drag orbits; the wheel zooms. M toggles march, H
collapses the hand, `/` focuses province search, and Escape closes a dialog or
cancels selection. The mobile drawer can be collapsed using “Сведения”.

## Verification (2026-12-14)

- Browser: real room, England plus three bots, draw three cards, keep/discard,
  recruit infantry, march from East Anglia to Northumbria, take an event, step
  bots, pass, collect income, discard during cleanup, enter round two and draw.
  No rejected commands, browser exceptions, console warnings/errors or HTTP
  errors were recorded in this run.
- Browser: left pan/right orbit, home view, province search and NPR ownership,
  political/terrain layers, dialogs, 1600×1000 / 1366×768 / 390×844 layouts, and
  reconnecting to the same seat. The tested layouts have no horizontal page overflow.
  A separate fresh mobile session also verified the lobby, collapsed drawer,
  drawer toggle and clearance between camera controls and the hand.
- `Debug3D.lint` on the atlas: no findings. The shared linter now accounts for
  left-handed views as well as the kit's right-handed scene; both conventions have
  regression tests. Extruded coast walls have consistent outward normals.
- `node tools/build.mjs --no-zip`: passed without `--force`.
- Focused regression run: **38 passed**, including actual local Babylon/NullEngine
  surface winding, camera input mapping, transparency, atlas anchors/adjacency,
  host/bot/guest controls, card intents, local font packaging and architecture guards.

```sh
node --test tests/eu-atlas-render.test.mjs tests/eu-map-layout.test.mjs \
  tests/eu-3d-client.test.mjs tests/eu-hud-state.test.mjs \
  tests/asset-scan.test.mjs tests/debug3d.test.mjs tests/eu-guard.test.mjs
```

### Existing checker failures

The whole-project checker is **not green**. These are not hidden by the focused
run:

- Game type checking reports 115 diagnostics, all present in a separate source snapshot
  of the unchanged base (`65cc99921929f2fedabdf2689461d76ce6b84597`), which reported
  141. There are no new diagnostics. Editor type checking passes.
- Three rule tests fail with the same reasons on that base: the imperial-limit
  explanation in `eu-empire.test.mjs`, the Trade/sea-chain refusal assertion in
  `eu-naval.test.mjs`, and command coverage in `eu-walk.test.mjs`.
- The first full run also terminated the architecture-guard process. Generated
  atlas/art/presentation modules are now explicitly registered as visual data,
  like the existing map/world modules; the complete guard test file passes on rerun.

These unrelated rule failures were reproduced, not changed as part of a visual
redesign. The current UI still exposes only its supported actions; this work is
not a claim that every printed board-game mechanic is implemented. Card rule text
is retained from the original data; Russian names are presentation translations,
not a complete rules localisation.
