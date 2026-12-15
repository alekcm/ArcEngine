#!/usr/bin/env python3
"""Build the presentation atlas, never game rules or adjacency.

Requires Pillow, Shapely >= 2.1, NumPy and mapbox-earcut (build-time only).
Run: python tools/make-eu-atlas.py
The checked-in coastline is simplified public-domain Natural Earth 1:50m land.
City coordinates are curated display anchors; distant boards are explicit insets.
"""
import json
import math
import re
import subprocess
from pathlib import Path

import mapbox_earcut
import numpy as np
from PIL import Image
from shapely import MultiPoint, Point, box, voronoi_polygons
from shapely.geometry import mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import transform, unary_union, nearest_points, linemerge

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/eu'
COORDS = json.loads((ROOT / 'tools/eu-atlas-coordinates.json').read_text())
COAST = ROOT / 'tools/eu-atlas-coastline.json'


def polygons(geometry):
    if geometry.geom_type == 'Polygon':
        return [geometry]
    if geometry.geom_type in ('MultiPolygon', 'GeometryCollection'):
        return [p for g in geometry.geoms for p in polygons(g)]
    return []


def geometry_data(geometry):
    vertices, triangles, rings = [], [], []
    for poly in polygons(geometry):
        # Exterior CCW / holes CW: side walls can use the right-hand edge normal
        # consistently, regardless of the winding returned by GEOS operations.
        poly = orient(poly, sign=1.0)
        if poly.area < 5:
            continue
        coords = []
        ends = []
        for ring in [poly.exterior, *poly.interiors]:
            points = [[round(x, 1), round(y, 1)] for x, y in list(ring.coords)[:-1]]
            if len(points) < 3:
                continue
            coords.extend(points)
            ends.append(len(coords))
            rings.append(points)
        if not coords:
            continue
        index = mapbox_earcut.triangulate_float64(np.array(coords), np.array(ends, dtype=np.uint32))
        offset = len(vertices) // 2
        triangles.extend(int(n) + offset for n in index)
        vertices.extend(v for point in coords for v in point)
    return {'v': vertices, 'i': triangles, 'rings': rings}


def read_game_data(year=1444):
    script = "const fs=require('fs'),vm=require('vm'); const c=vm.createContext({console}); for(const f of ['EUData.js','EUGeography.js']) vm.runInContext(fs.readFileSync('js/eu/'+f,'utf8'),c); console.log(vm.runInContext('JSON.stringify({geo:EUGeography.snapshot(1444),edges:EUGeography.book().edges,cards:EU_DATA.cards.cards,events:EU_DATA.events.cards})',c));"
    script = script.replace("snapshot(1444)", f"snapshot({year})")
    return json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT))


def project(lon, lat, spec):
    west, east, south, north = spec['bounds']
    left, bottom, right, top = spec['frame']
    return (left + (lon - west) / (east - west) * (right - left),
            bottom + (lat - south) / (north - south) * (top - bottom))


def lines(geometry):
    if geometry.geom_type in ('LineString', 'LinearRing'):
        return [geometry]
    if hasattr(geometry, 'geoms'):
        return [line for part in geometry.geoms for line in lines(part)]
    return []


def area_label(geometry, cities):
    main = max(polygons(geometry), key=lambda p: p.area)
    west, south, east, north = main.bounds
    candidates = [main.representative_point()]
    candidates.extend(Point(x, z) for x in np.linspace(west, east, 14)
                      for z in np.linspace(south, north, 14) if main.contains(Point(x, z)))
    return max(candidates, key=lambda p: min(main.boundary.distance(p) * 1.7,
                                           min(p.distance(city) for city in cities)))


