#!/usr/bin/env python3
"""Build the unified full-world presentation atlas, never game rules or adjacency.

Requires Pillow, Shapely >= 2.1, NumPy and mapbox-earcut (build-time only).
Run: python tools/make-eu-atlas.py [--skip-art]
The checked-in coastline is simplified public-domain Natural Earth 1:50m land.
All provinces, territories, seas and trade nodes share one Miller cylindrical
world projection centered on Europe and Africa, with Antarctica at the bottom
and no separate inset panels.
"""
import json
import math
import re
import subprocess
import sys
from pathlib import Path

import mapbox_earcut
import numpy as np
from PIL import Image
from shapely import MultiPoint, Point, box, voronoi_polygons
from shapely.geometry import LineString, Polygon, mapping, shape
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, nearest_points, transform, unary_union

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/eu'
COORDS = json.loads((ROOT / 'tools/eu-atlas-coordinates.json').read_text())
COAST = ROOT / 'tools/eu-atlas-coastline.json'


def miller_y(lat_deg):
    return 1.25 * math.log(math.tan(math.pi / 4.0 + 0.4 * math.radians(lat_deg)))


def make_projector(spec):
    west, east, south, north = spec['bounds']
    left, bottom, right, top = spec['frame']
    ms, mn = miller_y(south), miller_y(north)
    span_x = east - west
    span_y = mn - ms
    w = right - left
    h = top - bottom

    def project_pt(lon, lat):
        clamped = max(south, min(north, lat))
        return (left + (lon - west) / span_x * w,
                bottom + (miller_y(clamped) - ms) / span_y * h)

    def project_geom(x, y, z=None):
        if isinstance(x, (int, float)):
            return project_pt(x, y)
        arr_x = np.asarray(x, dtype=np.float64)
        arr_y = np.clip(np.asarray(y, dtype=np.float64), south, north)
        my = 1.25 * np.log(np.tan(np.pi / 4.0 + 0.4 * np.radians(arr_y)))
        return left + (arr_x - west) / span_x * w, bottom + (my - ms) / span_y * h

    return project_pt, project_geom


def polygons(geometry):
    if geometry.geom_type == 'Polygon':
        return [geometry]
    if geometry.geom_type in ('MultiPolygon', 'GeometryCollection'):
        return [p for g in geometry.geoms for p in polygons(g)]
    return []


def lines(geometry):
    if geometry.is_empty:
        return []
    if geometry.geom_type in ('LineString', 'LinearRing'):
        return [geometry]
    if hasattr(geometry, 'geoms'):
        return [line for part in geometry.geoms for line in lines(part)]
    return []


def geometry_data(geometry, min_area=5.0, keep_holes=True):
    vertices, triangles, rings = [], [], []
    for poly in polygons(geometry):
        # Exterior CCW / holes CW: side walls use the right-hand edge normal
        # consistently, regardless of the winding returned by GEOS operations.
        poly = orient(poly, sign=1.0)
        if poly.area < min_area:
            continue
        coords = []
        ends = []
        source_rings = [poly.exterior, *(poly.interiors if keep_holes else [])]
        for idx, ring in enumerate(source_rings):
            if idx > 0 and Polygon(ring).area < min_area:
                continue
            points = [[round(x, 1), round(y, 1)] for x, y in list(ring.coords)[:-1]]
            # Drop consecutive duplicate rounded coordinates.
            dedup = []
            for pt in points:
                if not dedup or dedup[-1] != pt:
                    dedup.append(pt)
            if len(dedup) > 1 and dedup[-1] == dedup[0]:
                dedup.pop()
            if len(dedup) < 3:
                continue
            coords.extend(dedup)
            ends.append(len(coords))
            rings.append(dedup)
        if not coords:
            continue
        index = mapbox_earcut.triangulate_float64(np.array(coords), np.array(ends, dtype=np.uint32))
        offset = len(vertices) // 2
        triangles.extend(int(n) + offset for n in index)
        vertices.extend(v for point in coords for v in point)
    return {'v': vertices, 'i': triangles, 'rings': rings}


