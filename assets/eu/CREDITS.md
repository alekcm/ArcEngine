# Europa Universalis presentation assets

## Original game art and miniatures

The illustrations in `art/` are crops of the original card sheets already supplied
in this repository's `EU4/` directory. `js/eu/EUCardArt.js` matches illustrations by
exact card title. A card without a matching illustration uses a neutral graphic,
not another card's face. Card text, prices and game state are rendered from the
existing data and authoritative server view.

The two OBJ files in `models/` are copies of the supplied low-poly pieces:

- Infantry: `EU4/Токены, жетоны и модели/BF07EC300893CBFAA1192DFAD7834F2C3E5D971F_soldier_low-poly.obj`
- Fleet: `EU4/Токены, жетоны и модели/FB63C915DB2529E0210C26EEDFD717929BB7E7A6_ship_low-poly.obj`
- Middle Eastern army (Islamic realms): `EU4/Токены, жетоны и модели/66EDECD54F255D255031CEE18CE7C697AB8B4C46_Simpler Middle Eastern Army 2 triangulated.obj`
  (normals stripped, coordinates rounded to 3 decimals to halve the file; geometry unchanged)
- Middle Eastern fleet (Islamic realms): `EU4/Токены, жетоны и модели/8A8E3B231BA488120113427DC4B765AFD1399EC4_Simpler Middle Eastern Fleet triangulated.obj`
  (same reduction)

All rights in the original game artwork and models remain with their respective
rights holders. These crops and copies do not grant a new license to that material.

## Rulebook transcriptions

Card texts for the two Flavor Packs are transcribed in `EU4/transcription/cards/`
(`fp1-events-britannia.md`, `fp2-events-hre.md`) from the RulesPal rulebook pages:

- Flavor Pack 1 – Britannia: https://www.rulespal.com/europa-universalis-flavor-pack-1-britannia/rulebook
- Flavor Pack 2 – Holy Roman Empire: https://www.rulespal.com/europa-universalis-flavor-pack-2-holy-roman-empire/rulebook

## Geographic outline

The atlas coastline is derived from Natural Earth's public-domain 1:50m land data:

- https://www.naturalearthdata.com/about/terms-of-use/
- https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_land.geojson

`tools/eu-atlas-coastline.json` is the simplified, offline source. City display
anchors and inset positions are in `tools/eu-atlas-coordinates.json`.

**The Area outlines are a stylized presentation layout, not historical borders or
pixel-exact tracings of the board.** City sites and the generated Area guides were
reviewed against `EU4/Карты/Делюкс 1444.jpg`, `EU4/Карты/S2-01.PNG`,
`EU4/review/areas.md` and the transcribed map-board conventions. Land-clipped cells
are dissolved into complete Areas; their internal city edges are not rendered.
The 47 mountain borders come from `EUGeography.book().edges`, not decorative
latitude/longitude ranges. See `docs/eu-atlas.md` for the specific corrections.

City medallions show their individual owners. The political Area wash blends the
colours of its cities and must not be read as exclusive ownership of the Area.
Movement, ownership and adjacency still come from the existing rules/server;
no game rule reads these visual meshes.

The religion layer reads the public `EUView.religion.faiths` map, including current
conversions and unprinted/null Areas. Its colours do not imply a realm's religion.
The Holy Roman Empire overlay uses the 1444 province flags documented in
`EU4/review/hre-boundary.md` (70 cities, 19 Areas, including six partial Areas).
The generator dissolves this footprint before exporting the gold/red exterior
ribbons. They remain stylized display geometry, not new rules data or an exact
board tracing. Not HRE tokens change the land tint but not the printed boundary.

## Fonts

- Cormorant Garamond, semi-bold, Latin and Cyrillic; SIL Open Font License 1.1.
  See `fonts/OFL-Cormorant.txt`.
- Manrope, regular and semi-bold, Latin and Cyrillic; SIL Open Font License 1.1.
  See `fonts/OFL-Manrope.txt`.

Fonts are local WOFF2 files. No runtime CDN, remote font service or other external
asset request is needed.

## Rebuilding

The browser and game server need no new dependencies. Regenerating the checked-in
atlas and illustration crops is an optional development task requiring Python,
Pillow, Shapely 2.1 or newer, NumPy, and mapbox-earcut:

```sh
python tools/make-eu-atlas.py
```

The generator uses the checked-in coastline, coordinates and original `EU4/`
card sheets. It writes `js/eu/EUAtlasData.js`, `js/eu/EUCardArt.js` and `art/*.jpg`.
There are no network requests during generation.