def mountain_borders(areas, cities, land, edges):
    ridges = []
    for edge in edges:
        if edge['kind'] != 'mountain' or edge['from'] not in areas or edge['to'] not in areas:
            continue
        border = areas[edge['from']].boundary.intersection(areas[edge['to']].boundary)
        pieces = lines(border)
        if not pieces:
            raise ValueError(f"Printed mountain border has no atlas contact: {edge['from']} / {edge['to']}")
        merged = linemerge(pieces)
        paths, peaks = [], []
        for line in lines(merged):
            if line.length < 8:
                continue
            paths.append([[round(x, 1), round(z, 1)] for x, z in line.coords])
            count = max(1, int(line.length / 42))
            for i in range(count):
                at = (i + .5) * line.length / count
                p = line.interpolate(at)
                radius = 10 + i % 4
                # Keep the whole footprint away from city markers and in land.
                if min(p.distance(city) for city in cities) < radius + 34 or not land.covers(p.buffer(radius)):
                    continue
                before, after = line.interpolate(max(0, at - 2)), line.interpolate(min(line.length, at + 2))
                peaks.append({'x': round(p.x, 1), 'z': round(p.y, 1), 'r': radius,
                              'h': 13 + i % 7, 'rot': round(math.atan2(after.y - before.y, after.x - before.x), 3)})
        if not paths:
            raise ValueError(f'Empty ridge: {edge}')
        ridges.append({'from': edge['from'], 'to': edge['to'], 'paths': paths, 'peaks': peaks})
    print(f'Mountains: {len(ridges)} printed borders, {sum(len(r["peaks"]) for r in ridges)} low-relief peaks.')
    return ridges


def main():
    # Source creation is explicit/offline; no runtime downloads or external fonts.
    if not COAST.exists():
        source = ROOT / '.arena/reference/land.geojson'
        if not source.exists():
            raise SystemExit('Missing tools/eu-atlas-coastline.json (Natural Earth land).')
        features = json.loads(source.read_text())['features']
        land = unary_union([shape(f['geometry']) for f in features]).simplify(.08, preserve_topology=True)
        COAST.write_text(json.dumps(mapping(land), separators=(',', ':')) + '\n')
    land = shape(json.loads(COAST.read_text()))
    game = read_game_data()
    data = make_atlas(game, land, 1444)
    data['sides'] = {'1618': make_atlas(read_game_data(1618), land, 1618)}
    code = '// Generated by tools/make-eu-atlas.py. Display geometry only; no rules.\nconst EU_ATLAS = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\nif (typeof module !== "undefined") module.exports = EU_ATLAS;\n'
    (ROOT / 'js/eu/EUAtlasData.js').write_text(code)
    extract_art(game)
    print(f'Atlas: {len(data["provinces"])} named provinces, {len(data["areas"])} areas.')