def read_game_data(year=1444):
    script = (
        "const fs=require('fs'),vm=require('vm');"
        "const c=vm.createContext({console});"
        "for(const f of ['EUData.js','EUGeography.js'])"
        " vm.runInContext(fs.readFileSync('js/eu/'+f,'utf8'),c);"
        f"console.log(vm.runInContext('JSON.stringify({{geo:EUGeography.snapshot({year}),"
        "edges:EUGeography.book().edges,cards:EU_DATA.cards.cards,events:EU_DATA.events.cards})',c));"
    )
    return json.loads(subprocess.check_output(['node', '-e', script], cwd=ROOT))


def area_label(geometry, cities):
    main = max(polygons(geometry), key=lambda p: p.area)
    west, south, east, north = main.bounds
    candidates = [main.representative_point()]
    candidates.extend(
        Point(x, z)
        for x in np.linspace(west, east, 14)
        for z in np.linspace(south, north, 14)
        if main.contains(Point(x, z))
    )
    return max(
        candidates,
        key=lambda p: min(main.boundary.distance(p) * 1.7, min(p.distance(city) for city in cities)),
    )


def catmull_rom(pts, steps=8, closed=False):
    if len(pts) < 3:
        return pts[:]
    n = len(pts)
    out = []
    count = n if closed else n - 1
    for i in range(count):
        p0 = pts[(i - 1) % n] if closed else pts[max(0, i - 1)]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if closed else pts[min(n - 1, i + 2)]
        for s in range(steps):
            t = s / steps
            t2, t3 = t * t, t * t * t
            x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t
                       + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
                       + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
            y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t
                       + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
                       + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
            out.append([x, y])
    if not closed:
        out.append(pts[-1])
    return out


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
                if min(p.distance(city) for city in cities) < radius + 34 or not land.covers(p.buffer(radius)):
                    continue
                before, after = line.interpolate(max(0, at - 2)), line.interpolate(min(line.length, at + 2))
                peaks.append({
                    'x': round(p.x, 1), 'z': round(p.y, 1), 'r': radius,
                    'h': 13 + i % 7,
                    'rot': round(math.atan2(after.y - before.y, after.x - before.x), 3),
                })
        if not paths:
            raise ValueError(f'Empty ridge: {edge}')
        ridges.append({'from': edge['from'], 'to': edge['to'], 'paths': paths, 'peaks': peaks})
    print(f'Mountains ({len(ridges)} borders, {sum(len(r["peaks"]) for r in ridges)} peaks).')
    return ridges


def build_shared_layers(spec, world_land, antarctica, project_pt):
    west, east, south, north = spec['bounds']
    clip_mask = unary_union([world_land, antarctica]).buffer(-2.0)
    sea_borders = []
    for item in COORDS.get('seaBorders', []):
        raw = [list(project_pt(lon, lat)) for lon, lat in item['pts']]
        smooth = catmull_rom(raw, steps=7, closed=False) if len(raw) >= 3 else raw
        geom = LineString(smooth)
        if not clip_mask.is_empty:
            geom = geom.difference(clip_mask)
        for seg in lines(geom):
            if seg.length < 6:
                continue
            pts = [[round(x, 1), round(z, 1)] for x, z in seg.coords]
            sea_borders.append({
                'tier': item.get('tier', 'europe'),
                'pair': item.get('pair', []),
                'pts': pts,
            })

    sea_links = []
    for link in COORDS.get('seaLinks', []):
        x, z = project_pt(link['lon'], link['lat'])
        sea_links.append({
            'letter': link['letter'],
            'x': round(x, 1), 'z': round(z, 1),
            'extra': int(link.get('extra', 0)),
        })

    island_borders = []
    for ring in COORDS.get('islandBorders', []):
        raw = [list(project_pt(lon, lat)) for lon, lat in ring]
        smooth = catmull_rom(raw, steps=6, closed=True)
        island_borders.append([[round(x, 1), round(z, 1)] for x, z in smooth])

    trade_nodes = {}
    for node_id, meta in COORDS.get('tradeNodes', {}).items():
        x, z = project_pt(meta['lon'], meta['lat'])
        trade_nodes[node_id] = {
            'x': round(x, 1), 'z': round(z, 1),
            'maritime': bool(meta.get('maritime', False)),
            'distant': bool(meta.get('distant', False)),
        }

    sea_slots = {}
    for zone_name, (lon, lat) in COORDS.get('seaSlots', {}).items():
        x, z = project_pt(lon, lat)
        sea_slots[zone_name] = {'x': round(x, 1), 'z': round(z, 1)}

    # Europe frame bounds in projected units (used for default camera home view).
    eu_poly = Polygon([project_pt(lon, lat) for lon, lat in COORDS['europeMask']])
    ex0, ez0, ex1, ez1 = eu_poly.bounds

    land_data = [
        geometry_data(world_land, min_area=10.0),
        geometry_data(antarctica, min_area=30.0),
    ]
    coast_data = [
        geometry_data(world_land.buffer(18, quad_segs=3).simplify(8, preserve_topology=True), min_area=40.0),
        geometry_data(antarctica.buffer(22, quad_segs=3).simplify(14, preserve_topology=True), min_area=60.0),
    ]
    print(f'Shared: land pts={[len(d["v"])//2 for d in land_data]}, '
          f'coast pts={[len(d["v"])//2 for d in coast_data]}, '
          f'seaBorders={len(sea_borders)}, tradeNodes={len(trade_nodes)}.')
    return {
        'europeFrame': [round(ex0, 1), round(ez0, 1), round(ex1, 1), round(ez1, 1)],
        'land': land_data,
        'coast': coast_data,
        'seaBorders': sea_borders,
        'seaLinks': sea_links,
        'islandBorders': island_borders,
        'tradeNodes': trade_nodes,
        'seaSlots': sea_slots,
    }