def make_atlas(game, land, year):
    province_meta = game['geo']['provinces']
    regions = {name: area['region'] for area in game['geo']['areas'] for name in area['provinces']}
    missing = sorted(set(province_meta) - set(COORDS['provinces']))
    if missing:
        raise SystemExit('Missing anchors: ' + ', '.join(missing))
    projection = COORDS['projection']
    europe = {'id': 'europe', 'bounds': [projection[k] for k in ['west', 'east', 'south', 'north']],
              'frame': [projection[k] for k in ['left', 'bottom', 'right', 'top']]}
    data = {'version': 2, 'source': 'Natural Earth coast; city anchors and area guides reviewed against the supplied 1444 board',
            'reviewSources': COORDS['reviewSources'], 'projection': europe,
            'provinces': {}, 'land': [], 'coast': [], 'areas': {}, 'areaTiles': {}, 'areaLabels': {},
            'mountains': [], 'insets': COORDS['insets'], 'hre': {}}
    distant = {s['region'] for s in COORDS['insets']}
    for spec in [europe, *COORDS['insets']]:
        west, east, south, north = spec['bounds']
        clip = land.intersection(box(west, south, east, north))
        world = transform(lambda x, y, z=None: project(x, y, spec), clip)
        names = [n for n in province_meta if (regions[n] not in distant if spec['id'] == 'europe' else regions[n] == spec['region'])]
        points = []
        for name in names:
            lon, lat = COORDS['islands'].get(name, COORDS['provinces'][name])
            x, z = project(lon, lat, spec)
            point = Point(x, z)
            # Small islands disappear in a 1:50m outline. Give them a legible
            # island, not an invisible hit target over open water.
            if not world.covers(point):
                distance = world.distance(point)
                if distance < 32 and name not in COORDS['islands']:
                    edge = nearest_points(world, point)[0]
                    point = nearest_points(world.buffer(-1), edge)[0]
                else:
                    world = unary_union([world, point.buffer(16 if spec['id'] == 'europe' else 8, quad_segs=6)])
            points.append(point)
            data['provinces'][name] = {'x': round(point.x, 1), 'z': round(point.y, 1), 'board': spec['id']}
        # Printed Areas, not independent city cells, are the visible divisions.
        # Extra guide sites preserve the narrow board corridors (Cantabria,
        # Royal Hungary, Taurus and Vologda) without moving actual city anchors.
        owners = names[:]
        for area, guides in COORDS.get('areaGuides', {}).items():
            members = [n for n in names if province_meta[n]['area'] == area]
            if not members:
                continue
            for lon, lat in guides:
                point = Point(*project(lon, lat, spec))
                if not world.covers(point):
                    raise ValueError(f'Area guide is not on land: {area} {lon}, {lat}')
                nearest = min(members, key=lambda n: point.distance(Point(data['provinces'][n]['x'], data['provinces'][n]['z'])))
                points.append(point)
                owners.append(nearest)
        cells = voronoi_polygons(MultiPoint(points), extend_to=world.envelope, ordered=True)
        province_shapes, area_parts = {}, {}
        for name, cell in zip(owners, cells.geoms):
            # Simplifying each cell separately introduces cracks that look like
            # borders between cities. Dissolve at full precision before export.
            province_shapes.setdefault(name, []).append(cell.intersection(world))
        for name, shapes in province_shapes.items():
            tile = unary_union(shapes)
            data['provinces'][name].update(geometry_data(tile))
            area_parts.setdefault(province_meta[name]['area'], []).append(tile)
        area_shapes = {area: unary_union(shapes) for area, shapes in area_parts.items()}
        for area, geometry in area_shapes.items():
            tile = geometry_data(geometry)
            data['areaTiles'][area] = tile
            data['areas'][area] = tile['rings']
            members = [Point(data['provinces'][n]['x'], data['provinces'][n]['z']) for n in names if province_meta[n]['area'] == area]
            label = area_label(geometry, members)
            data['areaLabels'][area] = {'x': round(label.x, 1), 'z': round(label.y, 1), 'board': spec['id']}
        if spec['id'] == 'europe':
            data['mountains'] = mountain_borders(area_shapes, points[:len(names)], world, game['edges'])
            # The printed HRE boundary bisects six Areas. Dissolve all inside
            # provinces first: never draw one imperial outline per city.
            imperial = [n for n in names if province_meta[n].get('hre') is True]
            by_area = {}
            for name in imperial:
                by_area.setdefault(province_meta[name]['area'], []).extend(province_shapes[name])
            shapes = {area: unary_union(parts) for area, parts in by_area.items()}
            empire = unary_union(list(shapes.values()))
            data['hre'] = {
                'year': year, 'source': 'EU4/review/hre-boundary.md', 'provinces': imperial,
                'areas': {area: geometry_data(geometry) for area, geometry in shapes.items()},
                'rings': geometry_data(empire)['rings'],
                # The board prints yellow inside, red outside. These ribbons are
                # visual-only and remain fixed when a Not HRE token is placed.
                'innerBorder': geometry_data(empire.difference(empire.buffer(-4))),
                'outerBorder': geometry_data(empire.buffer(6, join_style=2).difference(empire)),
            }
        data['land'].append(geometry_data(world))
        # A single coastal shelf and side wall, not a shadow caster per tile.
        data['coast'].append(geometry_data(world.buffer(12).simplify(2)))
    return data


def extract_art(game):
    art_dir = OUT / 'art'
    art_dir.mkdir(parents=True, exist_ok=True)
    sheets = {
        'ADM': next((ROOT / 'EU4').glob('*Action-Administrative.png')),
        'DIP': next((ROOT / 'EU4').glob('*Diplomatic_Deck-front*.png')),
        'MIL': next((ROOT / 'EU4').glob('*Military_Deck-front*.png')),
    }
    loaded = {k: Image.open(p) for k, p in sheets.items()}
    catalog = {}
    for card in game['cards']:
        position = re.fullmatch(r'r(\d+)c(\d+)', card.get('position', ''))
        if not position or card['deck'] not in loaded or card['title'] in catalog:
            continue
        im = loaded[card['deck']]
        row, col = map(int, position.groups())
        x, y = (col - 1) * im.width / 10, (row - 1) * im.height / 7
        # Only the painting is reused; rules and prices remain real DOM text.
        crop = im.crop((round(x + 100), round(y + 113), round(x + 306), round(y + 214)))
        filename = card['group'].lower() + '.jpg'
        crop.save(art_dir / filename, quality=92)
        catalog[card['title']] = 'assets/eu/art/' + filename
    # The event sheet is an explicitly ordered catalogue, not a guess by id.
    event_titles = [
        'Comet Sighted', 'Black Army of Hungary', 'Imperial Intervention', 'Revolts', 'Disputed Succession', 'Plague', 'The Peasants’ War', 'Border Friction', 'Burgundian Succession Crisis', 'Disloyal Allies',
        'Nobles Demand Privileges', 'Unhappy Artisans', 'Unhappy Peasants', 'Heretics', 'The Renaissance!', 'Religious Zeal', 'Death of Charles the Bold', 'The Neapolitan Succession', 'The Printing Press', 'Tatar Raids I',
        'Struggle for Novgorod', 'Fate of the Crimean Khanate', 'The Hungarian Throne', 'The Italian Wars I', 'Council of Florence', 'Rise of the Purple Phoenix', 'Iberian Wedding', 'Christopher Columbus', 'Death of Adolf VIII', 'Fate of the Kalmar Union',
        'Wars of the Roses', 'The Lollard Heresy', "End of Hundred Years' War", 'Claim to Throne of Naples', 'Anatolian Relations', 'A Common Enemy', 'Russian Orthodox Church', 'The Pomjestija Reform', 'Land Reclamation', 'Dutch Renaissance',
        'Veneto-Turkish Conflict', 'Rise of Safavid Persia', 'The Pazzi Conspiracy', 'Nepotism of the Borgias', 'Successor of Władysław III', 'Polish Golden Age', 'The Duke of Coimbra', 'Casa da Índia', 'The Fate of Neumark', 'Succession of Stettin',
        'A Swedish Pretender', 'The Kalmar Recess', 'Tallest Church in the World', '99% Trade Efficiency', 'The Ambrosian Republic', 'Aegean Tension'
    ]
    im = Image.open(ROOT / 'EU4/События первой эпохи.png')
    for i, title in enumerate(event_titles):
        x, y = (i % 10) * im.width / 10, (i // 10) * im.height / 7
        crop = im.crop((round(x + 30), round(y + 87), round(x + 345), round(y + 224)))
        filename = f'event-{i + 1:02d}.jpg'
        crop.save(art_dir / filename, quality=92)
        catalog[title] = 'assets/eu/art/' + filename
    (ROOT / 'js/eu/EUCardArt.js').write_text('// Original artwork cropped from the supplied EU4 sheets; never substitutes another card face.\nconst EU_CARD_ART = ' + json.dumps(catalog, ensure_ascii=False, indent=2) + ';\n')
    print(f'Artwork: {len(catalog)} original illustrations.')


if __name__ == '__main__':
    main()