def make_atlas(game, spec, world_land, europe_mask, project_pt, year):
    province_meta = game['geo']['provinces']
    region_to_board = {r['region']: r['id'] for r in COORDS['regions']}
    regions = {name: area['region'] for area in game['geo']['areas'] for name in area['provinces']}
    missing = sorted(set(province_meta) - set(COORDS['provinces']))
    if missing:
        raise SystemExit('Missing anchors: ' + ', '.join(missing))

    data = {
        'version': 3,
        'source': 'Natural Earth coast; unified Miller full-world atlas reviewed against the supplied 1444 board',
        'reviewSources': COORDS['reviewSources'],
        'projection': spec,
        'provinces': {}, 'areas': {}, 'areaTiles': {}, 'areaLabels': {},
        'territories': [], 'mountains': [], 'insets': [], 'hre': {},
    }

    eu_land = world_land.intersection(europe_mask)
    if not eu_land.is_valid:
        eu_land = eu_land.buffer(0)
    eu_names = [n for n in province_meta if regions[n] not in region_to_board]
    dist_names = [n for n in province_meta if regions[n] in region_to_board]

    added_islands = []

    # --- 1. Europe (100 playable Areas with Voronoi borders, mountains & HRE) ---
    eu_points = []
    for name in eu_names:
        lon, lat = COORDS.get('islands', {}).get(name, COORDS['provinces'][name])
        point = Point(*project_pt(lon, lat))
        if not eu_land.covers(point):
            distance = eu_land.distance(point)
            if distance < 32 and name not in COORDS.get('islands', {}):
                edge = nearest_points(eu_land, point)[0]
                shrunk = eu_land.buffer(-1)
                point = nearest_points(shrunk if not shrunk.is_empty else eu_land, edge)[0]
            else:
                patch = point.buffer(16, quad_segs=6)
                eu_land = unary_union([eu_land, patch])
                added_islands.append(patch)
        eu_points.append(point)
        data['provinces'][name] = {'x': round(point.x, 1), 'z': round(point.y, 1), 'board': 'europe'}

    owners = eu_names[:]
    for area, guides in COORDS.get('areaGuides', {}).items():
        members = [n for n in eu_names if province_meta[n]['area'] == area]
        if not members:
            continue
        for lon, lat in guides:
            point = Point(*project_pt(lon, lat))
            if not eu_land.covers(point):
                raise ValueError(f'Area guide is not on land: {area} {lon}, {lat}')
            nearest = min(
                members,
                key=lambda n: point.distance(Point(data['provinces'][n]['x'], data['provinces'][n]['z'])),
            )
            eu_points.append(point)
            owners.append(nearest)

    cells = voronoi_polygons(MultiPoint(eu_points), extend_to=eu_land.envelope.buffer(200), ordered=True)
    province_shapes, area_parts = {}, {}
    for name, cell in zip(owners, cells.geoms):
        province_shapes.setdefault(name, []).append(cell.intersection(eu_land))
    for name, shapes in province_shapes.items():
        tile = unary_union(shapes)
        data['provinces'][name].update(geometry_data(tile))
        area_parts.setdefault(province_meta[name]['area'], []).append(tile)
    eu_area_shapes = {area: unary_union(shapes) for area, shapes in area_parts.items()}
    for area, geometry in eu_area_shapes.items():
        tile = geometry_data(geometry)
        data['areaTiles'][area] = tile
        data['areas'][area] = tile['rings']
        members = [Point(data['provinces'][n]['x'], data['provinces'][n]['z'])
                   for n in eu_names if province_meta[n]['area'] == area]
        label = area_label(geometry, members)
        data['areaLabels'][area] = {'x': round(label.x, 1), 'z': round(label.y, 1), 'board': 'europe'}

    data['mountains'] = mountain_borders(eu_area_shapes, eu_points[:len(eu_names)], eu_land, game['edges'])
    imperial = [n for n in eu_names if province_meta[n].get('hre') is True]
    by_area = {}
    for name in imperial:
        by_area.setdefault(province_meta[name]['area'], []).extend(province_shapes[name])
    hre_shapes = {area: unary_union(parts) for area, parts in by_area.items()}
    empire = unary_union(list(hre_shapes.values()))
    data['hre'] = {
        'year': year, 'source': 'EU4/review/hre-boundary.md', 'provinces': imperial,
        'areas': {area: geometry_data(geometry) for area, geometry in hre_shapes.items()},
        'rings': geometry_data(empire)['rings'],
        'innerBorder': geometry_data(empire.difference(empire.buffer(-4))),
        'outerBorder': geometry_data(empire.buffer(6, join_style=2).difference(empire)),
    }

    # --- 2. Distant Continents (continuous globe land, bounded patches, no inset boxes) ---
    dist_land = world_land.difference(europe_mask)
    if not dist_land.is_valid:
        dist_land = dist_land.buffer(0)
    dist_points = []
    for name in dist_names:
        lon, lat = COORDS['provinces'][name]
        board = region_to_board[regions[name]]
        point = Point(*project_pt(lon, lat))
        if not dist_land.covers(point):
            distance = dist_land.distance(point)
            if distance < 55:
                edge = nearest_points(dist_land, point)[0]
                shrunk = dist_land.buffer(-2)
                cand = nearest_points(shrunk if not shrunk.is_empty else dist_land, edge)[0]
                point = cand if cand.distance(point) < 65 else edge
            else:
                patch = point.buffer(28, quad_segs=8)
                dist_land = unary_union([dist_land, patch])
                added_islands.append(patch)
        # Ensure tiny island anchors still yield a valid >= 5 area polygon.
        if not dist_land.covers(point.buffer(4)):
            patch = point.buffer(24, quad_segs=8)
            dist_land = unary_union([dist_land, patch])
            added_islands.append(patch)
        dist_points.append(point)
        data['provinces'][name] = {'x': round(point.x, 1), 'z': round(point.y, 1), 'board': board}

    dist_cells = voronoi_polygons(MultiPoint(dist_points), extend_to=dist_land.envelope.buffer(1000), ordered=True)
    dist_area_parts = {}
    for name, pt, cell in zip(dist_names, dist_points, dist_cells.geoms):
        tile = cell.intersection(pt.buffer(190, quad_segs=10)).intersection(dist_land)
        if tile.is_empty or tile.area < 20:
            tile = pt.buffer(28, quad_segs=8)
        data['provinces'][name].update(geometry_data(tile, min_area=5.0))
        dist_area_parts.setdefault(province_meta[name]['area'], []).append((tile, pt, data['provinces'][name]['board']))

    for area, items in dist_area_parts.items():
        geometry = unary_union([t for t, _, _ in items])
        board = items[0][2]
        tile = geometry_data(geometry, min_area=5.0)
        data['areaTiles'][area] = tile
        data['areas'][area] = tile['rings']
        members = [pt for _, pt, _ in items]
        label = area_label(geometry, members)
        data['areaLabels'][area] = {'x': round(label.x, 1), 'z': round(label.y, 1), 'board': board}

    # --- 3. Empty distant Territory areas (circled 1/2/3 nodes on the road graph) ---
    terr_coords = COORDS.get('territories', {})
    for area in game['geo']['areas']:
        if area.get('provinces') or not area.get('distant'):
            continue
        aname = area['name']
        if aname not in terr_coords:
            raise SystemExit(f'Missing territory anchor: {aname}')
        lon, lat = terr_coords[aname]
        x, z = project_pt(lon, lat)
        data['territories'].append({
            'name': aname,
            'x': round(x, 1), 'z': round(z, 1),
            'territory': int(area.get('territory') or 1),
            'gold': bool(area.get('gold', False)),
            'port': bool(area.get('ports')),
            'board': region_to_board.get(area['region'], 'america'),
        })

    print(f'Side {year}: {len(data["provinces"])} provinces, {len(data["areas"])} areas, '
          f'{len(data["territories"])} territories.')
    return data, added_islands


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
        crop = im.crop((round(x + 100), round(y + 113), round(x + 306), round(y + 214)))
        filename = card['group'].lower() + '.jpg'
        crop.save(art_dir / filename, quality=92)
        catalog[card['title']] = 'assets/eu/art/' + filename
    event_titles = [
        'Comet Sighted', 'Black Army of Hungary', 'Imperial Intervention', 'Revolts', 'Disputed Succession', 'Plague', 'The Peasants’ War', 'Border Friction', 'Burgundian Succession Crisis', 'Disloyal Allies',
        'Nobles Demand Privileges', 'Unhappy Artisans', 'Unhappy Peasants', 'Heretics', 'The Renaissance!', 'Religious Zeal', 'Death of Charles the Bold', 'The Neapolitan Succession', 'The Printing Press', 'Tatar Raids I',
        'Struggle for Novgorod', 'Fate of the Crimean Khanate', 'The Hungarian Throne', 'The Italian Wars I', 'Council of Florence', 'Rise of the Purple Phoenix', 'Iberian Wedding', 'Christopher Columbus', 'Death of Adolf VIII', 'Fate of the Kalmar Union',
        'Wars of the Roses', 'The Lollard Heresy', "End of Hundred Years' War", 'Claim to Throne of Naples', 'Anatolian Relations', 'A Common Enemy', 'Russian Orthodox Church', 'The Pomjestija Reform', 'Land Reclamation', 'Dutch Renaissance',
        'Veneto-Turkish Conflict', 'Rise of Safavid Persia', 'The Pazzi Conspiracy', 'Nepotism of the Borgias', 'Successor of Władysław III', 'Polish Golden Age', 'The Duke of Coimbra', 'Casa da Índia', 'The Fate of Neumark', 'Succession of Stettin',
        'A Swedish Pretender', 'The Kalmar Recess', 'Tallest Church in the World', '99% Trade Efficiency', 'The Ambrosian Republic', 'Aegean Tension',
    ]
    im = Image.open(ROOT / 'EU4/События первой эпохи.png')
    for i, title in enumerate(event_titles):
        x, y = (i % 10) * im.width / 10, (i // 10) * im.height / 7
        crop = im.crop((round(x + 30), round(y + 87), round(x + 345), round(y + 224)))
        filename = f'event-{i + 1:02d}.jpg'
        crop.save(art_dir / filename, quality=92)
        catalog[title] = 'assets/eu/art/' + filename
    (ROOT / 'js/eu/EUCardArt.js').write_text(
        '// Original artwork cropped from the supplied EU4 sheets; never substitutes another card face.\n'
        'const EU_CARD_ART = ' + json.dumps(catalog, ensure_ascii=False, indent=2) + ';\n'
    )
    print(f'Artwork: {len(catalog)} original illustrations.')


def main():
    if not COAST.exists():
        raise SystemExit('Missing tools/eu-atlas-coastline.json (Natural Earth land).')
    raw_land = shape(json.loads(COAST.read_text()))
    if not raw_land.is_valid:
        raw_land = raw_land.buffer(0)

    proj = COORDS['projection']
    spec = {
        'id': proj.get('id', 'miller'),
        'bounds': [proj['west'], proj['east'], proj['south'], proj['north']],
        'frame': [proj['left'], proj['bottom'], proj['right'], proj['top']],
    }
    project_pt, project_geom = make_projector(spec)

    # Split Antarctica (< -58 deg) from the rest of the globe so the renderer can
    # give it its icy cartographic tint and peak checks stay scoped to land[0].
    west, east, south, north = spec['bounds']
    non_ant_deg = unary_union([p for p in polygons(raw_land) if p.bounds[3] >= -58]).intersection(
        box(west, -58, east, north)
    )
    ant_deg = unary_union([p for p in polygons(raw_land) if p.bounds[3] < -58]).intersection(
        box(west, south, east, -58)
    )

    world_land = transform(project_geom, non_ant_deg)
    antarctica = transform(project_geom, ant_deg)
    if not world_land.is_valid:
        world_land = world_land.buffer(0)
    if not antarctica.is_valid:
        antarctica = antarctica.buffer(0)

    # Simplify outside Europe very slightly to keep EUAtlasData.js compact while
    # keeping full 1:50m European coastlines sharp.
    eu_mask_deg = Polygon(COORDS['europeMask'])
    europe_mask = transform(project_geom, eu_mask_deg.segmentize(1.0))
    outer = world_land.difference(europe_mask).simplify(5.0, preserve_topology=True)
    inner = world_land.intersection(europe_mask)
    world_land = unary_union([inner, outer])
    if not world_land.is_valid:
        world_land = world_land.buffer(0)
    antarctica = antarctica.simplify(10.0, preserve_topology=True)

    game_1444 = read_game_data(1444)
    game_1618 = read_game_data(1618)
    data_1444, islands_1444 = make_atlas(game_1444, spec, world_land, europe_mask, project_pt, 1444)
    data_1618, islands_1618 = make_atlas(game_1618, spec, world_land, europe_mask, project_pt, 1618)

    if islands_1444 or islands_1618:
        world_land = unary_union([world_land, *islands_1444, *islands_1618])
        if not world_land.is_valid:
            world_land = world_land.buffer(0)

    shared = build_shared_layers(spec, world_land, antarctica, project_pt)
    data_1444.update(shared)
    # 1618 shares the immutable physical globe (land, coast, seaBorders, tradeNodes);
    # EUMap.build() copies them when switching sides.
    data_1444['sides'] = {'1618': data_1618}

    code = (
        '// Generated by tools/make-eu-atlas.py. Display geometry only; no rules.\n'
        'const EU_ATLAS = ' + json.dumps(data_1444, ensure_ascii=False, separators=(',', ':')) + ';\n'
        'if (typeof module !== "undefined") module.exports = EU_ATLAS;\n'
    )
    out_path = ROOT / 'js/eu/EUAtlasData.js'
    out_path.write_text(code)
    print(f'Wrote {out_path.name}: {out_path.stat().st_size / 1048576:.2f} MB')
    if '--skip-art' not in sys.argv:
        extract_art(game_1444)


if __name__ == '__main__':
    main()
