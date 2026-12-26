// FSView.js — the board of Forbidden Stars in 3D.
//
// The systems are square tiles on the ground of the location: every tile is
// drawn (DynamicTexture) with its four areas, the worlds and their values,
// the gold borders and the hex of the order tokens. The pieces are markers:
// the units of the players, the structures, the objective tokens, the order
// tokens and the warp storms.
//
// The view only draws the state it is given — it decides nothing (the rules
// engine and the server do that).

// The metrics of the board before the first state arrives.
function view_metrics_fallback(app) {
    return {
        originX: (app.location.width - FSView.TILE * 3) / 2,
        originY: (app.location.height - FSView.TILE * 4) / 2,
        cx: app.location.width / 2,
        cy: app.location.height / 2,
    };
}

// The colour of the body of a die: the face is drawn on top of it.
function fsDieColor(face) {
    return ({
        att: '#b8513a',
        def: '#3f6fb2',
        morale: '#d8b23c',
        blank: '#5c6470',
    })[face] || '#5c6470';
}

// Individually art-directed surface recipes for the 91 unique world names in
// the system sheets. Tile-scoped overrides are used where a repeated name has
// a different illustration (notably Grindis and the two Leviathan views).
// The last fields place and orient each landmark; neither faction nor resource
// values influence the visual recipe.
function fsPlanetKey(name) {
    return String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
const fsPlanetRecipe = (type, base, light, land, shadow, accent, motif, x, y, angle) =>
    ({ type, base, light, land, shadow, accent, motif, x, y, angle });
const FS_PLANET_PROFILES = Object.freeze({
    'alco': fsPlanetRecipe('hive','#424950','#b6aa8c','#77766d','#111820','#ff9a57','city-core',.53,.24,-.18),
    'smgrna': fsPlanetRecipe('terran','#12536f','#d8e5d4','#748a4d','#081a28','#b7d3ce','continent-west',.32,.36,-.3),
    'awoda': fsPlanetRecipe('hive','#3d454f','#a69c87','#8b8578','#080d13','#ee895a','city-fractured',.48,.46,.35),
    'et glor bh': fsPlanetRecipe('terran','#163c54','#a8b8b2','#77735e','#081622','#b6d7dc','ice-channel',.57,.53,-.25),
    'hiveo': fsPlanetRecipe('hive','#3b4144','#cfb899','#858177','#10151a','#fa8b3f','city-radial',.5,.23,.35),
    'zandirea': fsPlanetRecipe('polar','#31556a','#ecede3','#8ca39b','#081522','#cde5ec','polar-broken',.49,.48,.12),
    'grindis': fsPlanetRecipe('hive','#20252c','#c0b7a8','#87827a','#070b10','#f36e45','city-broken',.5,.48,.72),
    'ferricus': fsPlanetRecipe('volcanic','#281e26','#9d4638','#5a4140','#090d15','#ff6037','forge-nodes',.66,.42,-.54),
    'darutha': fsPlanetRecipe('organic','#3a493b','#b2a36e','#7d8050','#0a1720','#9bd4dc','spiral-seas',.52,.49,-.38),
    'tyllerca': fsPlanetRecipe('terran','#164f6d','#d1c8a0','#6d8a58','#081a2b','#94cbd9','broken-continents',.52,.58,.17),
    'gorm': fsPlanetRecipe('organic','#41503b','#b0a16d','#77734c','#10171b','#a2cdd6','looping-seas',.45,.48,.45),
    'oolith': fsPlanetRecipe('ocean','#075974','#8bc4ca','#3d94a4','#061d2d','#d1e6df','ocean-gyres',.52,.54,-.32),
    'barracha': fsPlanetRecipe('volcanic','#39302d','#d6cbbb','#837b70','#151119','#e7694b','ash-vortex',.59,.5,-.55),
    'gowarga': fsPlanetRecipe('organic','#414737','#d1c18b','#7c7b50','#10171b','#a9d7df','spiral-seas',.48,.51,.28),
    'twyll': fsPlanetRecipe('terran','#1b5570','#d7d1a5','#78925c','#091a28','#a7d5db','continents-north',.43,.4,-.22),
    'ymnirn': fsPlanetRecipe('organic','#214657','#bd9c70','#786748','#081924','#9cdeeb','parallel-ridges',.49,.58,-.1),
    'brimth': fsPlanetRecipe('rocky','#51493f','#d3c6ad','#8d8272','#15171a','#e3d8c4','wind-shelves',.48,.51,-.68),
    'naraka': fsPlanetRecipe('volcanic','#2a191a','#b45432','#5a2f27','#0c0a0e','#ff7a2e','lava-limb',.75,.5,-.42),
    'luddry': fsPlanetRecipe('organic','#593b34','#ba765d','#8a634c','#160f14','#e38b56','concentric-ridges',.53,.58,.12),
    'golloch': fsPlanetRecipe('rocky','#534e45','#d3c8bc','#90816d','#17171b','#d8d1ca','ash-diagonal',.47,.5,-.62),
    'esmyr': fsPlanetRecipe('ocean','#086078','#b8dfe1','#4193a2','#061a2d','#d9f1f1','current-fan',.66,.36,.22),
    'awron': fsPlanetRecipe('organic','#562d32','#cc7758','#8f4a45','#160e18','#ed9a58','machine-spiral',.5,.48,.1),
    'tiltora': fsPlanetRecipe('terran','#15557a','#d2d5b3','#718c58','#071a2a','#b9e0dc','continent-south',.52,.66,-.18),
    'amunketh': fsPlanetRecipe('rocky','#70604a','#d1b887','#9b825c','#21191a','#eee0b8','folded-dunes',.47,.5,-.32),
    'eisen': fsPlanetRecipe('terran','#354f5a','#d7dbd4','#72816e','#101923','#c3dce5','ice-bands-islands',.54,.54,-.42),
    'dysunn': fsPlanetRecipe('storm','#155273','#d5e5e4','#75b5c1','#061928','#f0f2e8','great-maelstrom',.62,.43,-.24),
    'uzbull': fsPlanetRecipe('dwarf','#31566d','#c9c7b0','#82915d','#111722','#c7e0e4','continent-ragged',.42,.48,.48),
    'gelida': fsPlanetRecipe('gas','#347caa','#d9eced','#a5d0d7','#102944','#f5f4ec','giant-bands',.42,.48,-.48),
    'zaridge': fsPlanetRecipe('terran','#18516b','#cfcea8','#748a54','#091b29','#bedbe0','three-continents',.54,.5,.16),
    'the vault of st antounus': fsPlanetRecipe('rocky','#665045','#d0b278','#aa7752','#17151a','#e5a45c','folded-crater',.52,.5,.3),
    'emilien': fsPlanetRecipe('craftworld','#215a66','#a9dbcb','#478a87','#081b27','#edb65d','wraithbone-spine',.5,.48,-.5),
    'lycium': fsPlanetRecipe('rocky','#514c44','#ded7c7','#999084','#17171a','#e8e0d0','ash-ribbon',.52,.52,-.35),
    'isgil': fsPlanetRecipe('rocky','#67503e','#dbbd8d','#a4865a','#1a1717','#e6cf9f','dry-folds',.47,.48,-.72),
    'sunken': fsPlanetRecipe('craftworld','#285360','#9ed3c4','#4a8585','#071923','#e6c57a','wraithbone-branches',.51,.48,.28),
    'carrion': fsPlanetRecipe('rocky','#755e43','#d8c197','#aa8f68','#201b19','#e2cba2','sand-arcs',.47,.47,-.28),
    'andelis': fsPlanetRecipe('ringed','#394b54','#b5a48b','#746f61','#111820','#c9c4b3','industrial-ring',.53,.5,-.3),
    'aelonia': fsPlanetRecipe('terran','#174869','#d4ddce','#7f925c','#071725','#cae2e1','coastal-shelves',.47,.5,.34),
    'tarcerus': fsPlanetRecipe('ocean','#0d5975','#e4eeee','#66a3b3','#061925','#eff4f0','polar-storm',.54,.45,-.18),
    'albrechts hold': fsPlanetRecipe('terran','#25506a','#c1c5b5','#718457','#0b1b28','#d5e2df','fractured-coasts',.55,.46,.48),
    'lemmos': fsPlanetRecipe('ice','#3e5967','#d2dad6','#8a9893','#0b1821','#e6ece5','ice-tongues',.48,.51,.24),
    'an torren tooth': fsPlanetRecipe('belted','#575149','#c1b9a7','#817664','#141519','#99cbd3','impact-basin-debris',.67,.62,-.45),
    'umar': fsPlanetRecipe('rocky','#5c5245','#c9b997','#968365','#171719','#e3cfaa','ridge-scar',.42,.43,.36),
    'goliath ed ia': fsPlanetRecipe('organic','#3b453c','#bca06d','#81764e','#11171a','#df8d63','tooth-spires',.49,.5,-.2),
    'echolysis': fsPlanetRecipe('terran','#586568','#d8e0d8','#78855c','#111b20','#ea8959','bright-nodes-coasts',.28,.58,.2),
    'tolgorin': fsPlanetRecipe('rocky','#5c5444','#d5c9ad','#95866d','#171719','#e8d4b4','impact-basin-debris',.67,.62,-.45),
    'murdur': fsPlanetRecipe('organic','#53453c','#a87553','#765345','#161519','#e79a60','burnt-rifts',.62,.58,.4),
    'ayotun': fsPlanetRecipe('organic','#344c3e','#b6a274','#778153','#0c191a','#d3946c','veined-delta',.48,.5,-.25),
    'caerfridous': fsPlanetRecipe('terran','#19506a','#d4d6c5','#748c61','#081924','#c1deda','land-water-braid',.52,.52,.42),
    'quiris': fsPlanetRecipe('organic','#593d4b','#c98b9b','#8d596b','#17111d','#61c4db','eye-spiral',.55,.68,-.48),
    'gormine': fsPlanetRecipe('rocky','#635646','#d5c093','#948064','#1b1818','#e9cc8a','ash-channels',.49,.51,-.2),
    'zul': fsPlanetRecipe('rocky','#4b4d4a','#d7d5ca','#958f83','#15171b','#92c5db','deep-craters',.53,.66,-.2),
    'zathra': fsPlanetRecipe('organic','#563c48','#c58c9c','#865467','#17101c','#62bfd4','eye-spiral',.52,.68,-.42),
    'fendris': fsPlanetRecipe('acid','#77743b','#d0c65d','#a6a04a','#25261c','#dce477','sulfur-storm',.54,.43,-.4),
    'isthar': fsPlanetRecipe('ice','#60696c','#d8ddd4','#9ca7a4','#14191c','#74b7c5','solid-ice',.5,.51,.08),
    'carnac': fsPlanetRecipe('necronCity','#4c5940','#b0a176','#777d55','#15201e','#66d4bd','necropolis-rings',.69,.51,.12),
    'genesteal': fsPlanetRecipe('organic','#84764b','#c4b16c','#9b8751','#27231d','#bbd07a','boundary-vortex',.3,.28,-.28),
    'pyrrhia': fsPlanetRecipe('necron','#263c4b','#9ca9ad','#536772','#0a1720','#71dcd0','broken-machine-plates',.48,.47,.26),
    'chrysten': fsPlanetRecipe('ice','#20272c','#e0e2de','#a9b2af','#070b11','#eff2ed','white-crags',.5,.46,-.48),
    'sarder': fsPlanetRecipe('ringed','#15566b','#d5d5ba','#798f65','#0a1724','#d9c5a1','ringed-continents',.48,.48,-.25),
    'tilly iv': fsPlanetRecipe('gas','#426d91','#e5eff2','#adc9d3','#172839','#f5f5f0','vertical-bands',.5,.5,.08),
    'aun sol': fsPlanetRecipe('gas','#586b65','#d8ded2','#97a492','#172023','#e9ac6d','spiral-cyclone',.38,.32,-.36),
    'haamus foor': fsPlanetRecipe('terran','#3b5960','#dbe2d5','#72885e','#111c22','#d9b187','shadowed-continents',.38,.5,-.18),
    'tanoco': fsPlanetRecipe('storm','#0d4772','#d7e9f4','#558fbd','#061729','#f5d897','night-terminator',.48,.5,.12),
    'tanvonne': fsPlanetRecipe('volcanic','#321f24','#d18a55','#784548','#100e14','#ff9a4e','crater-lava-field',.45,.54,.2),
    'charus': fsPlanetRecipe('rocky','#46505b','#a7abb0','#647785','#11171d','#7872a3','folded-blue-ridge',.36,.48,-.52),
    'hive fleet leviathan': fsPlanetRecipe('bioship','#42283c','#ad6c7d','#76505c','#120f18','#56d6c8','bioship-anatomy',.52,.5,-.25),
    'galedon': fsPlanetRecipe('rocky','#756343','#ddc686','#aa9569','#221d18','#d6b775','great-rift',.54,.48,.57),
    'st antouns dock': fsPlanetRecipe('hive','#273645','#b2a782','#69727a','#080f17','#e0bd67','concentric-megacity',.38,.3,.15),
    'delwidar': fsPlanetRecipe('ice','#68766e','#d2d3c4','#a0a68c','#151a1a','#b5ed87','mottled-ice',.55,.48,.1),
    'salissa': fsPlanetRecipe('terran','#1c4a61','#d6e2dc','#71876c','#071722','#d39b5b','cloud-continent',.45,.66,.2),
    'talferin': fsPlanetRecipe('belted','#5b4037','#d7a56d','#a47855','#170e14','#d6c5a1','wire-cage-craters',.48,.52,-.4),
    'annilus': fsPlanetRecipe('rocky','#4e4b38','#c4bb8b','#88835f','#121617','#d5cb9b','corrugated-basins',.5,.48,.32),
    'xana ii': fsPlanetRecipe('hive','#514b3d','#d3b879','#978266','#171615','#f4b45f','radial-city',.52,.54,-.32),
    'salusa': fsPlanetRecipe('necron','#384044','#aeb2ad','#727b78','#101518','#26cbd6','cyan-scar',.37,.3,.34),
    'cultov isibini': fsPlanetRecipe('gas','#514466','#c8b9dc','#8b7ca3','#121520','#b8d9ed','horizontal-bands',.48,.37,-.1),
    'thar': fsPlanetRecipe('necron','#414549','#b1b3ac','#777b79','#111519','#20cbd9','cyan-impact',.53,.3,-.25),
    'candevir': fsPlanetRecipe('ocean','#155768','#82bdad','#518a83','#071922','#a48bc3','dark-teal-flecks',.55,.52,.3),
    'machtraumung': fsPlanetRecipe('volcanic','#a64e24','#f4bd42','#d98a29','#25151a','#f9df72','orbital-forge',.5,.5,-.55),
    'hammerhand opis': fsPlanetRecipe('necron','#152c4b','#aebdcb','#536d86','#070f20','#26bcd9','cyan-circuits',.78,.38,.15),
    'sylvaris': fsPlanetRecipe('volcanic','#542b2d','#cc795a','#934d43','#140d15','#7ee2f2','blue-hotspot',.58,.55,.24),
    'sulymaan': fsPlanetRecipe('volcanic','#a95527','#f0bc45','#d58a2c','#27191a','#f4d96c','orbital-forge',.47,.51,.58),
    'sulus omega': fsPlanetRecipe('organic','#593747','#c28e9b','#8e6371','#160f19','#e2b4be','marbled-red',.5,.5,-.32),
    'runux 2': fsPlanetRecipe('necron','#333a3b','#a5a092','#67685f','#0e1418','#71c7d4','etched-circles',.44,.37,.22),
    'antique sanctuary': fsPlanetRecipe('terran','#25495b','#c6d5ca','#75865a','#0a1721','#b5d4df','green-blue-continents',.45,.52,.28),
    'seculus arca': fsPlanetRecipe('rocky','#5d4e39','#c4a470','#94805f','#141415','#d6b873','black-filigree',.52,.5,-.18),
    'fidis alte': fsPlanetRecipe('volcanic','#4b2833','#c86559','#9b4760','#0f0d15','#f0a443','molten-mottling',.45,.49,.25),
    'poenitentiarium': fsPlanetRecipe('terran','#3d573b','#a7b67b','#778a50','#101a18','#8eb5b0','mottled-green-continents',.52,.49,-.2),
    'evarium': fsPlanetRecipe('rocky','#564546','#c1a4a3','#8e7774','#151316','#b98791','cratered-shadow',.58,.4,.32),
    'indictum': fsPlanetRecipe('organic','#563b54','#d38bb3','#945c87','#15101c','#edb9dc','violet-veins',.42,.5,-.25),
    'aterarium 10': fsPlanetRecipe('terran','#154c78','#9bbfc1','#5a8290','#071721','#4d9fd2','blue-water-coasts',.52,.52,.2),
    'xantides': fsPlanetRecipe('ice','#645a79','#e2d9e7','#aaa1ba','#191723','#d8d0eb','moon-and-frost',.4,.52,-.25),
    '2b grindis': fsPlanetRecipe('hive','#20242a','#c4bcae','#827f79','#080b10','#e77d48','city-broken',.31,.5,-.32),
    '3b grindis': fsPlanetRecipe('hive','#272d32','#d0c9bb','#949087','#090d12','#e7633b','city-grid',.56,.48,.17),
    '15a hive fleet leviathan': fsPlanetRecipe('bioship','#442a40','#bb7484','#815765','#120f18','#5ad8cb','bioship-forward',.48,.48,-.24),
    '15b hive fleet leviathan': fsPlanetRecipe('bioship','#35233a','#a65f76','#714e63','#100e17','#43c8c5','bioship-trailing',.62,.52,.46),
});
function fsPlanetProfile(name, tile) {
    const scoped = tile ? FS_PLANET_PROFILES[fsPlanetKey(tile + ' ' + name)] : null;
    return scoped || FS_PLANET_PROFILES[fsPlanetKey(name)] || null;
}

// A soft cloud puff: a radial falloff instead of a hard ellipse. Overlapping
// puffs of this kind make a cloud with a feathered edge, so weather can be
// bright enough to see moving without ever becoming a painted sticker.
function fsRgba(hex, alpha) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '#ffffff'));
    if (!m) return 'rgba(247,253,255,' + alpha + ')';
    const n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
}

function fsCloudPuff(ctx, x, y, rx, ry, rot, color, alpha) {
    // The falloff is round in the puff's OWN space: the ellipse is scaled
    // before the gradient is drawn. A circular gradient clipped by a wide
    // ellipse kept full opacity at its short edges and turned every cloud into
    // a hard-edged stick.
    const r = Math.max(1, Math.max(rx, ry));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.scale(rx / r, ry / r);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, fsRgba(color, alpha));
    g.addColorStop(.36, fsRgba(color, alpha * .72));
    g.addColorStop(.68, fsRgba(color, alpha * .28));
    g.addColorStop(1, fsRgba(color, 0));
    ctx.globalAlpha = 1; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

// A landmass is a closed, softly broken coastline: a ring of uneven radial
// points joined by quadratic curves. The same points are reused for the fill,
// the shadow under it and its rim, so the shape never drifts between passes.
// Lighten or darken a hex colour without a dependency on the UI palette.
function fsShade(hex, k) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '#888888'));
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const mix = k >= 1 ? 255 : 0, t = k >= 1 ? Math.min(1, k - 1) : Math.min(1, 1 - k);
    const ch = shift => Math.round((((n >> shift) & 255) * (1 - t)) + mix * t);
    return 'rgb(' + ch(16) + ',' + ch(8) + ',' + ch(0) + ')';
}

function fsLandPoints(rand, x, y, scale, angle, aspect, segments) {
    // A coastline, not a potato. Three low harmonics give the broad shape; a
    // raised cape and a drowned bay opposite it give the continent a direction;
    // the high harmonics and small per-point jitter break the silhouette into
    // the inlets and headlands that make land readable at token size.
    const n = segments || 30, pts = [], a0 = angle || 0, squash = aspect == null ? .7 : aspect;
    const p1 = rand() * Math.PI * 2, p2 = rand() * Math.PI * 2, p3 = rand() * Math.PI * 2;
    const armAt = rand() * Math.PI * 2, bayAt = armAt + Math.PI * (.72 + rand() * .35);
    const angDiff = a => {
        let d = (a % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        return d > Math.PI ? d - Math.PI * 2 : d;
    };
    for (let i = 0; i < n; i++) {
        const rel = i / n * Math.PI * 2;
        let wobble = 1 + Math.cos(rel + p1) * .21 + Math.cos(rel * 2 + p2) * .14
            + Math.sin(rel * 3 + p3) * .09;
        // One long arm and one deep bay, both with soft shoulders.
        wobble += Math.exp(-Math.pow(angDiff(rel - armAt) / .42, 2)) * (.26 + rand() * .08);
        wobble -= Math.exp(-Math.pow(angDiff(rel - bayAt) / .38, 2)) * (.16 + rand() * .06);
        // Crenulated coast: fine capes and small inlets, never a smooth oval.
        wobble += Math.sin(rel * 9 + p1 * 1.7) * .055 + Math.sin(rel * 14 + p2) * .038
            + Math.sin(rel * 23 + p3 * 1.3) * .022;
        wobble += (rand() - .5) * .075;
        const r = scale * Math.max(.42, wobble);
        pts.push([x + Math.cos(a0 + rel) * r, y + Math.sin(a0 + rel) * r * squash]);
    }
    return pts;
}

// Where landmasses may stand: separated blobs keep their own coastlines instead
// of piling into one many-coloured smear when two recipes meet.
function fsLandSpots(rand, count, R, size, minS, maxS, existing) {
    const out = existing ? existing.slice() : [];
    for (let i = 0; i < count; i++) {
        let best = null;
        for (let k = 0; k < 28; k++) {
            const s = minS + rand() * (maxS - minS);
            const x = 30 + rand() * (size - 60), y = 30 + rand() * (size - 60);
            if (Math.hypot(x - R, y - R) > R - s * .9 - 14) continue;
            let gap = Infinity;
            for (const p of out) gap = Math.min(gap, Math.hypot(x - p.x, y - p.y) - (s + p.s) * .62);
            if (gap > 8) { best = { x, y, s }; break; }
            if (!best) best = { x, y, s };
        }
        if (best) out.push(best);
    }
    return out;
}

// The main landmass of a world starts near the limb instead of the middle:
// a coast that runs out of view reads as a continent on a globe, not as an
// island floating in the sea.
function fsMainSpot(rand, R, minFrac, maxFrac) {
    const a = rand() * Math.PI * 2;
    // Far enough out that the main landmass runs over the limb: a complete
    // oval in the middle of the sea reads as an island or an asteroid, while a
    // coast that continues beyond the globe reads as a continent.
    const d = R * (.46 + rand() * .16);
    return {
        x: R + Math.cos(a) * d,
        y: R + Math.sin(a) * d * .92,
        s: R * (minFrac + rand() * (maxFrac - minFrac)),
    };
}

/** @typedef {{ x: number, y: number, s: number, angle?: number, aspect?: number, single?: boolean, simple?: boolean, color?: string }} LandPlanSpot */

// One seeded landform on the disc. Coordinates are normalized to the globe;
// small bounded jitter avoids stamp-like layouts without changing a world's map
// between redraws.
function fsLandPlanSpot(rand, R, u, v, size, aspect, angle, single, color) {
    return {
        x: R + R * (u + (rand() - .5) * .035),
        y: R + R * (v + (rand() - .5) * .035),
        s: R * size * (.94 + rand() * .12),
        angle: (angle || 0) + (rand() - .5) * .55,
        aspect: aspect == null ? .62 : aspect + (rand() - .5) * .08,
        single: single !== false,
        simple: false,
        color,
    };
}

// Named blue-water worlds keep their own coastline composition. A motif may
// call for a broad western land, a split pair, an island chain, or several
// continents; defaulting every survey to one limb-spanning blob erased those
// distinctions. Coordinates are normalized to the disc and the small seeded
// jitter keeps the same world stable while avoiding stamp-like geometry.
function fsTerraLandPlan(rand, R, motif) {
    const a = motif || '';
    const spot = (u, v, size, aspect, angle, single, color) =>
        fsLandPlanSpot(rand, R, u, v, size, aspect, angle, single, color);
    switch (a) {
        case 'continent-west':
            // Smgrna's broad western supercontinent covers nearly the whole
            // face; the signature pass cuts one small inland lake into it.
            return [spot(-.08, 0, 1.18, .94, -.24, false)];
        case 'ice-channel':
            return [spot(-.38, .03, .20, .72, -.18), spot(.38, -.02, .20, .68, .2)];
        case 'broken-continents':
            return [spot(-.43, -.30, .17, .62, -.5), spot(.17, -.39, .17, .58, .25),
                spot(.44, .25, .16, .70, -.3), spot(-.13, .43, .15, .62, .45)];
        case 'continents-north':
            return [spot(-.39, -.30, .19, .62, -.15), spot(.39, -.26, .19, .65, .3),
                spot(.02, .43, .11, .72, -.5)];
        case 'continent-south':
            return [spot(-.02, .33, .39, .57, .25, false),
                spot(-.34, -.39, .12, .68, -.3), spot(.31, -.35, .13, .62, .4)];
        case 'ice-bands-islands': {
            // Eisen is a true archipelago: a golden-angle field of islands,
            // individually seeded rather than five larger blobs. Each island
            // is big enough to read as land at board zoom; the count trades
            // against island size so the sea stays open water.
            const total = 25, phase = rand() * Math.PI * 2, islands = [];
            for (let i = 0; i < total; i++) {
                const angle = phase + i * 2.399963229728653;
                const distance = R * (.08 + .82 * Math.sqrt((i + .5) / total));
                islands.push({
                    x: R + Math.cos(angle) * distance + (rand() - .5) * 5,
                    y: R + Math.sin(angle) * distance * .88 + (rand() - .5) * 5,
                    s: R * (.028 + rand() * .026),
                    angle: angle + (rand() - .5) * 1.1,
                    aspect: .46 + rand() * .4,
                    single: true, simple: true,
                    color: i % 11 === 0 ? 'accent' : i % 5 === 0 ? 'light' : 'land',
                });
            }
            return islands;
        }
        case 'three-continents':
            return [spot(-.40, -.22, .205, .67, -.2, true, 'land'),
                spot(.40, -.19, .20, .62, .35, true, 'accent'),
                spot(.01, .41, .21, .70, -.15, true, 'light')];
        case 'coastal-shelves':
            return [spot(-.40, .13, .22, .42, -.35), spot(.40, -.10, .22, .44, .34)];
        case 'fractured-coasts':
            return [spot(-.40, -.31, .16, .62, -.35), spot(.31, -.38, .16, .58, .3),
                spot(.42, .31, .15, .67, -.2), spot(-.27, .39, .14, .60, .5)];
        case 'bright-nodes-coasts':
            return [spot(.31, -.03, .25, .59, .3), spot(-.32, -.23, .13, .67, -.5),
                spot(-.20, .34, .11, .62, .2), spot(-.46, .08, .10, .7, -.2)];
        case 'land-water-braid':
            return [spot(-.02, -.35, .28, .36, -.1), spot(.04, .01, .30, .34, .12),
                spot(-.01, .37, .27, .37, -.08)];
        case 'shadowed-continents':
            return [spot(-.40, -.13, .23, .56, -.24), spot(.40, .13, .21, .72, .3)];
        case 'cloud-continent':
            return [spot(.22, .25, .43, .58, -.26, false),
                spot(-.34, -.28, .13, .72, .2), spot(-.32, .34, .11, .65, -.4)];
        case 'industrial-ring':
            return [spot(-.38, -.12, .17, .62, -.25), spot(.38, -.12, .17, .62, .25),
                spot(0, .40, .16, .70, -.1)];
        case 'ringed-continents':
            return [spot(-.42, -.18, .13, .66, -.2), spot(-.13, .16, .13, .68, .25),
                spot(.19, -.13, .14, .62, -.28), spot(.44, .16, .12, .70, .3)];
        case 'green-blue-continents':
            return [spot(-.40, -.12, .22, .62, -.25, true, 'land'),
                spot(.40, .11, .22, .68, .28, true, 'accent')];
        case 'mottled-green-continents':
            return [spot(-.38, -.29, .155, .67, -.3), spot(.28, -.35, .155, .60, .35),
                spot(.40, .25, .15, .72, -.2), spot(-.19, .38, .14, .62, .45)];
        case 'blue-water-coasts':
            return [spot(-.46, -.27, .12, .66, -.25), spot(-.20, .19, .13, .60, .25),
                spot(.12, -.27, .14, .68, -.1), spot(.46, .03, .12, .62, .35),
                spot(.14, .42, .11, .7, -.35)];
        default:
            return null;
    }
}

// Dry worlds have plateaus and shelves rather than oceanic continents. Their
// landforms still follow the survey cue, but not the same limb-spanning outline.
function fsRockyLandPlan(rand, R, motif) {
    const spot = (u, v, size, aspect, angle) => fsLandPlanSpot(rand, R, u, v, size, aspect, angle, true);
    switch (motif || '') {
        case 'wind-shelves':
            return [spot(-.34, -.22, .25, .42, -.32), spot(.34, .22, .23, .46, .28)];
        case 'ash-diagonal':
            return [spot(-.42, -.23, .17, .58, -.42), spot(-.02, .03, .21, .48, .28),
                spot(.41, .27, .16, .62, -.3)];
        case 'folded-dunes':
            return [spot(-.34, -.31, .19, .38, -.28), spot(.05, .02, .24, .40, .22),
                spot(.35, .33, .17, .43, -.3)];
        case 'folded-crater':
            return [spot(-.33, -.12, .23, .50, -.28), spot(.33, .17, .21, .54, .3)];
        case 'ash-ribbon':
            return [spot(-.30, .20, .25, .35, -.35), spot(.31, -.18, .22, .40, -.35)];
        case 'dry-folds':
            return [spot(-.37, -.27, .18, .42, -.28), spot(.02, .02, .22, .40, .26),
                spot(.37, .27, .17, .44, -.3)];
        case 'sand-arcs':
            return [spot(-.37, -.12, .20, .48, -.2), spot(.02, .20, .23, .52, .18),
                spot(.39, -.17, .17, .46, -.32)];
        case 'ridge-scar':
            return [spot(-.38, .05, .23, .42, -.32), spot(.38, -.04, .21, .46, .3)];
        case 'ash-channels':
            return [spot(-.35, -.28, .18, .40, -.12), spot(.02, .02, .23, .38, .1),
                spot(.35, .29, .17, .42, -.12)];
        case 'folded-blue-ridge':
            return [spot(-.35, -.13, .23, .42, -.34), spot(.35, .13, .22, .48, .32)];
        case 'great-rift':
            return [spot(-.40, -.05, .22, .60, -.18), spot(.40, .06, .20, .66, .2)];
        case 'black-filigree':
            return [spot(-.36, -.24, .19, .58, -.3), spot(.28, -.25, .18, .56, .3),
                spot(.34, .30, .18, .62, -.2), spot(-.22, .35, .16, .58, .4)];
        default:
            // Basin and dense-crater recipes deliberately keep their exposed
            // central plate; their crater pattern is the landform.
            return null;
    }
}

// Living crusts grow as provinces and branches. Keep the eye-world's central
// silhouette and let the other biological motifs break into their own regions.
function fsOrganicLandPlan(rand, R, motif) {
    const spot = (u, v, size, aspect, angle) => fsLandPlanSpot(rand, R, u, v, size, aspect, angle, true);
    switch (motif || '') {
        case 'spiral-seas':
            return [spot(-.38, -.10, .23, .58, -.25), spot(.38, .12, .22, .62, .28)];
        case 'looping-seas':
            return [spot(-.36, -.22, .20, .55, -.35), spot(.34, -.16, .19, .62, .24),
                spot(.06, .39, .17, .58, -.2)];
        case 'parallel-ridges':
            return [spot(-.02, -.35, .26, .34, -.08), spot(.04, .01, .28, .34, .1),
                spot(-.02, .37, .25, .36, -.08)];
        case 'concentric-ridges':
            return [spot(-.34, -.14, .22, .55, -.2), spot(.32, .17, .21, .58, .22)];
        case 'machine-spiral':
            return [spot(-.33, -.25, .22, .56, -.25), spot(.31, .24, .22, .62, .3)];
        case 'tooth-spires':
            return [spot(.02, -.02, .32, .58, -.18), spot(-.39, .30, .12, .6, .3),
                spot(.39, -.30, .13, .62, -.35)];
        case 'burnt-rifts':
            return [spot(-.38, -.10, .22, .56, -.3), spot(.37, .12, .20, .60, .28)];
        case 'veined-delta':
            return [spot(-.34, -.28, .18, .54, -.25), spot(.02, .02, .23, .52, .2),
                spot(.35, .30, .17, .58, -.3)];
        case 'boundary-vortex':
            return [spot(-.39, -.19, .16, .60, -.3), spot(.36, -.25, .17, .56, .25),
                spot(.35, .29, .15, .62, -.2), spot(-.20, .37, .14, .58, .4)];
        case 'marbled-red':
            return [spot(-.38, -.25, .17, .60, -.3), spot(.23, -.34, .18, .58, .3),
                spot(.39, .22, .16, .62, -.2), spot(-.17, .36, .15, .56, .4)];
        case 'violet-veins':
            return [spot(-.36, -.11, .22, .58, -.28), spot(.35, .13, .20, .62, .28)];
        default:
            return null;
    }
}

// Ice worlds can be floes, tongues, or fractured crags. Isthar's broad shelf is
// left intact so its hand-painted equatorial sea remains the focal feature.
function fsIceLandPlan(rand, R, motif) {
    const spot = (u, v, size, aspect, angle) => fsLandPlanSpot(rand, R, u, v, size, aspect, angle, true);
    switch (motif || '') {
        case 'ice-tongues':
            return [spot(-.36, -.20, .20, .44, -.28), spot(.02, .05, .25, .38, .16),
                spot(.37, .28, .18, .46, -.24)];
        case 'white-crags':
            return [spot(-.38, -.28, .17, .66, -.3), spot(.27, -.35, .18, .62, .3),
                spot(.39, .25, .16, .70, -.2), spot(-.18, .39, .14, .62, .4)];
        case 'mottled-ice':
            return [spot(-.33, -.18, .22, .58, -.25), spot(.34, .18, .21, .62, .25),
                spot(.02, -.38, .15, .68, -.1)];
        case 'moon-and-frost':
            return [spot(-.37, .04, .23, .54, -.32), spot(.38, -.05, .20, .60, .3)];
        default:
            return null;
    }
}

// Basalt crust separates into plates around the signature heat: the molten
// eastern sea has its own composition, so Naraka deliberately uses its original
// single plate and exact lava-limb painting.
function fsVolcanicLandPlan(rand, R, motif) {
    const spot = (u, v, size, aspect, angle) => fsLandPlanSpot(rand, R, u, v, size, aspect, angle, true);
    switch (motif || '') {
        case 'forge-nodes':
            return [spot(-.35, -.24, .18, .62, -.3), spot(.03, .14, .23, .55, .2),
                spot(.37, -.18, .17, .66, -.2)];
        case 'ash-vortex':
            return [spot(-.32, -.27, .19, .58, -.3), spot(.32, -.22, .18, .62, .3),
                spot(.02, .36, .18, .66, -.1)];
        case 'crater-lava-field':
            return [spot(-.39, -.29, .16, .62, -.3), spot(.29, -.35, .16, .60, .3),
                spot(.38, .24, .15, .66, -.2), spot(-.18, .39, .14, .62, .4)];
        case 'orbital-forge':
            return [spot(-.38, .13, .22, .44, -.28), spot(.38, -.13, .22, .44, .28)];
        case 'blue-hotspot':
            return [spot(-.36, -.12, .23, .58, -.3), spot(.36, .12, .21, .62, .3)];
        case 'molten-mottling':
            return [spot(-.38, -.26, .17, .64, -.3), spot(.28, -.35, .17, .60, .3),
                spot(.40, .24, .16, .68, -.2), spot(-.18, .37, .14, .62, .4)];
        default:
            return null;
    }
}

function fsTraceLandInto(ctx, pts) {
    const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const start = mid(pts[n - 1], pts[0]);
    ctx.moveTo(start[0], start[1]);
    for (let i = 0; i < n; i++) {
        const p = pts[i], m = mid(p, pts[(i + 1) % n]);
        ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
    }
    ctx.closePath();
}

function fsTraceLand(ctx, pts) {
    ctx.beginPath();
    fsTraceLandInto(ctx, pts);
}

// One silhouette assembled from several overlapping lobes: the union has the
// bays, headlands and long arms of a continent instead of the round edge of a
// single blob. Every lobe is one subpath of the same fill, so the joins leave
// no seams; the coast is where the union ends.
function fsTraceLandUnion(ctx, shapes) {
    ctx.beginPath();
    for (const pts of shapes) fsTraceLandInto(ctx, pts);
}

// One coherent landmass: several overlapping lobes make a compound coast, a
// dark shelf sits under it, and a broad light/shadow gradient gives the body
// relief. Translucent ovals used to turn continents into cloud or cells.
function fsPaintLand(ctx, rand, patch, x, y, scale, fill, opts) {
    const o = opts || {};
    const angle = o.angle || 0;
    const aspect = o.aspect == null ? .68 : o.aspect;
    const pts = fsLandPoints(rand, x, y, scale, angle, aspect, o.segments || 30);
    // A compound coast is built along a gently bent spine. Three to six lobes
    // overlap into one landmass; the main body sits under them, so the union is
    // still one connected continent rather than a scatter of islands.
    const shapes = [];
    if (o.single || scale < 34) {
        shapes.push(pts);
    } else {
        const bend = (rand() - .5) * .7;
        const lobes = Math.max(3, Math.min(6, Math.round(scale / 22)));
        for (let i = 0; i < lobes; i++) {
            const t = lobes === 1 ? 0 : (i / (lobes - 1) - .5);
            const along = t * scale * 1.02;
            const across = Math.sin(t * Math.PI) * scale * bend;
            const sx = x + Math.cos(angle) * along - Math.sin(angle) * across;
            const sy = y + (Math.sin(angle) * along + Math.cos(angle) * across) * aspect;
            const rs = scale * (.34 + rand() * .13 - Math.abs(t) * .05);
            shapes.push(fsLandPoints(rand, sx, sy, rs, angle + (rand() - .5) * 1.5, .54 + rand() * .22, 24));
        }
        shapes.push(pts);
    }
    ctx.save();
    // No pale contour around the coast: the eye read it as a glowing sticker
    // edge. The dark shelf under the land and the ocean bands already give the
    // shore its depth.
    // A dark waterline offset under the coast separates land from sea at token
    // size; a translucent halo alone made every continent look like fog.
    if (o.shelf) {
        ctx.save(); ctx.translate(3.2, 4.2);
        fsTraceLandUnion(ctx, shapes);
        ctx.globalAlpha = .42; ctx.fillStyle = o.shelf; ctx.fill();
        ctx.restore();
    }
    // A dark coast is stroked and then half-covered by the land fill: only the
    // seaward half of the line survives, so overlapping lobes never draw rings
    // inside the continent, while the shore keeps a crisp painterly edge.
    fsTraceLandUnion(ctx, shapes);
    ctx.globalAlpha = (o.alpha == null ? .97 : o.alpha) * .52;
    ctx.strokeStyle = o.coast || o.shelf || fsShade(fill, .52);
    ctx.lineWidth = Math.max(2, scale * .05);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.globalAlpha = o.alpha == null ? .97 : o.alpha;
    ctx.fillStyle = fill; ctx.fill();
    ctx.save(); fsTraceLandUnion(ctx, shapes); ctx.clip();
    // Interior relief: a lit upper-left flank, a shadowed lower-right one and
    // short ridge chains. Broad full-width stripes used to read as weather over
    // the land, so the terrain is built from local peaks, not bands.
    if (scale > 26 && o.relief !== 0) {
        // Relief stays inside the land's own hue family: using the near-black
        // terminator colour here turned continents into mossy pancakes. The lit
        // and shaded fields are broad and elongated along the coast, so they
        // read as highlands and lowlands rather than as round cells.
        const lit = fsShade(fill, 1.18), shade = fsShade(fill, .70);
        const g = ctx.createLinearGradient(x - scale, y - scale, x + scale, y + scale);
        g.addColorStop(0, fsRgba(lit, .24));
        g.addColorStop(.45, fsRgba(lit, 0));
        g.addColorStop(.62, fsRgba(shade, 0));
        g.addColorStop(1, fsRgba(o.dark && o.relief > 5 ? o.dark : shade, .22));
        ctx.globalAlpha = 1; ctx.fillStyle = g;
        ctx.fillRect(x - scale * 1.3, y - scale * 1.3, scale * 2.6, scale * 2.6);
        // Soft, feathered terrain fields: smooth radial washes instead of
        // filled polygons, so no hard paper seams cross the continent. A lit
        // highland, a shadowed basin and a few broad dry/green patches.
        const soft = (cx, cy, rad, color, a) => {
            const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
            rg.addColorStop(0, fsRgba(color, a));
            rg.addColorStop(.58, fsRgba(color, a * .52));
            rg.addColorStop(1, fsRgba(color, 0));
            ctx.globalAlpha = 1; ctx.fillStyle = rg;
            ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        };
        soft(x - Math.cos(angle) * scale * .18, y - Math.sin(angle) * scale * .22,
            scale * (.72 + rand() * .12), lit, .13 + rand() * .05);
        soft(x + Math.cos(angle) * scale * .22, y + Math.sin(angle) * scale * .24,
            scale * .62, shade, .14 + rand() * .05);
        for (let i = 0; i < 8; i++) {
            const t = (rand() - .5) * 1.15, across = (rand() - .5) * .8;
            soft(x + Math.cos(angle) * t * scale - Math.sin(angle) * across * scale,
                y + Math.sin(angle) * t * scale * aspect + Math.cos(angle) * across * scale * .7,
                scale * (.16 + rand() * .22), i % 2 ? lit : shade, .045 + rand() * .045);
        }
        // A fine painterly grain: hundreds of tiny irregular flecks, not round
        // patches. It disappears at token size and keeps the land from reading
        // as a flat pastel cut-out when the board is zoomed in.
        const grains = Math.round(scale * 1.5);
        if (patch) for (let i = 0; i < grains; i++) {
            const gx = x + (rand() - .5) * scale * 2.2;
            const gy = y + (rand() - .5) * scale * 2.2 * aspect;
            patch(gx, gy, 1 + rand() * 3.2, .7 + rand() * 1.8,
                i % 3 ? (i % 2 ? lit : shade) : fill,
                .05 + rand() * .06, rand() * Math.PI);
        }
        // No stroked "inner coast": a path made of overlapping lobes strokes
        // every lobe boundary, which drew dark rings through the middle of the
        // continent. The shelf under the land is the only coast edge.
    }
    ctx.restore();
    // No bright outline: a pale contour around the coast read as a sticker
    // edge. The shelf and the inner waterline already separate land from sea.
    ctx.restore();
    return pts;
}

// Broad water belts under the land: the calm structure of Gelida and Isthar,
// carried over to the wet worlds so their seas are not a flat plate of paint.
function fsOceanBands(ctx, size, type, profile, rand) {
    if (type === 'gas' || type === 'craftworld' || type === 'bioship') return;
    const bands = 5;
    for (let i = 0; i < bands; i++) {
        const cy = 34 + i * (size - 68) / bands + (rand() - .5) * 10;
        const h = 26 + rand() * 38;
        const phase = rand() * Math.PI * 2;
        ctx.globalAlpha = (type === 'ocean' || type === 'storm' ? .07 : .038) + rand() * .03;
        ctx.fillStyle = i % 2 ? (profile ? profile.light : '#9fc6c9') : (profile ? profile.shadow : '#081a24');
        ctx.beginPath();
        for (let k = 0; k <= 16; k++) {
            const x = -20 + (size + 40) * k / 16;
            const yy = cy + Math.sin(x * .018 + phase) * 5 - h / 2;
            if (!k) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        for (let k = 16; k >= 0; k--) {
            const x = -20 + (size + 40) * k / 16;
            const yy = cy + h / 2 + Math.sin(x * .018 + phase) * 5;
            ctx.lineTo(x, yy);
        }
        ctx.closePath(); ctx.fill();
    }
}

// The shared spherical read of a world: a real polar cap only where the recipe
// has ice, a warm highlight from the upper left, then a soft terminator that
// thickens towards every limb. This is what turns a painted circle into a body.
function fsPaintGlobe(ctx, size, type, profile, rand) {
    const R = size / 2;
    const icy = ['terran', 'ringed', 'polar', 'ocean', 'storm', 'ice'].includes(type);
    if (icy) {
        const capColor = type === 'polar' || type === 'ice' ? '#e8efe9' : '#dfeae4';
        for (const [cy, rx, ry, alpha] of [[-R * .02, R * .64, R * .20, .40], [size + R * .02, R * .68, R * .22, .44]]) {
            ctx.save();
            ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.clip();
            ctx.globalAlpha = alpha; ctx.fillStyle = capColor;
            ctx.beginPath(); ctx.ellipse(R, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = alpha * .55; ctx.fillStyle = '#f7fbf6';
            ctx.beginPath(); ctx.ellipse(R - R * .04, cy + (cy < R ? 4 : -4), rx * .72, ry * .66, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
    }
    // The light of the table comes from the upper left.
    const warm = ctx.createRadialGradient(R * .34, R * .28, R * .04, R * .34, R * .28, R * 1.05);
    warm.addColorStop(0, 'rgba(255,246,226,.26)');
    warm.addColorStop(.45, 'rgba(255,246,226,.08)');
    warm.addColorStop(1, 'rgba(255,246,226,0)');
    ctx.globalAlpha = 1; ctx.fillStyle = warm; ctx.fillRect(0, 0, size, size);
    // The terminator is a radial shell: the middle stays readable, the rim goes
    // into shadow, exactly as on a sphere seen from above.
    const night = ctx.createRadialGradient(R * .58, R * .50, R * .12, R, R, R * 1.02);
    night.addColorStop(0, 'rgba(2,5,10,0)');
    night.addColorStop(.58, 'rgba(2,5,10,0)');
    night.addColorStop(.78, 'rgba(3,7,13,.26)');
    night.addColorStop(1, 'rgba(1,3,7,.78)');
    ctx.fillStyle = night; ctx.fillRect(0, 0, size, size);
    // A quiet reflected rim keeps the silhouette from turning into a sticker.
    ctx.globalAlpha = .40; ctx.strokeStyle = profile ? profile.light : '#dfeef2'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(R, R, R - 8, Math.PI * 1.04, Math.PI * 1.62); ctx.stroke();
    ctx.globalAlpha = 1;
    void rand;
}

// The card of a faction by its name — through the one catalogue.
function cardData(state, seat, name) {
    const p = state && state.players ? state.players[seat] : null;
    return p ? FS_CATALOG.card('combat', p.faction, name) : null;
}

/** @satisfies {Record<string, any>} */
const FSView = {
    TILE: typeof FS_TILE_PX !== 'undefined' ? FS_TILE_PX : 260,   // world px of one system tile
    AREA: 0.46,            // the share of the tile an area takes
    MARKER_Y: 6,           // the height of the markers over the tile

    // The fight is not lifted off the board: it happens on the same 3D plane,
    // in the contested sector itself. The dice land on the ground of the
    // sector next to the miniatures that already stand there; the cards are
    // not in the world at all — the hand is the bar at the bottom of the screen.
    COMBAT: {
        die: 11,            // the edge of a die on the ground
    },

    // A world is a flat, round piece of the planet laid into its sector — not a
    // sphere. The units and the structures stand ON that circle, so it carries
    // the whole visual identity of the world (the same map on every client).
    PLANET_D: 96,          // world px: the diameter of the round face of a world
    PLANET_H: 7,           // world px: how thick the piece of the planet is
    PLANET_SHIFT: -8,      // world px: the circle is lifted toward the far edge, clear of the printed name
    HIGHLIGHT_RINGS: 64,   // rings of the legal choices: a retreat may name every free area of the map
    ON_WORLD: 0.72,        // the miniatures on a world are smaller than the ones in the void
    // world px: the bounding size a structure is normalised to — 25% smaller again
    // (the OBJ models additionally stand at 0.7 of that size; the fallback uses the same constant).
    STRUCTURE_SIZE: 39,
    SELECT_Y: 8,           // the height of the selection ring and of the direction arrow

    /** @param {{location: Location3D, camera: CameraController}} app */
    create(app) {
        const view = {
            app,
            scene: app.location.view.scene,
            tiles: new Map(),
            setupSlots: new Map(),      // free cells during board assembly
            setupStormSlots: [],        // free borders while the storms are placed
            setupStormPending: null,    // the border picked for the next storm
            setupPreview: null,         // local, uncommitted tile
            markers: [],
            // The retained board: key → piece (see `piece`); `claimed` — the keys
            // met in the current pass; `open` — the piece being built.
            pieces: new Map(),
            claimed: new Set(),
            open: null,
            modelSeq: 0,
            highlights: [],
            materials: new Map(),
            planets: new Map(),
            planetMaterials: new Map(),
            shipPlates: new Map(),
            animated: [],
            glow: null,
            modelCache: new Map(),
            modelLoads: new Map(),
            stageNodes: [],       // the lobby tuner stage, outside any state
            modelMaterials: new Map(),
            onModelReady: null,
            built: false,
            // The mouse-first interaction: what the player picked and where the
            // group is heading. The rings and the arrow are the only feedback.
            selection: [],
            arrow: null,
            ghost: null,
            clock: 0,
        };

        // The game's nebula ground is applied by FSGame after Location3D finishes loading its defaults.
        if (BABYLON.GlowLayer) {
            view.glow = new BABYLON.GlowLayer('fs-astral-glow', view.scene, { blurKernelSize: 32 });
            view.glow.intensity = .38;
        }

        // --- the materials (one per colour, shared by the markers)
        view.material = (name, hex, opts) => {
            const key = name + '|' + hex + '|' + JSON.stringify(opts || {});
            if (view.materials.has(key)) return view.materials.get(key);
            const m = new BABYLON.StandardMaterial('fs-' + name, view.scene);
            m.diffuseColor = BABYLON.Color3.FromHexString(hex);
            m.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
            if (opts && opts.emissive) m.emissiveColor = BABYLON.Color3.FromHexString(hex).scale(0.6);
            if (opts && opts.alpha != null) m.alpha = opts.alpha;
            view.materials.set(key, m);
            return m;
        };

        // --- the highlights of the legal moves
        for (let i = 0; i < this.HIGHLIGHT_RINGS; i++) {
            const ring = BABYLON.MeshBuilder.CreateTorus('fs-hl' + i, { diameter: 54, thickness: 5, tessellation: 20 }, view.scene);
            ring.material = view.material('hl', '#ffd479', { emissive: true });
            ring.isPickable = false;
            ring.setEnabled(false);
            World3D.addObject(app.location.view, ring, 'prop', { castShadow: false, outline: false });
            view.highlights.push(ring);
        }
        if (view.scene.onBeforeRenderObservable && view.scene.onBeforeRenderObservable.add) {
            view.scene.onBeforeRenderObservable.add(() => {
                const dt = Math.min(0.05, view.scene.getEngine().getDeltaTime() / 1000);
                view.clock += dt;
                // The weather of a flat world drifts; the planet itself stays put so
                // the miniatures standing on it never look like they are sliding.
                for (const planet of view.planets.values()) {
                    // Two very slow cloud decks: the lower one drifts forward,
                    // the high veil backward. At board zoom this reads as a
                    // living atmosphere, never as a race or a spinning sticker.
                    if (planet.clouds) planet.clouds.rotation.y += dt * 0.075;
                    if (planet.clouds2) planet.clouds2.rotation.y -= dt * 0.048;
                    if (planet.glow) {
                        const s = 1 + Math.sin(view.clock * 1.1) * 0.012;
                        planet.glow.scaling.set(s, 1, s);
                    }
                    if (planet.life && planet.mesh && planet.mesh.material) {
                        const life = planet.life;
                        const k = .5 + .5 * Math.sin(view.clock * life.speed + life.phase);
                        planet.mesh.material.emissiveColor = life.color.scale(life.min + life.amp * k);
                    }
                    // An asteroid belt stays a belt: each fragment keeps its lane
                    // and circles the world instead of standing still on the tile.
                    if (!planet.center) continue;
                    for (const feature of planet.features || []) {
                        const orbit = feature.metadata && feature.metadata.fsOrbit;
                        if (!orbit) continue;
                        const angle = orbit.angle + view.clock * orbit.speed;
                        feature.position.x = planet.center.x + Math.cos(angle) * orbit.radius;
                        feature.position.z = planet.center.z + Math.sin(angle) * orbit.radius;
                        feature.position.y = planet.center.y + orbit.height + Math.sin(view.clock * 1.4 + orbit.phase) * 1.2;
                        feature.rotation.y += dt * orbit.spin;
                        feature.rotation.x += dt * orbit.spin * .4;
                    }
                }
                for (const item of view.animated) item.mesh.rotation[item.axis] += dt * item.speed;
                this.tweenTick(view);
                this.pulse(view);
            });
        }
        // Babylon updates the camera matrices after onBeforeRender. Project the
        // chips only once that camera is ready, in the same frame as the models.
        if (view.scene.onBeforeCameraRenderObservable && view.scene.onBeforeCameraRenderObservable.add) {
            view.scene.onBeforeCameraRenderObservable.add(camera => {
                if (camera === app.location.view.camera) this.chipTick(view);
            });
        }

        return view;
    },

    spaceGround(app) {
        const scene = app.location.view.scene;
        scene.clearColor = new BABYLON.Color4(0.017, 0.032, 0.075, 1);
        scene.fogColor = new BABYLON.Color3(0.017, 0.032, 0.075);
        scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
        scene.fogDensity = 0.00008;
        const canvas = document.createElement('canvas');
        if (!canvas || typeof canvas.getContext !== 'function') return;
        // One sky for the whole table: the location is 2048x2048 world units
        // and the sky is painted once at that size instead of a small tile
        // repeated under the board. The painting is wrap-safe (every feature
        // is also drawn shifted by one canvas size), and the texture wraps,
        // so the sea of space past the location edge continues seamlessly —
        // clamping smeared the dark rim texels into streaks across the ring.
        const SIZE = 2048;
        canvas.width = canvas.height = SIZE;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#050914'; ctx.fillRect(0, 0, SIZE, SIZE);
        let seed = 417;
        const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const wrapped = (x, y, margin, draw) => {
            const offs = [[0, 0]];
            const dx = x < margin ? SIZE : x > SIZE - margin ? -SIZE : 0;
            const dy = y < margin ? SIZE : y > SIZE - margin ? -SIZE : 0;
            if (dx) offs.push([dx, 0]);
            if (dy) offs.push([0, dy]);
            if (dx && dy) offs.push([dx, dy]);
            for (const [ox, oy] of offs) draw(x + ox, y + oy);
        };
        const nebula = (x, y, radius, rgb, alpha) => {
            wrapped(x, y, radius, (cx, cy) => {
                const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
                g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
                g.addColorStop(1, 'rgba(4,8,18,0)');
                ctx.fillStyle = g; ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
            });
        };
        // Scattered soft nebulae with no alignment between them: any
        // structured motif (a diagonal band, a row of clouds) repeats
        // visibly when the sky tiles 3x3, so the painting stays a
        // structureless random field at every scale.
        const nebulaColors = ['26,76,127', '71,30,105', '16,108,120', '114,49,52', '38,64,120', '70,52,110'];
        for (let i = 0; i < 7; i++) {
            nebula(rand() * SIZE, rand() * SIZE, 640 + rand() * 310,
                nebulaColors[i % nebulaColors.length], .05 + rand() * .05);
        }
        // The star dust of the whole sky at once. Density matches the old
        // small tile (about one star per 460 square texels) so the sky does
        // not thin out when it stops repeating; a few brighter navigational
        // stars carry cross spikes.
        for (let i = 0; i < 9000; i++) {
            const x = rand() * SIZE, y = rand() * SIZE, r = 0.6 + rand() * 1.2;
            ctx.globalAlpha = 0.16 + rand() * 0.34;
            ctx.fillStyle = rand() > 0.9 ? '#ffd9a0' : (rand() > 0.82 ? '#9ddfff' : '#d9e7ff');
            wrapped(x, y, 8, (cx, cy) => {
                ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
            });
        }
        for (let i = 0; i < 260; i++) {
            const x = rand() * SIZE, y = rand() * SIZE, r = 1.5 + rand() * 1.2;
            ctx.globalAlpha = 0.28 + rand() * 0.32;
            ctx.fillStyle = rand() > 0.8 ? '#ffe3b0' : '#cfe4ff';
            wrapped(x, y, 8, (cx, cy) => {
                ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
            });
        }
        ctx.globalAlpha = 1;
        if (app.location.terrain && app.location.terrain.setGroundImage) {
            app.location.terrain.setGroundImage(canvas);
            const terrain = app.location.terrain;
            terrain.material.diffuseColor = new BABYLON.Color3(.88, .93, 1);
            terrain.outerMaterial.diffuseColor = new BABYLON.Color3(.88, .93, 1);
            terrain.outerMaterial.emissiveColor = new BABYLON.Color3(0, 0, 0);
            // One piece of sky covers the whole map (period = the map), and
            // wraps past the edge onto the outer ring. The painting is
            // wrap-safe (every feature is also drawn shifted by one canvas
            // size), so borders continue the same stars and glows instead
            // of cutting them — no splice lines anywhere, and no motif
            // repeats inside the piece more than the piece itself does.
            const tex = terrain.texture;
            if (tex) {
                tex.uScale = 1; tex.vScale = 1;
                tex.uOffset = 0; tex.vOffset = 0;
                tex.wrapU = BABYLON.Texture.WRAP_ADDRESSMODE;
                tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
                if (typeof tex.update === 'function') tex.update(false);
            }
        }
    },

    // The world position of the centre of a system tile.
    tilePos(app, sys, metrics) {
        const m = metrics || view_metrics_fallback(app);
        return {
            x: m.originX + sys.col * this.TILE,
            y: m.originY + sys.row * this.TILE,
        };
    },

    // The world position of the centre of an area of a tile. The layout of the
    // four quadrants is the one of the rules (TileGeometry), only scaled: the
    // printed face and the picking geometry must not drift apart.
    //
    // The quadrant comes from TileGeometry.square: the same quarter of the tile
    // the printed art uses, so a world and the frame drawn under it never drift
    // apart. `AREA` is how much of that quarter the sector really takes.
    areaPos(app, sys, pos, metrics) {
        const p = this.tilePos(app, sys, metrics);
        const q = TileGeometry.square(pos);
        const size = this.TILE * this.AREA;
        return { x: p.x + (q.cx - 0.5) * this.TILE, y: p.y + (q.cy - 0.5) * this.TILE };
    },

    // A system id can be reused after an undo, including for another tile or cell.
    tilePlacementKey(sys) {
        return JSON.stringify([sys.tile, sys.row, sys.col, sys.rotation || 0, sys.owner]);
    },

    // Remove the physical tile and its worlds, but keep the shared world materials.
    removeTile(view, id) {
        const rec = view.tiles.get(id);
        if (!rec) return;
        const locationView = view.app.location.view;
        for (const mesh of [rec.base, rec.top, ...rec.decorations]) World3D.removeObject(locationView, mesh);
        rec.mat.dispose(false, false);
        rec.tex.dispose();
        view.tiles.delete(id);
        for (const [key, planet] of view.planets) {
            if (!key.startsWith(id + ':')) continue;
            for (const mesh of planet.layers || [planet.mesh]) if (mesh) World3D.removeObject(locationView, mesh);
            if (planet.root) planet.root.dispose(false, false);
            view.planets.delete(key);
        }
    },

    // A server snapshot may remove a tile or reuse its id with a new placement.
    syncTiles(view, state) {
        const systems = new Map(state.systems.map(sys => [sys.id, sys]));
        for (const [id, rec] of view.tiles) {
            const sys = systems.get(id);
            if (!sys || rec.placement !== this.tilePlacementKey(sys)) this.removeTile(view, id);
        }
    },

    // The tile of a system (drawn once).
    ensureTile(app, view, sys) {
        if (view.tiles.has(sys.id)) return view.tiles.get(sys.id);
        const p = this.tilePos(app, sys, view.metrics);
        const h = app.location.terrain.heightAt(p.x, p.y);
        const base = BABYLON.MeshBuilder.CreateBox('fs-tile-' + sys.id, { width: this.TILE - 6, depth: this.TILE - 6, height: 8 }, view.scene);
        base.position.set(p.x, h + 2, p.y);
        base.material = view.material('tileBase', '#1b2530');
        World3D.addObject(app.location.view, base, 'prop', { outline: false, castShadow: !view.preview });
        base.isPickable = true;
        base.metadata = { fs: 'system', system: sys.id };

        const tex = new BABYLON.DynamicTexture('fs-tex-' + sys.id, { width: 512, height: 512 }, view.scene, true);
        tex.hasAlpha = false;
        // DynamicTexture is vertically inverted when uploaded. Flip V so the
        // printed quadrants match the world-space areaPos and picking geometry.
        tex.vScale = -1;
        tex.vOffset = 1;
        const mat = new BABYLON.StandardMaterial('fs-tile-mat-' + sys.id, view.scene);
        mat.diffuseTexture = tex;
        mat.specularColor = new BABYLON.Color3(0, 0, 0);
        const top = BABYLON.MeshBuilder.CreateGround('fs-top-' + sys.id, { width: this.TILE - 6, height: this.TILE - 6 }, view.scene);
        top.position.set(p.x, h + 6.5, p.y);
        top.material = mat;
        World3D.addObject(app.location.view, top, 'prop', { outline: false, castShadow: !view.preview });
        top.isPickable = true;
        top.metadata = { fs: 'system', system: sys.id };

        // A layered, machined bezel gives every printed system tile a physical table-piece edge.
        // Fine brass rails and recessed corner fasteners are deliberately subtle so the scan stays legible.
        const trim = view.material('tileTrim', '#b78b45');
        const decorations = [];
        const edge = this.TILE - 14, railY = h + 7.35, half = (this.TILE - 6) / 2 - 1.5;
        const rails = [
            [p.x, p.y - half, edge, 1.5], [p.x, p.y + half, edge, 1.5],
            [p.x - half, p.y, 1.5, edge], [p.x + half, p.y, 1.5, edge],
        ];
        rails.forEach((r, i) => {
            const rail = BABYLON.MeshBuilder.CreateBox('fs-rail-' + sys.id + '-' + i,
                { width: r[2], depth: r[3], height: 1.7 }, view.scene);
            rail.position.set(r[0], railY, r[1]); rail.material = trim; rail.isPickable = false;
            World3D.addObject(app.location.view, rail, 'prop', { castShadow: false, ink: false, outline: false });
            decorations.push(rail);
        });
        const boltOffset = (this.TILE - 6) / 2 - 9;
        for (const dx of [-boltOffset, boltOffset]) for (const dz of [-boltOffset, boltOffset]) {
            const bolt = BABYLON.MeshBuilder.CreateCylinder('fs-bolt-' + sys.id + '-' + dx + '-' + dz,
                { diameter: 5, height: 1.8, tessellation: 8 }, view.scene);
            bolt.position.set(p.x + dx, railY, p.y + dz); bolt.material = trim; bolt.isPickable = false;
            World3D.addObject(app.location.view, bolt, 'prop', { castShadow: false, ink: false, outline: false });
            decorations.push(bolt);
        }

        const rec = { base, top, tex, mat, decorations, placement: this.tilePlacementKey(sys), drawn: '' };
        view.tiles.set(sys.id, rec);
        return rec;
    },

    areaOccupants(state, systemId, pos) {
        const board = Board.of(state);
        const teams = Teams.of(state);
        const owners = new Map();
        const add = seat => {
            if (!Number.isInteger(seat)) return;
            const side = teams.key(seat);
            if (!owners.has(side)) owners.set(side, seat);
        };
        for (const unit of board.unitsAt(systemId, pos)) add(unit.seat);
        for (const structure of board.structuresAt(systemId, pos)) {
            for (const seat of teams.structureSeats(structure)) add(seat);
        }
        return [...owners.values()].sort((a, b) => a - b);
    },

    // The texture of a tile: areas, worlds, values and the live control state.
    drawTile(view, sys, tile, state) {
        const rec = view.tiles.get(sys.id);
        const ctx = rec.tex.getContext();
        const S = 512;
        ctx.clearRect(0, 0, S, S);
        // Rotate the printed face as a physical tile; areas in state are already
        // rotated into board coordinates for picking, units and adjacency.
        ctx.save();
        if (sys.rotation) {
            ctx.translate(S / 2, S / 2);
            ctx.rotate(sys.rotation * Math.PI / 2);
            ctx.translate(-S / 2, -S / 2);
        }
        // The background of the tile.
        ctx.fillStyle = '#0d1620';
        ctx.fillRect(0, 0, S, S);
        // Four inset data panels give each area a printed, machined surface rather than a flat quadrant.
        for (const area of sys.areas) {
            const r = this.areaRect(area.sourcePos || area.pos);
            const panel = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
            panel.addColorStop(0, area.world ? '#142638' : '#0b1724');
            panel.addColorStop(.52, area.world ? '#101b28' : '#080f19');
            panel.addColorStop(1, '#080d15');
            ctx.fillStyle = panel;
            ctx.fillRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6);
            ctx.strokeStyle = 'rgba(122,157,179,.3)'; ctx.lineWidth = 1;
            ctx.strokeRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);
            if (area.world) {
                this.drawPlanet(ctx, r, area.world.name, area.world);
                // A dark enamel nameplate keeps labels readable over every planet map.
                const plateY = r.y + r.h - 51;
                ctx.fillStyle = 'rgba(4,9,15,.82)';
                ctx.fillRect(r.x + 26, plateY, r.w - 52, 34);
                ctx.strokeStyle = 'rgba(214,177,104,.58)'; ctx.lineWidth = 1;
                ctx.strokeRect(r.x + 26, plateY, r.w - 52, 34);
                ctx.fillStyle = '#f0e4c7'; ctx.font = 'bold 20px system-ui, sans-serif';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.shadowColor = '#000'; ctx.shadowBlur = 5;
                ctx.fillText(area.world.name, r.x + r.w / 2, plateY + 17, r.w - 66);
                ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';
                // The victory flag stands only on the world where an objective token
                // really lies (updatePlanets) — not on every objective-able world.
            } else {
                // A void: layered starfield with a few brighter navigational stars.
                ctx.fillStyle = '#080d14'; ctx.fillRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8);
                // Use the printed face, not the transient system id, so a preview
                // and its confirmed tile have identical stars.
                let seed = Array.from(sys.tile).reduce((n, ch) => n * 31 + ch.charCodeAt(0), 0) + r.x + r.y * 3;
                for (let i = 0; i < 34; i++) {
                    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
                    const x = r.x + 12 + (seed % (r.w - 24));
                    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
                    const y = r.y + 12 + (seed % (r.h - 24));
                    const bright = i % 7 === 0;
                    ctx.fillStyle = bright ? '#a9d6ed' : '#596f84';
                    ctx.globalAlpha = bright ? .9 : .48;
                    ctx.fillRect(x, y, bright ? 2.5 : 1.5, bright ? 2.5 : 1.5);
                    if (bright) {
                        ctx.globalAlpha = .28; ctx.strokeStyle = '#9bc9e5'; ctx.lineWidth = .7;
                        ctx.beginPath(); ctx.moveTo(x - 4, y + 1); ctx.lineTo(x + 6, y + 1);
                        ctx.moveTo(x + 1, y - 4); ctx.lineTo(x + 1, y + 6); ctx.stroke();
                    }
                }
                ctx.globalAlpha = 1;
                ctx.fillStyle = '#96aabd'; ctx.font = 'bold 11px system-ui, sans-serif';
                ctx.textAlign = 'center'; ctx.fillText('DEEP SPACE', r.x + r.w / 2, r.y + r.h - 18);
            }
            // A live faction badge shows control or a contested area without covering the world art.
            const seats = this.areaOccupants(state, sys.id, area.pos);
            const bx = r.x + r.w - 22, by = r.y + 43;
            if (seats.length === 1) {
                const player = state.players.find(p => p.seat === seats[0]);
                ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2);
                ctx.fillStyle = player ? player.color : '#8295a4'; ctx.fill();
                ctx.strokeStyle = 'rgba(239,242,238,.88)'; ctx.lineWidth = 1.5; ctx.stroke();
                ctx.fillStyle = '#fff'; ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                const sigil = player && player.name ? Array.from(player.name.trim())[0] : String(seats[0] + 1);
                ctx.fillText(sigil.toUpperCase(), bx, by + .5); ctx.textBaseline = 'alphabetic';
            } else if (seats.length > 1) {
                ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(20,13,18,.9)'; ctx.fill();
                ctx.strokeStyle = '#f28470'; ctx.lineWidth = 2; ctx.stroke();
                ctx.strokeStyle = '#f6d7c7'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(bx - 4, by - 4); ctx.lineTo(bx + 4, by + 4); ctx.moveTo(bx + 4, by - 4); ctx.lineTo(bx - 4, by + 4); ctx.stroke();
            }
            // Tiny area coordinates and corner ticks make the four sectors easy to orient at a glance.
            ctx.strokeStyle = 'rgba(212,177,104,.52)'; ctx.lineWidth = 2;
            const inset = 11, tick = 11;
            for (const sx of [1, -1]) for (const sy of [1, -1]) {
                const x = sx > 0 ? r.x + inset : r.x + r.w - inset;
                const y = sy > 0 ? r.y + inset : r.y + r.h - inset;
                ctx.beginPath(); ctx.moveTo(x, y + sy * tick); ctx.lineTo(x, y); ctx.lineTo(x + sx * tick, y); ctx.stroke();
            }
            ctx.fillStyle = '#72899a'; ctx.font = 'bold 10px system-ui, sans-serif';
            ctx.textAlign = 'right'; ctx.fillText(area.pos, r.x + r.w - 16, r.y + 23);
        }
        // The gold borders.
        ctx.strokeStyle = '#c9a227';
        ctx.lineWidth = 4;
        for (const area of sys.areas) {
            const r = this.areaRect(area.sourcePos || area.pos);
            ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
        }
        // The hex of the order tokens in the centre.
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const a = Math.PI / 6 + i * Math.PI / 3;
            const x = S / 2 + Math.cos(a) * 54, y = S / 2 + Math.sin(a) * 54;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = '#c9a227';
        ctx.fillStyle = '#141d26';
        ctx.fill();
        ctx.stroke();
        // The code of the tile.
        ctx.fillStyle = '#6d8496';
        ctx.font = '16px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(sys.tile, 10, S - 12);
        ctx.restore();
        // The values of a world are NOT printed on the rotating tile: they are
        // stamped on plates at the poles of the planet itself (updatePlanets) —
        // capacity on the north pole, materiel and asset tokens on the south.
        rec.tex.update();
    },

    // The quadrant of an area on the 512 px face of a tile — the same quadrant
    // the rules use (TileGeometry.rect), scaled to the texture.
    areaRect(pos) {
        const S = 512;
        const r = TileGeometry.rect(pos);
        return { x: r.x * S, y: r.y * S, w: r.w * S, h: r.h * S };
    },

    // The face of an order token: the mark of the order drawn as a shape, not as a
    // letter — a crossed blade, a drop pod, a star and a crown. The shapes are
    // vector paths so that no font is needed on the texture.
    orderTexture(view, order) {
        if (!view.orderTex) view.orderTex = new Map();
        if (view.orderTex.has(order)) return view.orderTex.get(order);
        const S = 128;
        const tex = new BABYLON.DynamicTexture('fs-order-' + order, { width: S, height: S }, view.scene, true);
        tex.hasAlpha = true;
        const ctx = /** @type {any} */ (tex.getContext());
        ctx.clearRect(0, 0, S, S);
        const c = S / 2;
        // The rim of the token.
        ctx.strokeStyle = 'rgba(255,236,190,.85)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(c, c, c - 7, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(24,18,26,.55)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(c, c, c - 13, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fff6dd';
        ctx.fillStyle = '#fff6dd';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (order === 'advance') {
            // Two blades crossed: the march and the battle.
            ctx.beginPath(); ctx.moveTo(c - 27, c + 27); ctx.lineTo(c + 27, c - 27); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(c + 27, c + 27); ctx.lineTo(c - 27, c - 27); ctx.stroke();
            ctx.lineWidth = 5;
            for (const k of [1, -1]) {
                ctx.beginPath(); ctx.moveTo(c + k * 6, c + k * 33); ctx.lineTo(c + k * 20, c + k * 33); ctx.stroke();
            }
        } else if (order === 'deploy') {
            // A drop pod: a shield with a cross of reinforcement.
            ctx.beginPath();
            ctx.moveTo(c, c - 32); ctx.lineTo(c + 26, c - 18); ctx.lineTo(c + 26, c + 12);
            ctx.quadraticCurveTo(c, c + 38, c - 26, c + 12); ctx.lineTo(c - 26, c - 18);
            ctx.closePath(); ctx.stroke();
            ctx.lineWidth = 7;
            ctx.beginPath(); ctx.moveTo(c - 13, c - 2); ctx.lineTo(c + 13, c - 2); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(c, c - 15); ctx.lineTo(c, c + 11); ctx.stroke();
        } else if (order === 'strategize') {
            // A six-pointed star: the plan.
            ctx.beginPath();
            for (let i = 0; i < 12; i++) {
                const a = -Math.PI / 2 + i * Math.PI / 6;
                const r = i % 2 ? 14 : 34;
                const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
                if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
            }
            ctx.closePath(); ctx.stroke();
            ctx.beginPath(); ctx.arc(c, c, 6, 0, Math.PI * 2); ctx.fill();
        } else {
            // A crown: domination.
            ctx.beginPath();
            ctx.moveTo(c - 30, c + 20); ctx.lineTo(c - 30, c - 16); ctx.lineTo(c - 15, c + 2);
            ctx.lineTo(c, c - 24); ctx.lineTo(c + 15, c + 2); ctx.lineTo(c + 30, c - 16);
            ctx.lineTo(c + 30, c + 20); ctx.closePath(); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(c - 30, c + 28); ctx.lineTo(c + 30, c + 28); ctx.stroke();
        }
        tex.update();
        view.orderTex.set(order, tex);
        return tex;
    },

    // The closed face of an order token: the printed crest of the faction on
    // its own dark disc. It is the same badge as on the faction tile, so a token
    // is recognised without a flag, a letter or a colour guess.
    factionTexture(view, factionId) {
        if (!view.factionTex) view.factionTex = new Map();
        if (view.factionTex.has(factionId)) return view.factionTex.get(factionId);
        const S = 256;
        const tex = new BABYLON.DynamicTexture('fs-faction-' + factionId, { width: S, height: S }, view.scene, true);
        tex.hasAlpha = true;
        const ctx = /** @type {any} */ (tex.getContext());
        // The setup screens of the checks use a texture without a painter; the
        // real DynamicTexture always has one.
        if (!ctx || typeof ctx.clearRect !== 'function') return tex;
        const color = FS_CATALOG.factionColor(factionId);
        const c = S / 2;
        ctx.clearRect(0, 0, S, S);
        const shade = ctx.createRadialGradient(c - 18, c - 22, 8, c, c, c - 8);
        shade.addColorStop(0, fsShade(color, .34));
        shade.addColorStop(1, '#0c0a10');
        ctx.fillStyle = shade;
        ctx.beginPath(); ctx.arc(c, c, c - 8, 0, Math.PI * 2); ctx.fill();
        // The ring of the faction colour is the only colour code on the face;
        // the crest itself keeps the printed colours of the tabletop token.
        ctx.strokeStyle = color; ctx.globalAlpha = .9; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(c, c, c - 19, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        if (typeof FSIcons !== 'undefined' && FSIcons.canvas) {
            FSIcons.canvas(ctx, FSIcons.factionSigil(factionId), c, c, 158, null);
        }
        tex.update(false);
        view.factionTex.set(factionId, tex);
        return tex;
    },

    // The closed face of a coalition order token: the team's symbol on the
    // team's colour, never one player's crest — the token is the team's.
    teamOrderTexture(view, team, color) {
        if (!view.teamOrderTex) view.teamOrderTex = new Map();
        if (view.teamOrderTex.has(team)) return view.teamOrderTex.get(team);
        const S = 256;
        const tex = new BABYLON.DynamicTexture('fs-order-team-' + team, { width: S, height: S }, view.scene, true);
        tex.hasAlpha = true;
        const ctx = /** @type {any} */ (tex.getContext());
        // The setup screens of the checks use a texture without a painter; the
        // real DynamicTexture always has one.
        if (!ctx || typeof ctx.clearRect !== 'function') return tex;
        const paint = this.emblemPaint(color);
        const c = S / 2;
        ctx.clearRect(0, 0, S, S);
        const shade = ctx.createRadialGradient(c - 18, c - 22, 8, c, c, c - 8);
        shade.addColorStop(0, fsShade(color, .34));
        shade.addColorStop(1, '#0c0a10');
        ctx.fillStyle = shade;
        ctx.beginPath(); ctx.arc(c, c, c - 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = color; ctx.globalAlpha = .9; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(c, c, c - 19, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        const symbol = typeof Teams !== 'undefined' ? Teams.letter(team) : String(team + 1);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '700 150px Georgia, serif';
        ctx.lineWidth = 4; ctx.strokeStyle = paint.outline;
        ctx.strokeText(symbol, c, c + 4);
        ctx.fillStyle = paint.ink;
        ctx.fillText(symbol, c, c + 4);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        tex.update(false);
        view.teamOrderTex.set(team, tex);
        return tex;
    },

    // The blazon on a banner must stay readable on both the pale orders and
    // the dark ones: dark ink on a light faction colour, bone on a dark one.
    emblemPaint(hex) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
        if (!m) return { ink: '#f4ecd9', outline: '#171310' };
        const n = parseInt(m[1], 16);
        const lum = (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
        return lum > 150 ? { ink: '#1a1418', outline: '#f4ecd9' } : { ink: '#f4ecd9', outline: '#171310' };
    },

    // The cloth of an objective flag, painted whole: the faction colour, the
    // folds, a bone rim and one large printed crest. Baking the crest into the
    // cloth (instead of a transparent emblem plane) keeps it from turning into
    // a black disc when the small flag is seen from across the table.
    factionFlagTexture(view, factionId) {
        if (!view.factionFlagTex) view.factionFlagTex = new Map();
        if (view.factionFlagTex.has(factionId)) return view.factionFlagTex.get(factionId);
        const W = 320, H = 180;
        const tex = new BABYLON.DynamicTexture('fs-objective-flag-' + factionId, { width: W, height: H }, view.scene, true);
        tex.hasAlpha = false;
        const ctx = /** @type {any} */ (tex.getContext());
        if (!ctx || typeof ctx.clearRect !== 'function') return tex;
        const color = FS_CATALOG.factionColor(factionId);
        ctx.clearRect(0, 0, W, H);
        const cloth = ctx.createLinearGradient(0, 0, 0, H);
        cloth.addColorStop(0, fsShade(color, 1.16));
        cloth.addColorStop(.55, color);
        cloth.addColorStop(1, fsShade(color, .68));
        ctx.fillStyle = cloth; ctx.fillRect(0, 0, W, H);
        // Woven folds: broad and translucent, never thin lines across the crest.
        for (let i = 1; i < 8; i++) {
            const x = W * i / 8;
            const fold = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
            fold.addColorStop(0, 'rgba(10,8,12,0)');
            fold.addColorStop(.5, 'rgba(10,8,12,.17)');
            fold.addColorStop(1, 'rgba(255,244,214,.06)');
            ctx.fillStyle = fold; ctx.fillRect(x - 16, 0, 32, H);
        }
        ctx.strokeStyle = 'rgba(244,236,217,.42)'; ctx.lineWidth = 5;
        ctx.strokeRect(5, 5, W - 10, H - 10);
        // A badge under the crest, dark on a pale cloth and bone on a dark one:
        // a bone eagle on a bone flag used to disappear, and a black cog on a
        // red flag turned into the black circle the players reported.
        const cx = W / 2, cy = H / 2;
        const m = /^#?([0-9a-f]{6})$/i.exec(String(color || ''));
        const n = m ? parseInt(m[1], 16) : 0;
        const lum = m ? (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 : 0;
        const badge = lum > 150 ? '#1a1512' : '#efe4c8';
        ctx.globalAlpha = .94; ctx.fillStyle = badge;
        ctx.beginPath(); ctx.arc(cx, cy, 68, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = .42; ctx.strokeStyle = lum > 150 ? '#efe4c8' : '#171310'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, 68, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        if (typeof FSIcons !== 'undefined' && FSIcons.canvas) {
            FSIcons.canvas(ctx, FSIcons.factionSigil(factionId), cx, cy, 118, null);
        }
        tex.update(false);
        view.factionFlagTex.set(factionId, tex);
        return tex;
    },

    // The cloth carries its whole print, so there is no separate emblem plane
    // whose transparent black could read as a hole at board distance.
    factionFlagMaterial(view, factionId, color) {
        const key = 'flag-cloth-' + factionId + '-' + color;
        const mat = view.material(key, '#ffffff');
        const tex = this.factionFlagTexture(view, factionId);
        if (mat.diffuseTexture !== tex) {
            mat.diffuseTexture = tex;
            mat.opacityTexture = null;
            mat.useAlphaFromDiffuseTexture = false;
            mat.backFaceCulling = false;
            mat.emissiveColor = BABYLON.Color3.Black();
        }
        return mat;
    },

    /** The canonical paint used by objective tokens owned by one Coalition team. */
    teamObjectiveColor(team) {
        return (FS_RULES_CONFIG.TEAM_COLORS || [])[team] || '#e3b64f';
    },

    /** The flag of a Coalition objective: the same team symbol and colour on every token. */
    teamObjectiveFlagTexture(view, team, color) {
        if (!view.teamFlagTex) view.teamFlagTex = new Map();
        if (view.teamFlagTex.has(team)) return view.teamFlagTex.get(team);
        const W = 320, H = 180;
        const tex = new BABYLON.DynamicTexture('fs-objective-team-flag-' + team, { width: W, height: H }, view.scene, true);
        tex.hasAlpha = false;
        const ctx = /** @type {any} */ (tex.getContext());
        if (!ctx || typeof ctx.clearRect !== 'function') return tex;
        ctx.clearRect(0, 0, W, H);
        const cloth = ctx.createLinearGradient(0, 0, 0, H);
        cloth.addColorStop(0, fsShade(color, 1.16));
        cloth.addColorStop(.55, color);
        cloth.addColorStop(1, fsShade(color, .68));
        ctx.fillStyle = cloth; ctx.fillRect(0, 0, W, H);
        for (let i = 1; i < 8; i++) {
            const x = W * i / 8;
            const fold = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
            fold.addColorStop(0, 'rgba(10,8,12,0)');
            fold.addColorStop(.5, 'rgba(10,8,12,.17)');
            fold.addColorStop(1, 'rgba(255,244,214,.06)');
            ctx.fillStyle = fold; ctx.fillRect(x - 16, 0, 32, H);
        }
        ctx.strokeStyle = 'rgba(244,236,217,.42)'; ctx.lineWidth = 5;
        ctx.strokeRect(5, 5, W - 10, H - 10);
        const cx = W / 2, cy = H / 2;
        const ink = this.emblemPaint(color).ink;
        ctx.globalAlpha = .94; ctx.fillStyle = ink;
        ctx.beginPath(); ctx.arc(cx, cy, 68, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        const symbol = typeof Teams !== 'undefined' ? Teams.letter(team) : String(team + 1);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '700 112px Georgia, serif';
        ctx.lineWidth = 3; ctx.strokeStyle = ink === '#1a1418' ? '#efe4c8' : '#171310';
        ctx.strokeText(symbol, cx, cy + 2);
        ctx.fillStyle = ink === '#1a1418' ? '#efe4c8' : '#171310';
        ctx.fillText(symbol, cx, cy + 2);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        tex.update(false);
        view.teamFlagTex.set(team, tex);
        return tex;
    },

    teamObjectiveFlagMaterial(view, team, color) {
        const key = 'flag-cloth-team-' + team + '-' + color;
        const mat = view.material(key, '#ffffff');
        const tex = this.teamObjectiveFlagTexture(view, team, color);
        if (mat.diffuseTexture !== tex) {
            mat.diffuseTexture = tex;
            mat.opacityTexture = null;
            mat.useAlphaFromDiffuseTexture = false;
            mat.backFaceCulling = false;
            mat.emissiveColor = BABYLON.Color3.Black();
        }
        return mat;
    },

    // The colour of a faction.
    factionColor(id) {
        return FS_CATALOG.factionColor(id);
    },

    // Classify names that have a clear prototype on the original system sheets.
    // Unknown names still receive a stable procedural biome below; no game art is used.
    worldType(name, world, tile) {
        if (world && world.type && /^(hive|terran|ice|polar|ocean|storm|rocky|belted|volcanic|organic|gas|dwarf|craftworld|bioship|necron|necronCity|acid|ringed)$/.test(world.type)) return world.type;
        const profile = fsPlanetProfile(name, tile);
        if (profile) return profile.type;
        const n = fsPlanetKey(name);
        const exact = {
            'alco': 'hive', 'hiveo': 'hive', 'grindis': 'hive', 'gorm': 'hive',
            'st antouns dock': 'hive', 'xana ii': 'hive',
            'emilien': 'craftworld', 'sunken': 'craftworld',
            'hive fleet leviathan': 'bioship',
            'darutha': 'organic', 'gowarga': 'organic', 'ymnirn': 'organic',
            'brimth': 'organic', 'golloch': 'organic', 'luddry': 'organic',
            'amunketh': 'organic', 'genesteal': 'organic', 'the vault of st antounus': 'organic',
            'ferricus': 'volcanic', 'barracha': 'volcanic', 'naraka': 'volcanic', 'awron': 'organic',
            'zandirea': 'polar', 'dysunn': 'storm', 'uzbull': 'dwarf', 'isthar': 'ice', 'chrysten': 'ice', 'delwidar': 'rocky',
            'eisen': 'rocky', 'tiltora': 'rocky', 'fendris': 'acid', 'carnac': 'necronCity',
            'oolith': 'ocean', 'esmyr': 'ocean', 'sarder': 'ringed',
            'an torren tooth': 'belted', 'gelida': 'gas', 'tilly iv': 'gas', 'aun sol': 'gas',
            'pyrrhia': 'necron',
        };
        if (exact[n]) return exact[n];
        if (/hive|city|dock|goliath/.test(n)) return 'hive';
        if (/leviathan|bioship|mothership|living ship/.test(n)) return 'bioship';
        if (/craftworld|eldar|sunken|emilien/.test(n)) return 'craftworld';
        if (/dwarf|moon|minor|small|asteroid/.test(n)) return 'dwarf';
        if (/gas|giant|jupiter|saturn|tempest|vigilus|shroud/.test(n)) return 'gas';
        if (/ice|frost|crucible|fenris|dysunn|zandirea|gelida/.test(n)) return 'ice';
        if (/ocean|sea|aqua|oolith|esm.?yr|tanoco/.test(n)) return 'ocean';
        if (/volcan|lava|ferricus|barracha|naraka|awron|pyrrhia/.test(n)) return 'volcanic';
        if (/organic|tyranid|genesteal|darutha|gowarga|ymnirn|brimth|golloch|luddry/.test(n)) return 'organic';
        if (/necron|tomb|machine|mechanicum|pyrrhia|machtraumung|runux/.test(n)) return 'necron';
        if (/smgrna|tyllerca|tw(y|i)ll|zaridge|lycium|isgil|delwidar|eisen|tiltora/.test(n)) return 'terran';
        // A few names in the source are deliberately left as normal varied worlds.
        return 'terran';
    },

    worldDiameter(name, world, tile) {
        return this.worldType(name, world, tile) === 'dwarf' ? this.PLANET_D * .78 : this.PLANET_D;
    },

    worldColor(name, tile) {
        const profile = fsPlanetProfile(name, tile);
        if (profile && profile.accent) return profile.accent;
        let h = 0;
        for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xffff;
        const hue = h % 360;
        return 'hsl(' + hue + ', 55%, 43%)';
    },

    // One landmark pass per named world. Family code below provides material;
    // this pass adds the surveyed silhouette (rift, ring, city plan, vortex,
    // coast, etc.) at its own hand-placed focal point and orientation.
    drawPlanetSignature(ctx, size, p, rand, patch) {
        if (!p) return;
        // Not every surveyed cue is a landform. Thin decorative scribbles
        // (storm eddies, ice fractures, machine circuits, wind shelves) made
        // the worlds look like tangled wire at board zoom. Keep only built-up
        // cities, molten rifts, craters and broad filled land/sea shapes.
        if (/wraithbone|sulfur|sand-arc|ash-ribbon|marbled|orbital-forge|wire|cage|graticule|ice|polar|frost|glacier|crag|storm|maelstrom|vortex|spiral|gyre|current|wind|shelf|rift|scar|ridge|fold|fault|diagonal|tooth|night-terminator|bioship|filigree|fleck|circuit|etched|cyan|plate|machine|organic|vein|eye|band|giant/i.test(p.motif)) return;
        const R = size / 2, x = p.x * size, y = p.y * size, a = p.angle || 0;
        const light = p.light, land = p.land, dark = p.shadow, accent = p.accent;
        const stroke = (color, alpha, width, fn) => {
            ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width;
            ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); fn(); ctx.stroke();
        };
        ctx.save();
        if (/wraithbone/.test(p.motif)) {
            // Craftworlds read as an inhabited living framework, not a rocky
            // globe: a continuous bone spine with open, branch-like ribs.
            stroke(light, .5, 8, () => { ctx.moveTo(x - 176, y + 96); ctx.bezierCurveTo(x - 74, y + 42, x + 36, y - 24, x + 177, y - 93); });
            for (let i = 0; i < 9; i++) {
                const t = i / 8, bx = x - 153 + t * 300, by = y + 82 - t * 162;
                const side = i % 2 ? -1 : 1;
                stroke(i % 3 ? accent : light, .34, 4, () => {
                    ctx.moveTo(bx, by); ctx.bezierCurveTo(bx + 15, by + side * 30,
                        bx + (i - 4) * 14, by + side * 54, bx + (i - 4) * 22, by + side * (76 + (i % 3) * 11));
                });
            }
            for (let i = 0; i < 7; i++) patch(x - 92 + i * 30, y + 45 - i * 16, 8, 5, accent, .32, a);
        } else if (/lava-limb/.test(p.motif)) {
            // Naraka: a cooled basalt day side and an open lava sea along the
            // eastern limb. The fire is a body of molten rock with crust islands
            // and two wide rivers, not a bundle of glowing wires.
            ctx.save();
            ctx.globalAlpha = .52; ctx.fillStyle = dark;
            ctx.beginPath(); ctx.ellipse(R + 126, R + 4, 156, 280, a, -Math.PI * .76, Math.PI * .76); ctx.fill();
            const seaPts = fsLandPoints(rand, R + 184, R + 8, 188, .18, 1.22, 26);
            fsTraceLand(ctx, seaPts);
            const sea = ctx.createRadialGradient(R + 134, R + 2, 10, R + 156, R + 6, 238);
            sea.addColorStop(0, 'rgba(255,196,120,.96)');
            sea.addColorStop(.42, 'rgba(255,112,46,.90)');
            sea.addColorStop(.78, 'rgba(214,58,28,.74)');
            sea.addColorStop(1, 'rgba(150,34,18,.55)');
            ctx.globalAlpha = 1; ctx.fillStyle = sea; ctx.fill();
            ctx.save(); fsTraceLand(ctx, seaPts); ctx.clip();
            // Hot currents inside the sea.
            for (let i = 0; i < 9; i++) {
                patch(R + 134 + (rand() - .5) * 150, R + (rand() - .5) * 330,
                    12 + rand() * 38, 5 + rand() * 17, i % 3 ? '#ffd08a' : '#ff8a3d', .30 + rand() * .35, (rand() - .5) * .5);
            }
            // Cold crust islands break the molten surface into a real coast.
            for (let i = 0; i < 5; i++) {
                const isle = fsLandPoints(rand, R + 150 + (rand() - .5) * 105, R + (rand() - .5) * 310,
                    18 + rand() * 34, rand() * 3, .85, 14);
                fsTraceLand(ctx, isle);
                ctx.globalAlpha = .62; ctx.fillStyle = i % 2 ? '#2a191a' : '#47241f'; ctx.fill();
            }
            ctx.restore();
            // Fissures leave the sea and branch into the cooled basalt. They are
            // real cracks — thin, angular, narrowing — not smooth neon pipes:
            // the lava is concentrated at the limb, the day side only bleeds.
            const fissure = (fx, fy, angle, len, width, depth) => {
                if (depth <= 0 || width < .55) return;
                const steps = 5;
                ctx.beginPath(); ctx.moveTo(fx, fy);
                let px = fx, py = fy, aa = angle;
                for (let k = 0; k < steps; k++) {
                    aa += (rand() - .5) * .42;
                    px += Math.cos(aa) * len / steps;
                    py += Math.sin(aa) * len / steps;
                    ctx.lineTo(px, py);
                }
                ctx.lineCap = 'round'; ctx.lineJoin = 'round';
                ctx.globalAlpha = .12; ctx.strokeStyle = '#ff3d10'; ctx.lineWidth = width * 4.6; ctx.stroke();
                ctx.globalAlpha = .44; ctx.strokeStyle = '#ff5a1e'; ctx.lineWidth = width * 2.1; ctx.stroke();
                ctx.globalAlpha = .92; ctx.strokeStyle = width > 3 ? '#ffb45f' : '#ff7a2e'; ctx.lineWidth = width; ctx.stroke();
                fissure(px, py, aa - .62 - rand() * .28, len * (.52 + rand() * .18), width * .58, depth - 1);
                if (width > 2) fissure(px, py, aa + .54 + rand() * .3, len * (.48 + rand() * .2), width * .50, depth - 1);
            };
            for (let i = 0; i < 3; i++) {
                const sy = 116 + i * 124 + (rand() - .5) * 28;
                fissure(size - 108, sy, Math.PI + (rand() - .5) * .30, 126 + rand() * 54, 4.4 + rand() * 1.6, 3);
            }
            // One quiet crack on the western rim, so the day side is not dead.
            fissure(R - 186, R - 158, .35, 116, 1.8, 2);
            // Cooling pools on the basalt: warm eyes with a dark, cracked rim.
            for (const [px, py, pr] of [[142, 138, 17], [214, 352, 14], [106, 394, 11], [238, 218, 10]]) {
                const pool = ctx.createRadialGradient(px, py, 0, px, py, pr * 2.8);
                pool.addColorStop(0, 'rgba(255,178,96,.90)');
                pool.addColorStop(.55, 'rgba(255,100,44,.42)');
                pool.addColorStop(1, 'rgba(255,80,36,0)');
                ctx.globalAlpha = 1; ctx.fillStyle = pool;
                ctx.beginPath(); ctx.arc(px, py, pr * 2.8, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = .95; ctx.fillStyle = accent;
                ctx.beginPath(); ctx.ellipse(px, py, pr, pr * .66, -.2, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        } else if (/sulfur-storm/.test(p.motif)) {
            for (let i = 0; i < 5; i++) {
                ctx.globalAlpha = .25 - i * .025; ctx.strokeStyle = i % 2 ? light : accent; ctx.lineWidth = 23 - i * 3;
                ctx.beginPath(); ctx.ellipse(x, y, 174 - i * 22, 77 - i * 10, a + i * .08, .2 + i * .16, Math.PI * 1.72 + i * .13); ctx.stroke();
            }
            for (let i = 0; i < 12; i++) patch(x + (rand() - .5) * 220, y + (rand() - .5) * 116,
                26 + rand() * 52, 8 + rand() * 18, i % 3 ? land : accent, .18, a + (rand() - .5));
        } else if (/sand-arcs/.test(p.motif)) {
            // Carrion: a few broad, soft sediment folds. Keep the face readable;
            // repeated parallel strokes were looking like drawn wires.
            ctx.save(); ctx.translate(R, R); ctx.rotate(a);
            for (const [offset, width, color, alpha] of [[-42, 48, light, .28], [10, 57, dark, .24], [67, 42, land, .2]]) {
                ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.beginPath();
                ctx.moveTo(-302, offset - width * .4);
                ctx.bezierCurveTo(-196, offset - width * 1.1, -75, offset + width * .8, 25, offset + width * .18);
                ctx.bezierCurveTo(128, offset - width * .42, 215, offset - width * .65, 310, offset + width * .1);
                ctx.bezierCurveTo(205, offset + width * .72, 116, offset + width * .1, 20, offset + width * .7);
                ctx.bezierCurveTo(-94, offset + width * 1.15, -195, offset - width * .1, -302, offset + width * .45);
                ctx.closePath(); ctx.fill();
            }
            ctx.restore();
        } else if (/ash-ribbon/.test(p.motif)) {
            // Lycium's ash ribbon is a single subdued diagonal band, not a stack of wires.
            stroke(light, .24, 30, () => {
                ctx.moveTo(20, y - 146); ctx.bezierCurveTo(x - 80, y - 70, x + 54, y + 65, size - 14, y + 138);
            });
        } else if (/marbled-red/.test(p.motif)) {
            for (let i = 0; i < 22; i++) {
                const t = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 205;
                patch(R + Math.cos(t) * d, R + Math.sin(t) * d * .78, 18 + rand() * 52, 8 + rand() * 26,
                    i % 3 ? land : light, .22 + rand() * .17, a + (rand() - .5) * .9);
            }
            for (let i = 0; i < 8; i++) stroke(accent, .3, 2.4, () => {
                const yy = y - 115 + i * 31; ctx.moveTo(x - 108, yy);
                ctx.bezierCurveTo(x - 38, yy - 18, x + 23, yy + 23, x + 118, yy - 8);
            });
        } else if (/orbital-forge/.test(p.motif)) {
            // Forge worlds are industrial systems, not volcanic planets with
            // random lava veins: show nested foundry districts and radial works.
            for (let i = 0; i < 6; i++) {
                const rx = 42 + i * 27, ry = rx * .67;
                ctx.globalAlpha = .32 - i * .025; ctx.strokeStyle = i % 2 ? accent : light;
                ctx.lineWidth = i === 2 ? 7 : 3;
                ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, .12 + i * .08, Math.PI * 1.86 - i * .07); ctx.stroke();
            }
            for (let i = 0; i < 10; i++) {
                const t = i * Math.PI / 5 + a, r0 = 48, r1 = 178 + (i % 3) * 12;
                stroke(i % 2 ? accent : light, .48, i % 3 === 0 ? 5 : 2.5, () => {
                    ctx.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0 * .7);
                    ctx.lineTo(x + Math.cos(t) * (r1 - 18), y + Math.sin(t) * (r1 - 18) * .7);
                    ctx.lineTo(x + Math.cos(t + .06) * r1, y + Math.sin(t + .06) * r1 * .7);
                });
                ctx.save(); ctx.translate(x + Math.cos(t) * (r1 - 26), y + Math.sin(t) * (r1 - 26) * .7); ctx.rotate(t);
                ctx.globalAlpha = .55; ctx.fillStyle = i % 2 ? land : accent; ctx.fillRect(-11, -7, 22, 14); ctx.restore();
            }
            for (let i = 0; i < 8; i++) {
                const bx = x + (i % 4 - 1.5) * 31, by = y + (Math.floor(i / 4) - .5) * 36;
                ctx.globalAlpha = .25; ctx.strokeStyle = accent; ctx.lineWidth = 3; ctx.strokeRect(bx - 12, by - 9, 24, 18);
                ctx.globalAlpha = .42; ctx.fillStyle = light; ctx.fillRect(bx - 4, by - 3, 8, 6);
            }
        } else if (/^city-broken$/.test(p.motif)) {
            // Grindis 2B: a near-black unbuilt hemisphere beside a bright
            // industrial crescent. Arcs and conduits hug that boundary.
            ctx.globalAlpha = .95; ctx.fillStyle = dark; ctx.beginPath();
            ctx.moveTo(x + 28, -18);
            ctx.bezierCurveTo(x + 78, 84, x + 14, 172, x + 60, 258);
            ctx.bezierCurveTo(x + 109, 345, x + 38, 430, x + 69, size + 18);
            ctx.lineTo(size + 18, size + 18); ctx.lineTo(size + 18, -18); ctx.closePath(); ctx.fill();
            for (let i = 0; i < 7; i++) {
                const rx = 76 + i * 22, ry = rx * .77;
                ctx.globalAlpha = .24 + (i % 3) * .035; ctx.strokeStyle = i % 2 ? light : land;
                ctx.lineWidth = i === 3 ? 5 : 2.2; ctx.beginPath();
                ctx.ellipse(x + 22, y, rx, ry, a, -1.34, 1.34); ctx.stroke();
            }
            for (let i = 0; i < 9; i++) {
                const yy = 30 + i * 55, startX = x - 194 + (i % 3) * 12;
                stroke(i % 3 ? land : light, .43, i % 3 ? 2 : 3.5, () => {
                    ctx.moveTo(startX, yy); ctx.bezierCurveTo(x - 88, yy - 18, x - 36, yy + 22, x + 43, yy + (i % 2 ? 11 : -12));
                });
            }
            for (let i = 0; i < 62; i++) {
                const t = -1.42 + rand() * 2.84, d = 62 + rand() * 155;
                const bx = x + 22 + Math.cos(t + a) * d, by = y + Math.sin(t + a) * d * .76;
                if (bx > x + 69 + Math.sin(by * .025) * 20) continue;
                ctx.save(); ctx.translate(bx, by); ctx.rotate(a + (rand() - .5) * .5);
                ctx.globalAlpha = .42 + rand() * .27; ctx.fillStyle = i % 4 ? light : land;
                ctx.fillRect(-2, -1.5, 4 + rand() * 5, 2 + rand() * 3); ctx.restore();
            }
            for (let i = 0; i < 7; i++) {
                const ny = y - 160 + i * 51, nx = x + 55 + Math.sin(i * 1.7) * 12;
                patch(nx, ny, 8 + rand() * 6, 5 + rand() * 4, accent, .72, a);
                patch(nx, ny, 3, 2, '#ffb35f', .8, a);
            }
        } else if (/^city-grid$/.test(p.motif)) {
            // Grindis 3B: a continuous metal-city lattice with distributed
            // reactors, conduits and perimeter antennae; no central bullseye.
            for (let i = -5; i <= 5; i++) {
                const offset = i * 42;
                stroke(i % 3 ? land : light, i % 3 ? .22 : .36, i % 3 ? 2 : 3, () => {
                    ctx.moveTo(x + offset - 22, -18);
                    ctx.bezierCurveTo(x + offset + 12, 118, x + offset - 19, 304, x + offset + 28, size + 18);
                });
                stroke(i % 3 ? land : light, i % 3 ? .2 : .32, i % 3 ? 2 : 3, () => {
                    ctx.moveTo(-18, y + offset + 16);
                    ctx.bezierCurveTo(128, y + offset - 20, 330, y + offset + 23, size + 18, y + offset - 12);
                });
            }
            for (let i = 0; i < 95; i++) {
                const bx = 28 + rand() * 456, by = 28 + rand() * 456;
                const roadX = Math.abs(((bx - x + 21) % 42) - 21), roadY = Math.abs(((by - y - 16) % 42) - 21);
                if (roadX < 5 || roadY < 5) continue;
                ctx.save(); ctx.translate(bx, by); ctx.rotate(a + (rand() - .5) * .22);
                ctx.globalAlpha = .26 + rand() * .27; ctx.fillStyle = i % 5 ? land : light;
                ctx.fillRect(-3 - rand() * 2, -2, 7 + rand() * 4, 3 + rand() * 3); ctx.restore();
            }
            const hubs = [[.24,.28],[.68,.26],[.48,.48],[.28,.72],[.73,.73],[.56,.84],[.83,.48]];
            for (const [from, to, bendX, bendY] of [[0,1,.46,.19],[1,6,.8,.37],[6,4,.83,.62],[4,5,.65,.81],[5,3,.39,.83],[3,0,.2,.49],[0,2,.35,.38],[2,1,.59,.37],[2,3,.39,.62],[2,6,.68,.5],[2,4,.61,.65]]) {
                const [ax, ay] = hubs[from], [bx, by] = hubs[to];
                ctx.globalAlpha = .27; ctx.strokeStyle = accent; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.moveTo(ax * size, ay * size);
                ctx.lineTo(bendX * size, bendY * size); ctx.lineTo(bx * size, by * size); ctx.stroke();
            }
            for (const [hx, hy] of hubs) {
                const hx0 = hx * size, hy0 = hy * size;
                patch(hx0, hy0, 12, 9, accent, .68, a); patch(hx0, hy0, 4, 3, '#ffd58b', .9, 0);
            }
            for (let i = 0; i < 20; i++) {
                const ang = i * Math.PI / 10 + a, bx = R + Math.cos(ang) * 244, by = R + Math.sin(ang) * 244;
                stroke(i % 3 ? light : accent, .4, 2, () => {
                    ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(ang) * (8 + (i % 4) * 3), by + Math.sin(ang) * (8 + (i % 4) * 3));
                });
            }
        } else if (/^city|megacity|radial-city|necropolis/.test(p.motif)) {
            // Imperium/hive settlements use fine streets and dense districts;
            // ancient machine worlds use fewer, larger cold geometric plates.
            const ancient = p.type === 'necron' || p.type === 'necronCity';
            const n = ancient ? 4 : 7;
            for (let i = 0; i < n; i++) {
                const rx = (34 + i * (ancient ? 24 : 18)) * (p.type === 'hive' ? 1.08 : 1);
                const ry = rx * (.58 + ((i + Math.round(x)) % 3) * .09);
                const start = i % 2 ? -.1 : .48, end = i % 2 ? 4.95 : 5.82;
                ctx.globalAlpha = ancient ? .3 : .24;
                ctx.strokeStyle = i % 2 ? accent : light; ctx.lineWidth = ancient ? 3 : 2;
                ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, start, end); ctx.stroke();
            }
            for (let i = 0; i < (ancient ? 7 : 11); i++) {
                const t = i / (ancient ? 7 : 11) * Math.PI * 2 + a;
                const r0 = 14 + rand() * 15, r1 = 72 + rand() * 30;
                stroke(ancient ? accent : land, ancient ? .38 : .32, ancient ? 2.4 : 1.7, () => {
                    ctx.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0 * .72);
                    ctx.quadraticCurveTo(x + Math.cos(t + .14) * r1 * .56, y + Math.sin(t + .14) * r1 * .48,
                        x + Math.cos(t) * r1, y + Math.sin(t) * r1 * .72);
                });
            }
            for (let i = 0; i < 68; i++) {
                const t = rand() * Math.PI * 2, r = 24 + rand() * 90;
                const bx = x + Math.cos(t) * r, by = y + Math.sin(t) * r * .66;
                ctx.save(); ctx.translate(bx, by); ctx.rotate(a + (rand() - .5) * .8);
                ctx.globalAlpha = ancient ? .48 : .36; ctx.fillStyle = i % 5 ? land : light;
                ctx.fillRect(-2, -1.4, 3 + rand() * 4, 2 + rand() * 3); ctx.restore();
            }
            if (p.motif.includes('grid')) {
                for (let i = -3; i <= 3; i++) {
                    const offset = i * 26;
                    stroke(i % 2 ? light : accent, .22, 2, () => {
                        ctx.moveTo(x - 116 + offset, y - 126); ctx.lineTo(x - 90 + offset, y - 48);
                        ctx.lineTo(x - 104 + offset, y + 34); ctx.lineTo(x - 74 + offset, y + 124);
                        ctx.moveTo(x - 132, y - 94 + offset); ctx.lineTo(x - 24, y - 78 + offset);
                        ctx.lineTo(x + 72, y - 97 + offset); ctx.lineTo(x + 133, y - 72 + offset);
                    });
                }
            }
        } else if (/^industrial-ring$/.test(p.motif)) {
            // Andelis: a built-up ring ON the surface around an open inner sea.
            // These broken, low-contrast arcs are districts and roads, not orbit lines.
            for (let i = 0; i < 5; i++) {
                const rx = 116 + i * 21, ry = rx * .72;
                ctx.globalAlpha = .20 + (i % 2) * .035;
                ctx.strokeStyle = i % 2 ? light : land; ctx.lineWidth = i === 2 ? 5 : 2.2;
                ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, .2 + i * .18, 5.55 - i * .13); ctx.stroke();
            }
            for (let i = 0; i < 8; i++) {
                const t = i * Math.PI / 4 + a, r0 = 104, r1 = 218;
                stroke(i % 3 ? land : accent, .34, i % 3 ? 2 : 3, () => {
                    ctx.moveTo(x + Math.cos(t) * r0, y + Math.sin(t) * r0 * .72);
                    ctx.lineTo(x + Math.cos(t + .035) * r1, y + Math.sin(t + .035) * r1 * .72);
                });
            }
            for (let i = 0; i < 52; i++) {
                const t = rand() * Math.PI * 2, d = 142 + rand() * 63;
                const bx = x + Math.cos(t) * d, by = y + Math.sin(t) * d * .72;
                ctx.save(); ctx.translate(bx, by); ctx.rotate(t + a);
                ctx.globalAlpha = .28 + rand() * .18; ctx.fillStyle = i % 4 ? land : light;
                ctx.fillRect(-3, -2, 6 + rand() * 4, 3 + rand() * 3); ctx.restore();
            }
        } else if (/^ringed-continents$/.test(p.motif)) {
            // Sarder keeps faint surface markings; its wide orbital annuli are
            // separate world-space geometry and never cross the painted face.
            ctx.save(); ctx.translate(x, y); ctx.rotate(a);
            for (let i = -3; i <= 3; i++) {
                const offset = i * 27;
                stroke(i % 2 ? light : land, .13, 1.3, () => {
                    ctx.moveTo(-178, offset - 45); ctx.bezierCurveTo(-68, offset - 30, 62, offset + 24, 178, offset + 42);
                });
            }
            ctx.restore();
            for (const [dx, dy, r] of [[-82,-46,24],[37,31,32],[106,-72,18]]) {
                ctx.globalAlpha = .23; ctx.strokeStyle = light; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.ellipse(x + dx, y + dy, r, r * .72, a, 0, Math.PI * 2); ctx.stroke();
            }
        } else if (/^impact-basin-debris$/.test(p.motif)) {
            // An Torren Tooth and Tolgorin: one unmistakable impact basin;
            // small true craters stay on the surface, debris does not.
            const bx = x, by = y, basin = 78;
            // Ejecta blanket: paler ground the raised rim stands on.
            ctx.globalAlpha = .5; ctx.fillStyle = light;
            ctx.beginPath(); ctx.ellipse(bx, by, basin * 1.28, basin * 1.28 * .79, a, 0, Math.PI * 2); ctx.fill();
            // The bowl: a radial fall from a dark heart to the lit inner wall,
            // so the crater reads as a hole in the ground, not a stain.
            const bowl = ctx.createRadialGradient(bx - basin * .18, by - basin * .18, basin * .1, bx, by, basin);
            bowl.addColorStop(0, dark);
            bowl.addColorStop(.62, dark);
            bowl.addColorStop(.88, land);
            bowl.addColorStop(1, light);
            ctx.globalAlpha = .95; ctx.fillStyle = bowl;
            ctx.beginPath(); ctx.ellipse(bx, by, basin, basin * .79, a, 0, Math.PI * 2); ctx.fill();
            // The rim crest stands proud; its far inner wall falls in shadow.
            ctx.globalAlpha = .75; ctx.strokeStyle = light; ctx.lineWidth = 7;
            ctx.beginPath(); ctx.ellipse(bx - 3, by - 4, basin + 6, (basin + 6) * .79, a, .15, 5.9); ctx.stroke();
            ctx.globalAlpha = .5; ctx.strokeStyle = dark; ctx.lineWidth = 8;
            ctx.beginPath(); ctx.ellipse(bx + 4, by + 5, basin - 7, (basin - 7) * .79, a, .7, 3.6); ctx.stroke();
            for (const [dx, dy, r] of [[-110,-54,13],[-44,-154,10],[126,-86,14],[54,130,9],[-148,104,11]]) {
                ctx.globalAlpha = .4; ctx.fillStyle = dark;
                ctx.beginPath(); ctx.ellipse(x + dx, y + dy, r, r * .72, a, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = .22; ctx.strokeStyle = light; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.ellipse(x + dx - 2, y + dy - 2, r + 2, (r + 2) * .7, a, 0, Math.PI * 2); ctx.stroke();
            }
        } else if (/^wire-cage-craters$/.test(p.motif)) {
            // Talferin's fine net is a regular surface graticule, not loose scratches.
            // Its large spiked cage is built separately outside the planet disc.
            for (let i = -4; i <= 4; i++) {
                const off = i * 39;
                stroke(i % 2 ? dark : dark, .19, 1.2, () => {
                    ctx.moveTo(x + off, 18); ctx.bezierCurveTo(x + off * .72, 155, x + off * .72, 357, x + off, size - 18);
                });
                stroke(i % 2 ? dark : dark, .16, 1.2, () => {
                    ctx.moveTo(18, y + off); ctx.bezierCurveTo(158, y + off * .72, 354, y + off * .72, size - 18, y + off);
                });
            }
            for (const [dx, dy, r] of [[-118,-76,26],[-42,-132,18],[73,-86,31],[124,28,21],[-84,68,35],[22,122,24]]) {
                ctx.globalAlpha = .4; ctx.fillStyle = dark;
                ctx.beginPath(); ctx.ellipse(x + dx, y + dy, r, r * .75, a, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = .31; ctx.strokeStyle = light; ctx.lineWidth = 2.2;
                ctx.beginPath(); ctx.ellipse(x + dx - 3, y + dy - 3, r + 3, (r + 3) * .76, a, .1, 5.7); ctx.stroke();
            }
        } else if (/^(band|giant|spiral-cyclone)/.test(p.motif)) {
            // Large atmospheric lanes, not small repeated cloud dashes.
            for (let i = -2; i <= 2; i++) {
                const yy = y + i * 52;
                stroke(i % 2 ? light : accent, i === 0 ? .34 : .23, i === 0 ? 24 : 15, () => {
                    ctx.moveTo(-15, yy + Math.sin(a) * 18);
                    ctx.bezierCurveTo(size * .27, yy - 34, size * .62, yy + 37, size + 15, yy - 6);
                });
            }
            if (/spiral-cyclone/.test(p.motif)) {
                // Aun Sol: a diffuse off-centre cloud head, with long open
                // streamers sweeping past it. No concentric loops or bullseye.
                const cx = x + 74, cy = y - 43;
                patch(cx, cy, 86, 49, light, .23, a - .12);
                patch(cx - 9, cy + 2, 39, 24, '#e3e2d2', .2, a + .08);
                const streamers = [
                    [cx - 168, cy + 88, cx - 112, cy + 39, cx - 44, cy + 73, cx + 22, cy + 22, cx + 118, cy - 18, cx + 167, cy - 90, 25, .24],
                    [cx - 150, cy + 142, cx - 78, cy + 96, cx - 22, cy + 109, cx + 38, cy + 61, cx + 104, cy + 29, cx + 179, cy + 14, 15, .2],
                    [cx - 179, cy + 28, cx - 122, cy - 8, cx - 66, cy + 4, cx - 12, cy - 27, cx + 58, cy - 68, cx + 123, cy - 116, 10, .18],
                ];
                for (const [x0, y0, c1x, c1y, c2x, c2y, mx, my, c3x, c3y, x1, y1, width, alpha] of streamers) {
                    stroke(light, alpha, width, () => {
                        ctx.moveTo(x0, y0); ctx.bezierCurveTo(c1x, c1y, c2x, c2y, mx, my);
                        ctx.bezierCurveTo(c3x, c3y, (c3x + x1) / 2, (c3y + y1) / 2, x1, y1);
                    });
                }
                // Aun Sol's warm eastern spots and the small rust-coloured moon
                // near the north-west limb are part of its identity, not generic
                // atmosphere noise.
                for (const [dx, dy, r] of [[112, 42, 7], [148, 86, 5], [72, 126, 6], [176, 128, 4], [132, 154, 5]]) {
                    patch(cx + dx, cy + dy, r * 1.8, r, '#efa45d', .5, -.2);
                    patch(cx + dx, cy + dy, r * .7, r * .55, '#ffe0a0', .64, 0);
                }
                const moonX = x - 105, moonY = y - 55, moonR = 27;
                const moon = ctx.createRadialGradient(moonX - 8, moonY - 8, 2, moonX, moonY, moonR);
                moon.addColorStop(0, '#b66d50'); moon.addColorStop(.62, '#754638'); moon.addColorStop(1, '#342a2c');
                ctx.globalAlpha = .95; ctx.fillStyle = moon; ctx.beginPath(); ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2); ctx.fill();
                for (let i = 0; i < 7; i++) patch(moonX + (rand() - .5) * 34, moonY + (rand() - .5) * 32,
                    2 + rand() * 5, 1.5 + rand() * 3, '#d49a76', .2, rand());
            } else if (/storm/.test(p.motif)) {
                // A storm field carries several broad, displaced eddies—not a
                // single centered spiral stamped over every ocean world.
                for (const [dx, dy, rx, ry] of [[-92, -38, 62, 25], [70, 26, 48, 19], [8, 108, 37, 16]]) {
                    ctx.globalAlpha = .16; ctx.strokeStyle = accent; ctx.lineWidth = 9;
                    ctx.beginPath(); ctx.ellipse(x + dx, y + dy, rx, ry, a, .2, Math.PI * 1.52); ctx.stroke();
                }
            }
        } else if (/ice|polar|frost|glacier|crags/.test(p.motif)) {
            // A broad frozen cap/ribbon and jagged fracture shelves; the chosen
            // recipe position distinguishes one pole, an equatorial channel,
            // and a uniformly glacial surface.
            const capY = p.motif.includes('polar') ? (y < R ? 88 : size - 88) : y;
            patch(x, capY, p.motif.includes('polar') ? 205 : 150, p.motif.includes('polar') ? 92 : 54, light, .42, a);
            patch(x + 13, capY - 7, 132, 44, accent, .18, a - .1);
            for (let i = -4; i <= 4; i++) {
                const dx = i * 25;
                stroke(i % 2 ? light : accent, .3, 3, () => {
                    ctx.moveTo(x + dx - 100, capY - 40); ctx.lineTo(x + dx - 52, capY - 5);
                    ctx.lineTo(x + dx - 21, capY - 18); ctx.lineTo(x + dx + 17, capY + 26);
                    ctx.lineTo(x + dx + 68, capY + 9); ctx.lineTo(x + dx + 106, capY + 44);
                });
            }
        } else if (/night-terminator/.test(p.motif)) {
            const terminator = ctx.createLinearGradient(x - 48, 0, x + 58, 0);
            terminator.addColorStop(0, 'rgba(4,10,23,0)'); terminator.addColorStop(.42, 'rgba(4,9,21,.18)');
            terminator.addColorStop(.62, 'rgba(3,7,18,.78)'); terminator.addColorStop(1, 'rgba(2,5,14,.96)');
            ctx.globalAlpha = .72; ctx.fillStyle = terminator; ctx.fillRect(0, 0, size, size);
            // No drawn terminator stroke: the illumination boundary is a broad
            // atmospheric shadow, never a thin gold filament over the ocean.
        } else if (/spiral-seas/.test(p.motif)) {
            // Darutha / Gowarga: branching inland seas cut through earthy land.
            // The channels meander across the face; they do not coil into rings.
            ctx.save(); ctx.translate(x, y); ctx.rotate(a);
            ctx.globalAlpha = .68; ctx.strokeStyle = accent; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 38;
            ctx.beginPath(); ctx.moveTo(-284, 58);
            ctx.bezierCurveTo(-205, 4, -158, -22, -91, 12);
            ctx.bezierCurveTo(-30, 44, -24, 92, 38, 68);
            ctx.bezierCurveTo(97, 45, 65, -8, 119, -38);
            ctx.bezierCurveTo(163, -62, 218, -72, 290, -126); ctx.stroke();
            ctx.globalAlpha = .53; ctx.lineWidth = 23;
            ctx.beginPath(); ctx.moveTo(-38, 76);
            ctx.bezierCurveTo(-4, 120, 25, 142, 18, 205);
            ctx.bezierCurveTo(15, 235, 45, 251, 82, 273); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(115, -37);
            ctx.bezierCurveTo(153, -11, 181, 12, 203, 60);
            ctx.bezierCurveTo(224, 105, 265, 115, 304, 126); ctx.stroke();
            // Broken pale shallows sit along the river bends, never as nested loops.
            ctx.globalAlpha = .3; ctx.strokeStyle = light; ctx.lineWidth = 6;
            ctx.beginPath(); ctx.moveTo(-258, 51); ctx.bezierCurveTo(-170, -1, -127, 11, -88, 34);
            ctx.bezierCurveTo(-34, 65, -11, 95, 37, 74); ctx.bezierCurveTo(102, 44, 72, -1, 127, -28); ctx.stroke();
            ctx.restore();
        } else if (/vortex|spiral|maelstrom|gyres|current-fan/.test(p.motif)) {
            for (let i = 0; i < 5; i++) {
                ctx.globalAlpha = .28 - i * .035; ctx.strokeStyle = i % 2 ? light : accent; ctx.lineWidth = 12 - i;
                ctx.beginPath(); ctx.ellipse(x, y, 118 - i * 17, 59 - i * 8, a + i * .09, .18 + i * .21, Math.PI * 1.52 + i * .21); ctx.stroke();
            }
            for (let i = 0; i < 8; i++) patch(x + (rand() - .5) * 160, y + (rand() - .5) * 100,
                18 + rand() * 38, 5 + rand() * 10, i % 2 ? light : accent, .14 + rand() * .09, a + (rand() - .5));
        } else if (p.motif === 'continent-west') {
            // Smgrna: one inland lake in the broad western continent. The small
            // inlet has its own water colour and a quiet shore, not a channel.
            const lakeX = x + 68, lakeY = y + 27;
            ctx.globalAlpha = .82; ctx.fillStyle = p.base;
            ctx.beginPath(); ctx.ellipse(lakeX, lakeY, 15, 9, a, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = .38; ctx.strokeStyle = light; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(lakeX, lakeY, 18, 12, a, 0, Math.PI * 2); ctx.stroke();
        } else if (/continent|coast|land|mottled|delta|sea|channel|islands|archipelago/.test(p.motif)) {
            // The base painter already lays the main continent and its capes.
            // Only true island recipes add separate islets here; extra closed
            // land spots on top of a continent just doubled the silhouettes.
            if (/island|archipelago/.test(p.motif)) {
                const spots = fsLandSpots(rand, 5, R, size, 8, 18);
                for (const spot of spots) {
                    const pts = fsLandPoints(rand, spot.x, spot.y, spot.s, (rand() - .5) * 3, .66, 12);
                    ctx.globalAlpha = .9; ctx.fillStyle = land;
                    fsTraceLand(ctx, pts); ctx.fill();
                }
            }
            if (/channel|sea|braid|river/.test(p.motif)) {
                stroke(p.base, .42, 17, () => {
                    ctx.moveTo(x - 145, y + 28);
                    ctx.bezierCurveTo(x - 70, y - 38, x - 18, y + 70, x + 22, y + 4);
                    ctx.bezierCurveTo(x + 64, y - 54, x + 95, y + 44, x + 150, y - 17);
                });
            }
        } else if (/crater|impact|basin/.test(p.motif)) {
            const count = /dense|lava-field|craters/.test(p.motif) ? 32 : 14;
            for (let i = 0; i < count; i++) {
                const t = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 210;
                const cx = R + Math.cos(t) * d, cy = R + Math.sin(t) * d * .78;
                const r = 4 + rand() * (i % 7 === 0 ? 20 : 10);
                patch(cx, cy, r, r * (.62 + rand() * .2), dark, .24, a);
                ctx.globalAlpha = .28; ctx.strokeStyle = i % 3 ? light : accent; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.ellipse(cx - 1.5, cy - 1, r, r * .65, a, .1, Math.PI * 1.8); ctx.stroke();
            }
            if (/rift|great-rift/.test(p.motif)) stroke(accent, .42, 5, () => {
                ctx.moveTo(x - 150, y - 170); ctx.lineTo(x - 36, y - 58); ctx.lineTo(x - 12, y - 8);
                ctx.lineTo(x + 19, y + 16); ctx.lineTo(x + 52, y + 106); ctx.lineTo(x + 146, y + 185);
            });
        } else if (/wind-shelves/.test(p.motif)) {
            // Brimth: three broad diagonal dust sheets over dark, broken terrain.
            // They are long, gently bending plumes—not nested loops or curlicues.
            ctx.save(); ctx.translate(R, R); ctx.rotate(a);
            for (const [offset, width, color, alpha] of [[-92, 27, dark, .28], [-34, 38, light, .32], [34, 31, land, .28], [96, 24, light, .22]]) {
                ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.beginPath();
                ctx.moveTo(-310, offset - width * .35);
                ctx.bezierCurveTo(-150, offset - width, 18, offset + width * .45, 170, offset - width * .15);
                ctx.bezierCurveTo(238, offset - width * .38, 292, offset - width * .12, 326, offset + width * .1);
                ctx.bezierCurveTo(196, offset + width * .65, 16, offset + width * .12, -160, offset + width * .72);
                ctx.closePath(); ctx.fill();
            }
            // A few angular dark ridges sit at the limb, away from the smooth bands.
            for (let i = 0; i < 9; i++) {
                const yy = -185 + i * 44, xx = -225 + (i % 3) * 13;
                ctx.globalAlpha = .32; ctx.fillStyle = dark; ctx.beginPath();
                ctx.moveTo(xx, yy + 18); ctx.lineTo(xx + 21, yy - 13); ctx.lineTo(xx + 34, yy + 9);
                ctx.lineTo(xx + 53, yy - 4); ctx.lineTo(xx + 66, yy + 23); ctx.closePath(); ctx.fill();
            }
            ctx.restore();
        } else if (/rift|scar|ridge|fold|shelf|shelves|crags|diagonal|fault|tooth/.test(p.motif)) {
            for (let i = -3; i <= 3; i++) {
                const offset = i * 21;
                stroke(i === 0 ? accent : (i % 2 ? light : dark), i === 0 ? .42 : .24, i === 0 ? 9 : 4, () => {
                    ctx.moveTo(x - 215, y - 148 + offset);
                    ctx.bezierCurveTo(x - 92, y - 98 + offset * .4, x - 42, y + 102 + offset,
                        x + 30, y + 9 + offset * .5);
                    ctx.bezierCurveTo(x + 108, y - 75 + offset, x + 142, y + 160 + offset * .6, x + 220, y + 106 + offset);
                });
            }
        } else if (/bioship/.test(p.motif)) {
            ctx.save(); ctx.translate(x, y); ctx.rotate(a);
            ctx.globalAlpha = .3; ctx.fillStyle = land;
            ctx.beginPath(); ctx.moveTo(-145, 24); ctx.quadraticCurveTo(-60, -42, 18, -37);
            ctx.quadraticCurveTo(93, -65, 155, -14); ctx.quadraticCurveTo(70, 54, -34, 39);
            ctx.quadraticCurveTo(-104, 60, -145, 24); ctx.fill();
            stroke(accent, .44, 3, () => { ctx.moveTo(-155, 22); ctx.quadraticCurveTo(-65, -54, 15, -30); ctx.quadraticCurveTo(95, -55, 160, -10); });
            for (let side of [-1, 1]) for (let i = 0; i < 5; i++) {
                const startX = -44 + i * 29, startY = side * (17 + (i % 2) * 7);
                stroke(i % 2 ? light : accent, .38, 2 + (i % 2), () => {
                    ctx.moveTo(startX, startY); ctx.bezierCurveTo(startX - 38, side * 62,
                        startX + (i - 2) * 27, side * 94, startX + (i - 2) * 44, side * (118 + i * 5));
                });
            }
            for (let i = 0; i < 9; i++) patch(-72 + i * 17, (i % 2 ? -1 : 1) * 8, 5 + rand() * 5, 3 + rand() * 3, accent, .45, a);
            ctx.restore();
        } else if (/organic|vein|eye|molten|plasma|node|forge|hotspot/.test(p.motif)) {
            // A dendritic river system, drawn the way lava actually runs: one
            // main channel enters at a limb, winds across the disc and leaves
            // at the opposite limb; tributaries join it at acute confluence
            // angles and split again, each thinner than its parent; bright
            // pools gather at bends and junctions. A hotspot world instead
            // feeds its veins from one bright source and branches outward.
            // Either way the eye reads flowing channels in crust, not strokes.
            const warm = parseInt((accent || '#ff6037').slice(1, 3), 16) >= 160;
            const glowCol = warm ? '#ff5a20' : accent;
            const coreCol = warm ? '#ffe9c4' : '#e6f6ff';
            const drawChannel = (pts, w) => {
                const path = () => { ctx.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]); };
                stroke(glowCol, .30, w * 2.7, path);
                stroke(accent, .85, w, path);
                stroke(coreCol, .9, w * .38, path);
            };
            const pool = (px, py, r) => {
                patch(px, py, r, r * .72, accent, .55, rand() * 3);
                patch(px, py, r * .45, r * .34, coreCol, .85, rand() * 3);
            };
            // Walk a branching channel from (sx, sy) along heading `dir`,
            // wandering a little at every step; returns its polyline.
            const walk = (sx, sy, dir, len, bend) => {
                const pts = [[sx, sy]];
                let px = sx, py = sy, steps = Math.max(2, Math.round(len / 62));
                for (let k = 0; k < steps; k++) {
                    dir += (rand() - .5) * bend;
                    px += Math.cos(dir) * 62; py += Math.sin(dir) * 62;
                    if (Math.hypot(px - R, py - R) > R * .97) break;
                    pts.push([px, py]);
                }
                return pts;
            };
            const dirAt = (pts, i) => Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
            const branch = (pts, w, depth) => {
                // Tributaries leave the parent at acute confluence angles
                // (pointing back upstream), then split once more, thinner.
                const joins = depth === 0 ? 2 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 2);
                for (let j = 0; j < joins; j++) {
                    const i = 1 + Math.floor(rand() * (pts.length - 1));
                    const side = rand() > .5 ? 1 : -1;
                    const back = dirAt(pts, i) + Math.PI + side * (0.65 + rand() * 0.4);
                    const trib = walk(pts[i][0], pts[i][1], back, (depth === 0 ? 150 : 85) + rand() * 60, .8);
                    if (trib.length < 2) continue;
                    drawChannel(trib, w * .62);
                    pool(pts[i][0], pts[i][1], 7 + rand() * 6);
                    if (depth === 0) branch(trib, w * .62, 1);
                }
            };
            if (/hotspot|eye/.test(p.motif)) {
                // Sylvaris: veins feed from the one bright hotspot at the
                // focal point and branch outward to the limbs.
                pool(x, y, 15 + rand() * 5);
                const arms = 3 + Math.floor(rand() * 2);
                for (let i = 0; i < arms; i++) {
                    const dir = (i / arms) * Math.PI * 2 + rand() * .8;
                    const vein = walk(x, y, dir, R * 1.15, .75);
                    if (vein.length < 2) continue;
                    drawChannel(vein, 4.4 - i * .3);
                    branch(vein, 4, 0);
                }
            } else {
                // Ferricus / Fidis Alte: a main river limb to limb across the
                // whole globe, fed by tributaries, pools at its bends.
                const a0 = rand() * Math.PI * 2;
                const sx = R + Math.cos(a0) * (R - 4), sy = R + Math.sin(a0) * (R - 4);
                const main = walk(sx, sy, a0 + Math.PI + (rand() - .5) * .5, R * 2.1, .55);
                // Stretch the last leg to the opposite limb so the river
                // visibly enters and leaves the disc.
                const last = main[main.length - 1];
                const out = Math.atan2(last[1] - R, last[0] - R);
                main.push([R + Math.cos(out) * (R - 4), R + Math.sin(out) * (R - 4)]);
                drawChannel(main, 5.2);
                branch(main, 5.2, 0);
                for (let i = 1; i < main.length - 1; i += 2) pool(main[i][0], main[i][1], 6 + rand() * 7);
            }
        } else if (/plate|machine|circuit|etched|cyan/.test(p.motif)) {
            for (let i = 0; i < 6; i++) {
                const bx = x + (i % 3 - 1) * 70, by = y + (Math.floor(i / 3) - .5) * 70;
                ctx.globalAlpha = .25; ctx.strokeStyle = i % 2 ? light : accent; ctx.lineWidth = 2.4;
                ctx.strokeRect(bx - 29, by - 24, 58, 48);
                stroke(accent, .5, 2, () => { ctx.moveTo(bx - 20, by); ctx.lineTo(bx - 5, by); ctx.lineTo(bx - 5, by - 13); ctx.lineTo(bx + 16, by - 13); });
            }
        } else if (/filigree|flecks/.test(p.motif)) {
            for (let i = 0; i < 46; i++) {
                const t = rand() * Math.PI * 2, d = 25 + rand() * 195;
                const ex = R + Math.cos(t) * d, ey = R + Math.sin(t) * d * .78;
                stroke(i % 4 ? dark : accent, .28 + rand() * .16, i % 5 ? 1.5 : 2.5, () => {
                    ctx.moveTo(ex, ey); ctx.lineTo(ex + (rand() - .5) * 24, ey + (rand() - .5) * 20);
                });
            }
        } else {
            // Fine grain for the remaining dry or clouded surfaces. Large pale
            // ovals here were indistinguishable from a smear of weather, so the
            // marks stay small and low-contrast.
            for (let i = 0; i < 22; i++) {
                const t = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 186;
                patch(x + Math.cos(t) * d * 1.06, y + Math.sin(t) * d * .78,
                    2 + rand() * 7, 1.5 + rand() * 4, i % 2 ? light : land, .05 + rand() * .05, rand() * Math.PI);
            }
        }
        ctx.restore();
    },

    // The printed cradle of a world: the sector keeps a fine landing rim around
    // the place where the round piece of the planet lies.
    drawPlanet(ctx, r, name, world) {
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        const radius = this.worldDiameter(name, world) / (this.TILE - 6) * 512 / 2 + 13;
        ctx.save();
        ctx.strokeStyle = 'rgba(94,174,207,.34)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(212,177,104,.30)'; ctx.lineWidth = 1.2;
        ctx.setLineDash([9, 7]);
        ctx.beginPath(); ctx.arc(cx, cy, radius + 11, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        if (this.worldType(name, world) === 'ringed') {
            // Print only the visible outer lobes of the annulus. The planet disc
            // occludes the near-side ring in the physical miniature; these side
            // arcs make the same silhouette legible on the flat tile illustration.
            for (let i = 0; i < 3; i++) {
                ctx.globalAlpha = .58 - i * .12;
                ctx.strokeStyle = i === 1 ? 'rgba(210,196,157,.9)' : 'rgba(158,171,151,.82)';
                ctx.lineWidth = i === 1 ? 3 : 1.7;
                ctx.beginPath();
                ctx.ellipse(cx, cy, radius * (1.48 - i * .1), radius * (.4 - i * .035), -.18,
                    -.58, .58); ctx.stroke();
                ctx.beginPath();
                ctx.ellipse(cx, cy, radius * (1.48 - i * .1), radius * (.4 - i * .035), -.18,
                    Math.PI - .58, Math.PI + .58); ctx.stroke();
            }
        }
        ctx.restore();
        void name;
    },

    // The poles carry the world's dossier printed straight on the ice: the unit
    // capacity on the north cap, the materiel and the asset tokens on the south.
    // The icons keep their colours and take a small black rim so they read on
    // any cap — and the digits ride ON their icons, not next to them. No plates,
    // no backing, nothing else.
    drawPlanetPoles(ctx, size, world) {
        if (!world) return;
        // Slightly off the silhouette: the caps narrow at the rim and clip at the
        // poles' apex. Every value of the world is printed on its south cap.
        this.drawWorldDossier(ctx, size / 2, size - size / 2 * .15, world, { icon: 46, chip: 42, gap: 12, font: 52 });
    },

    // The dossier of a world as one horizontal row: capacity, materiel and the
    // asset tokens. It is printed on the south cap of a planet and on the stern
    // plate of a ship-world, so both read the same way.
    drawWorldDossier(ctx, cx, cy, world, opts) {
        if (!world) return;
        const o = opts || {};
        const hasIcons = typeof FSIcons !== 'undefined';
        const icon = o.icon || 46;
        const chip = o.chip || 42;
        const gap = o.gap != null ? o.gap : 12;
        const font = o.font || 52;
        const outline = '#101010';
        const print = (iconName, px, py, size) => {
            if (hasIcons) FSIcons.canvas(ctx, iconName, px, py, size, { outline });
        };
        const number = (text, x, y, fill) => {
            let sizeFont = font;
            ctx.font = 'bold ' + sizeFont + 'px system-ui, sans-serif';
            const w = ctx.measureText(text).width;
            const fit = icon * .95;
            if (w > fit) { sizeFont = Math.max(20, Math.floor(sizeFont * fit / w)); ctx.font = 'bold ' + sizeFont + 'px system-ui, sans-serif'; }
            ctx.lineJoin = 'round';
            ctx.lineWidth = Math.max(4, icon * .17);
            ctx.strokeStyle = outline;
            ctx.textAlign = 'center';
            ctx.strokeText(text, x, y);
            ctx.fillStyle = fill;
            ctx.fillText(text, x, y);
        };
        ctx.save();
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'center';
        // The capacity keeps the pale bone colour of its skull, the materiel
        // stays leaf-green, so the two digits are never mistaken for one another.
        const cap = String(world.capacity != null ? world.capacity : 0);
        const materiel = world.materiel != null ? world.materiel : 0;
        const hasMateriel = materiel > 0;
        const num = String(materiel);
        const assetGlyph = { forge: 'asset.forge', cache: 'asset.cache', reinforcement: 'order.event', prosperity: 'asset.prosperity' };
        const assets = world.assets || [];
        const block = icon + 16 + (hasMateriel ? icon + 16 : 0)
            + (assets.length ? assets.length * chip + (assets.length - 1) * gap : 0);
        let sx = cx - block / 2;
        print('mark.skull', sx + icon / 2, cy, icon);
        number(cap, sx + icon / 2, cy + 2, '#e9dec3');
        sx += icon + 16;
        if (hasMateriel) {
            print('asset.materiel', sx + icon / 2, cy, icon);
            number(num, sx + icon / 2, cy + 2, '#a8d08a');
            sx += icon + 16;
        }
        for (const asset of assets) {
            print(assetGlyph[asset] || 'asset.cache', sx + chip / 2, cy, chip);
            sx += chip + gap;
        }
        ctx.restore();
    },

    planetTexture(view, name, world, tile) {
        const size = 512, R = size / 2;
        const profile = fsPlanetProfile(name, tile);
        // A forge token paints industry on top of every other recipe; a named
        // world with a survey profile gets its own hand-painted treatment.
        // Capital ships keep their bioship/wraithbone recipe even when they
        // carry a forge token.
        const forgeToken = !!(world && (world.assets || []).includes('forge'));
        if (profile && (!forgeToken || this.isShipWorld(name, world))) return this.planetTextureProfile(view, name, world, tile);
        let seed = 0;
        for (let i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) >>> 0;
        const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const gas = /gas|jupiter|saturn|tempest|vigilus|shroud/i.test(name);
        const ice = /fenris|ice|frost|crucible|cadia/i.test(name);
        const ocean = /macragge|ultramar|aurelia|mundo|prandium|caliban|terra|earth/i.test(name);
        // A forge token changes the whole face of the world: industry, not
        // continents. The printed asset token then sits on a world that looks
        // like the place that earned it.
        const forge = !!(world && (world.assets || []).includes('forge'));
        const base = this.worldColor(name);
        const tex = new BABYLON.DynamicTexture('fs-planet-disc-' + name, { width: size, height: size }, view.scene, true);
        tex.hasAlpha = false;
        const ctx = /** @type {any} */ (tex.getContext());
        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.clip();
        // The ground of the world.
        const ground = ctx.createRadialGradient(R * .72, R * .62, R * .12, R, R, R);
        if (forge) {
            ground.addColorStop(0, '#5c656e'); ground.addColorStop(.55, '#333c44'); ground.addColorStop(1, '#11171c');
        } else if (gas) {
            ground.addColorStop(0, '#f3d6a6'); ground.addColorStop(.55, base); ground.addColorStop(1, '#2a2033');
        } else if (ocean) {
            ground.addColorStop(0, '#3f7fa8'); ground.addColorStop(.55, '#1d4a6d'); ground.addColorStop(1, '#081825');
        } else {
            ground.addColorStop(0, base); ground.addColorStop(.55, base); ground.addColorStop(1, '#0a1119');
        }
        ctx.fillStyle = ground; ctx.fillRect(0, 0, size, size);
        // Forge worlds are built, not grown. The plate grid is laid out in
        // longitude and latitude and projected orthographically onto the disc:
        // rows curve, cells foreshorten towards the limb and the polar plates
        // close into real caps. This is a sphere of industry, not a square photo
        // pasted onto a circle.
        if (forge) {
            const rad = Math.PI / 180;
            const project = (lon, lat) => {
                const l = Math.max(-89.4, Math.min(89.4, lon)) * rad;
                const p = Math.max(-89.4, Math.min(89.4, lat)) * rad;
                return [R + Math.cos(p) * Math.sin(l) * R * .985, R - Math.sin(p) * R * .985];
            };
            const lonBands = 12, latBands = 9;
            const lonStep = 180 / lonBands, latStep = 180 / latBands;
            for (let row = 0; row < latBands; row++) {
                const lat0 = -90 + row * latStep, lat1 = lat0 + latStep;
                for (let col = 0; col < lonBands; col++) {
                    const lon0 = -90 + col * lonStep, lon1 = lon0 + lonStep;
                    // A plate follows the curved parallels: its edges are polylines
                    // in lon/lat, so the seam visibly bends near the poles and limb.
                    ctx.beginPath();
                    const steps = 5;
                    for (let k = 0; k <= steps; k++) {
                        const [x, y] = project(lon0 + (lon1 - lon0) * k / steps, lat0);
                        if (!k) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                    for (let k = 1; k <= steps; k++) {
                        const [x, y] = project(lon1, lat0 + (lat1 - lat0) * k / steps);
                        ctx.lineTo(x, y);
                    }
                    for (let k = steps - 1; k >= 0; k--) {
                        const [x, y] = project(lon0 + (lon1 - lon0) * k / steps, lat1);
                        ctx.lineTo(x, y);
                    }
                    ctx.closePath();
                    const tone = 46 + Math.floor(rand() * 38);
                    ctx.globalAlpha = .88;
                    ctx.fillStyle = 'rgb(' + tone + ',' + (tone + 3) + ',' + (tone + 7) + ')';
                    ctx.fill();
                    ctx.globalAlpha = .52;
                    ctx.strokeStyle = '#070a0d'; ctx.lineWidth = 1.6; ctx.stroke();
                    // The top lip of each plate catches the upper-left light, so
                    // the plate reads as a raised panel rather than a wire cell.
                    ctx.globalAlpha = .13; ctx.strokeStyle = '#c2ced6'; ctx.lineWidth = .9; ctx.stroke();
                }
            }
            // Service lights run along the parallels; their length shrinks with
            // the same cosine as the plate, so the grid keeps its curvature.
            for (let i = 0; i < 54; i++) {
                const lon = -82 + rand() * 164, lat = -74 + rand() * 148;
                const [x, y] = project(lon, lat);
                const shrink = Math.max(.10, Math.cos(lat * rad) * Math.cos(lon * rad));
                const w = (16 + rand() * 26) * shrink;
                ctx.globalAlpha = .32 + rand() * .26;
                ctx.fillStyle = rand() > .5 ? '#ffb15c' : '#8fd8ef';
                ctx.fillRect(x - w / 2, y, w, 1.8 + rand() * 1.4);
            }
            // Hive and factory blocks: dark roofs with a hot rim, placed by
            // lon/lat, so every roof is foreshortened towards the horizon.
            for (let i = 0; i < 26; i++) {
                const lon = -70 + rand() * 140, lat = -66 + rand() * 132;
                const [x, y] = project(lon, lat);
                const shrink = Math.max(.14, Math.cos(lat * rad) * Math.cos(lon * rad));
                const w = (14 + rand() * 30) * shrink, h = (10 + rand() * 24) * shrink;
                ctx.globalAlpha = .78;
                ctx.fillStyle = '#14191e';
                ctx.fillRect(x - w / 2, y - h / 2, w, h);
                if (ctx.strokeRect) {
                    ctx.globalAlpha = .62;
                    ctx.strokeStyle = rand() > .4 ? '#8a5b32' : '#4f6b76';
                    ctx.lineWidth = 1.3;
                    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
                }
                if (rand() > .35) {
                    ctx.globalAlpha = .58;
                    ctx.fillStyle = '#ff9b4a';
                    ctx.fillRect(x - w / 2 + 3, y - h / 2 + 3, Math.max(2, w * .28), Math.max(1.5, h * .18));
                }
            }
            // Foundry glow from below the plates, also on the sphere.
            for (let i = 0; i < 8; i++) {
                const lon = -66 + rand() * 132, lat = -48 + rand() * 96;
                const [x, y] = project(lon, lat);
                const shrink = Math.max(.18, Math.cos(lat * rad) * Math.cos(lon * rad));
                const radius = (24 + rand() * 22) * shrink;
                const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
                glow.addColorStop(0, 'rgba(255,142,64,.40)');
                glow.addColorStop(1, 'rgba(255,142,64,0)');
                ctx.globalAlpha = 1; ctx.fillStyle = glow;
                ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
            }
            // Steel polar caps: a narrow band in lon/lat, foreshortened to the
            // curved cap a sphere really shows from above.
            for (const side of [-1, 1]) {
                ctx.beginPath();
                for (let lon = -90; lon <= 90; lon += 6) {
                    const [x, y] = project(lon, side * 70);
                    if (lon === -90) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                for (let lon = 90; lon >= -90; lon -= 6) {
                    const [x, y] = project(lon, side * 89);
                    ctx.lineTo(x, y);
                }
                ctx.closePath();
                ctx.globalAlpha = .44; ctx.fillStyle = side < 0 ? '#71808b' : '#5b6872';
                ctx.fill();
                ctx.globalAlpha = .34; ctx.strokeStyle = '#c0783c'; ctx.lineWidth = 2.4; ctx.stroke();
            }
            // Low furnace haze: round soft puffs, not long painted streaks.
            for (let i = 0; i < 8; i++) {
                const lon = -60 + rand() * 120, lat = -50 + rand() * 100;
                const [x, y] = project(lon, lat);
                const shrink = Math.max(.2, Math.cos(lat * rad) * Math.cos(lon * rad));
                ctx.globalAlpha = .035 + rand() * .035;
                ctx.fillStyle = '#c9b79e';
                ctx.beginPath();
                ctx.ellipse(x, y, (38 + rand() * 52) * shrink, (18 + rand() * 26) * shrink, 0, 0, Math.PI * 2);
                ctx.fill();
            }
            // The same spherical light as the natural worlds: warm from the
            // upper left, a terminator closing around the entire limb.
            const warm = ctx.createRadialGradient(R * .34, R * .28, R * .04, R * .34, R * .28, R * 1.02);
            warm.addColorStop(0, 'rgba(255,246,226,.16)');
            warm.addColorStop(.5, 'rgba(255,246,226,.04)');
            warm.addColorStop(1, 'rgba(255,246,226,0)');
            ctx.globalAlpha = 1; ctx.fillStyle = warm; ctx.fillRect(0, 0, size, size);
            const night = ctx.createRadialGradient(R * .58, R * .50, R * .12, R, R, R * 1.02);
            night.addColorStop(0, 'rgba(2,5,10,0)');
            night.addColorStop(.58, 'rgba(2,5,10,0)');
            night.addColorStop(.84, 'rgba(3,7,13,.22)');
            night.addColorStop(1, 'rgba(1,3,7,.66)');
            ctx.fillStyle = night; ctx.fillRect(0, 0, size, size);
            ctx.globalAlpha = .62; ctx.strokeStyle = 'rgba(255,176,100,.52)'; ctx.lineWidth = 6;
            ctx.beginPath(); ctx.arc(R, R, R - 8, Math.PI * 1.04, Math.PI * 1.62); ctx.stroke();
            ctx.globalAlpha = 1;
        } else if (gas) {
            const bands = 12;
            for (let i = 0; i < bands; i++) {
                const y = 8 + (size - 16) * (i + .5) / bands;
                const amp = 4 + rand() * 11;
                const period = 1.1 + rand() * 2.2;
                const phase = rand() * Math.PI * 2;
                const thick = 7 + rand() * 18;
                ctx.globalAlpha = .16 + rand() * .22;
                ctx.fillStyle = rand() > .45 ? '#f6e2b8' : '#7b5d78';
                ctx.beginPath();
                const steps = 72;
                for (let k = 0; k <= steps; k++) {
                    const x = size * k / steps;
                    const yy = y + Math.sin(x / size * Math.PI * 2 * period + phase) * amp;
                    if (!k) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
                }
                for (let k = steps; k >= 0; k--) {
                    const x = size * k / steps;
                    const yy = y + thick + Math.sin(x / size * Math.PI * 2 * period + phase) * amp;
                    ctx.lineTo(x, yy);
                }
                ctx.closePath(); ctx.fill();
            }
        } else {
            // An unnamed world still gets real ground: a few closed landmasses
            // over its sea or ice, never a spiral of translucent cloud ovals.
            let plan = fsLandSpots(rand, 1, R, size, 92, 112);
            plan = fsLandSpots(rand, 3, R, size, 34, 58, plan);
            for (const [i, spot] of plan.entries()) {
                const fill = ice ? (i % 2 ? '#eaf4f4' : '#a8bec4')
                    : ocean ? (i % 2 ? '#78ab74' : '#cbb083')
                        : (i % 3 ? '#9a8162' : '#4b4e58');
                fsPaintLand(ctx, rand, null, spot.x, spot.y, spot.s, fill, {
                    angle: (rand() - .5) * 1.5, aspect: .58 + rand() * .2, alpha: .84 + rand() * .12,
                    shelf: '#0a1119', rim: ice ? '#f6fbf7' : '#b7c8b2', light: ice ? '#f6fbf7' : '#c9b183',
                });
            }
        }
        // The forge pass has already painted its steel caps and its own globe
        // light; every other world takes the shared spherical finish here.
        if (!forge) fsPaintGlobe(ctx, size, gas ? 'gas' : ice ? 'ice' : ocean ? 'ocean' : 'terran', null, rand);
        // The dossier of the world goes on the poles, over the shading.
        this.drawPlanetPoles(ctx, size, world);
        // The rim of the piece.
        ctx.globalAlpha = .55; ctx.strokeStyle = 'rgba(226,244,255,.75)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(R, R, R - 5, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        tex.update(false);
        return tex;
    },

    planetCloudTexture(view, name, tile, variant) {
        const size = 512, R = size / 2;
        if (fsPlanetProfile(name, tile)) return this.planetCloudTextureProfile(view, name, tile, variant);
        let seed = 7 + (variant || 0) * 7919;
        for (let i = 0; i < name.length; i++) seed = (seed * 53 + name.charCodeAt(i)) >>> 0;
        const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const tex = new BABYLON.DynamicTexture('fs-planet-clouds-' + name + (variant ? '-high' : ''), { width: size, height: size }, view.scene, true);
        tex.hasAlpha = true;
        const ctx = /** @type {any} */ (tex.getContext());
        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath(); ctx.arc(R, R, R - 3, 0, Math.PI * 2); ctx.clip();
        // Clouds are clusters of soft round puffs, not long translucent
        // streaks: a puff can be seen turning, a smear only looks like fog on
        // the ground. Golden-angle placement spreads them over the whole disc.
        const clouds = 22;
        for (let i = 0; i < clouds; i++) {
            // Start a little away from the centre: the first ring of puffs must
            // not knot over the middle of the world.
            const rr = (R - 26) * Math.sqrt((i + 2.6) / (clouds + 2.6));
            const angle = i * 2.399963229728653 + (rand() - .5) * .45;
            const cx = R + Math.cos(angle) * rr, cy = R + Math.sin(angle) * rr;
            const puff = 15 + rand() * 18;
            const puffs = 3 + Math.floor(rand() * 3);
            for (let j = 0; j < puffs; j++) {
                const a2 = rand() * Math.PI * 2, d = rand() * puff * 1.7;
                fsCloudPuff(ctx, cx + Math.cos(a2) * d, cy + Math.sin(a2) * d * .62,
                    puff * (.62 + rand() * .55), puff * (.30 + rand() * .26), a2 * .4, '#f5fdff', .13 + rand() * .14);
            }
        }
        ctx.restore();
        tex.update(false);
        return tex;
    },

    // The round map of a world seen from above: continents, bands, caps and a
    // lit rim. Only the inscribed circle of the texture is sampled by the disc.
    planetTextureProfile(view, name, world, tile) {
        const size = 512, R = size / 2;
        let seed = 0;
        for (let i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) >>> 0;
        const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const profile = fsPlanetProfile(name, tile);
        const type = this.worldType(name, world, tile);
        const tex = new BABYLON.DynamicTexture('fs-planet-disc-' + (tile || 'world') + '-' + name, { width: size, height: size }, view.scene, true);
        tex.hasAlpha = false;
        const ctx = /** @type {any} */ (tex.getContext());
        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath(); ctx.arc(R, R, R - 1, 0, Math.PI * 2); ctx.clip();

        // Paint every world with the original soft, layered brush language.
        // Identity comes from broad colour fields and their placement, never from
        // pixel noise, hard polygon continents, diagrams, or game-art textures.
        const base = profile ? profile.base : ({
            hive: '#656b70', terran: '#1c4d68', ringed: '#1c4d68', belted: '#625d54',
            polar: '#1c4e70', ocean: '#075b79', storm: '#145277', rocky: '#6d665a',
            ice: '#8a9293', dwarf: '#605c55', gas: this.worldColor(name), volcanic: '#33232a',
            organic: '#59463f', craftworld: '#246b6d', bioship: '#563147', necron: '#294955',
            necronCity: '#596044', acid: '#77763c',
        }[type] || '#1c4d68');
        const ground = ctx.createRadialGradient(R * .72, R * .62, R * .12, R, R, R);
        // The centre of the disc is a lit body, not a white sheet: lighten the
        // ground colour itself instead of pouring the pale land/cloud tone over
        // the whole face. This was what made continents look like wet cloud.
        if (type === 'gas') {
            ground.addColorStop(0, fsShade(base, 1.55)); ground.addColorStop(.55, base); ground.addColorStop(1, profile ? profile.shadow : '#2a2033');
        } else if (['terran', 'ringed', 'polar', 'ocean', 'storm', 'necronCity'].includes(type)) {
            ground.addColorStop(0, fsShade(base, 1.38));
            ground.addColorStop(.55, base); ground.addColorStop(1, profile ? profile.shadow : '#081825');
        } else {
            ground.addColorStop(0, fsShade(base, 1.34)); ground.addColorStop(.55, base); ground.addColorStop(1, profile ? profile.shadow : '#0a1119');
        }
        ctx.fillStyle = ground; ctx.fillRect(0, 0, size, size);
        fsOceanBands(ctx, size, type, profile, rand);

        const patch = (x, y, rx, ry, fill, alpha, angle) => {
            ctx.globalAlpha = alpha; ctx.fillStyle = fill;
            ctx.beginPath(); ctx.ellipse(x, y, rx, ry, angle || 0, 0, Math.PI * 2); ctx.fill();
        };
        const brushLand = (x, y, scale, fill, opts) => fsPaintLand(ctx, rand, patch, x, y, scale, fill,
            Object.assign({
                shelf: profile ? profile.shadow : '#0a141c',
                rim: profile ? profile.light : '#b9d3c8',
            }, opts));

        if (type === 'gas') {
            // Gas giants need real, broad atmospheric belts across the whole disc,
            // not sparse cloud ovals. Each named palette changes the band contrast.
            for (let i = 0; i < 8; i++) {
                const cy = 8 + i * 71 + (i % 2) * 7;
                const h = 27 + (i % 3) * 9;
                ctx.globalAlpha = i % 3 === 0 ? .42 : .28;
                ctx.fillStyle = i % 3 === 0 ? profile.light : i % 3 === 1 ? profile.land : profile.base;
                ctx.beginPath();
                ctx.moveTo(-20, cy - h * .45);
                ctx.bezierCurveTo(110, cy - h * .78, 185, cy + h * .3, 282, cy - h * .18);
                ctx.bezierCurveTo(372, cy - h * .62, 420, cy + h * .6, 532, cy + h * .12);
                ctx.lineTo(532, cy + h * .44);
                ctx.bezierCurveTo(420, cy + h * .92, 360, cy - h * .02, 275, cy + h * .38);
                ctx.bezierCurveTo(174, cy + h * .82, 105, cy - h * .05, -20, cy + h * .5);
                ctx.closePath(); ctx.fill();
            }
        } else if (type === 'terran' || type === 'ringed') {
            // Blue-water worlds use the land layout named by their survey motif:
            // a western supercontinent, split halves, braided shelves, or true
            // multi-continent/island maps. New motifs retain the old safe fallback
            // until their own landform is art-directed.
            const landPlan = fsTerraLandPlan(rand, R, profile && profile.motif);
            if (landPlan) {
                for (const [i, spot] of landPlan.entries()) {
                    const color = profile && spot.color && profile[spot.color] ? profile[spot.color]
                        : (profile ? profile.land : null);
                    const tone = spot.color === 'light' ? .90 : spot.color === 'accent' ? .84 : [ .86, .80, .83 ][i % 3];
                    const fill = profile ? fsShade(color, tone) : (i % 3 ? '#5f7d4c' : '#947f58');
                    if (spot.simple) {
                        const pts = fsLandPoints(rand, spot.x, spot.y, spot.s, spot.angle, spot.aspect, 10);
                        ctx.globalAlpha = .92; ctx.fillStyle = fill;
                        fsTraceLand(ctx, pts); ctx.fill();
                        ctx.globalAlpha = .36; ctx.strokeStyle = profile ? profile.shadow : '#132a22';
                        ctx.lineWidth = 1; ctx.lineJoin = 'round';
                        fsTraceLand(ctx, pts); ctx.stroke();
                    } else {
                        brushLand(spot.x, spot.y, spot.s, fill, {
                            angle: spot.angle, aspect: spot.aspect, single: spot.single,
                            dark: profile ? profile.shadow : '#132a22',
                            light: profile ? profile.light : '#d6d4af',
                            relief: spot.s > R * .28 ? 5 : 3,
                        });
                    }
                }
            } else {
                const mainAngle = rand() * Math.PI * 2;
                const mainDist = R * (.44 + rand() * .17);
                const spot = {
                    x: R + Math.cos(mainAngle) * mainDist,
                    y: R + Math.sin(mainAngle) * mainDist * .92,
                    s: R * (.55 + rand() * .09),
                };
                const fill = profile ? fsShade(profile.land, .86) : '#947f58';
                brushLand(spot.x, spot.y, spot.s, fill, {
                    angle: (rand() - .5) * 1.6, aspect: .54 + rand() * .24,
                    dark: profile ? profile.shadow : '#132a22', light: profile ? profile.light : '#d6d4af',
                });
                if (spot.s > 90) {
                    const capes = 2 + (rand() > .5 ? 1 : 0);
                    for (let k = 0; k < capes; k++) {
                        const a2 = rand() * Math.PI * 2;
                        brushLand(spot.x + Math.cos(a2) * spot.s * .70,
                            spot.y + Math.sin(a2) * spot.s * .48,
                            spot.s * (.40 + rand() * .18), fill, {
                                angle: a2, aspect: .40 + rand() * .18, shelf: null, rim: null,
                                light: profile ? profile.light : '#d6d4af',
                                dark: profile ? profile.shadow : '#132a22', relief: 4,
                            });
                    }
                }
            }
        } else if (type === 'polar') {
            // Zandirea: one solid ice globe. Layered pale frost covers the
            // whole disc; the only marks on it are a few small grey rift
            // cracks splitting the ice — no ocean, no continents.
            const iceGrad = ctx.createRadialGradient(R * .72, R * .62, R * .12, R, R, R);
            iceGrad.addColorStop(0, '#eef1ea'); iceGrad.addColorStop(.55, '#dde5e0'); iceGrad.addColorStop(1, '#b9c8c4');
            ctx.globalAlpha = 1; ctx.fillStyle = iceGrad; ctx.fillRect(0, 0, size, size);
            for (let i = 0; i < 26; i++) {
                patch(rand() * size, rand() * size, 30 + rand() * 90, 14 + rand() * 40,
                    i % 3 ? '#e9ede6' : '#c3d2cd', .16 + rand() * .18, (rand() - .5) * .8);
            }
            // Small grey rift cracks: short jagged splits wandering a little
            // and stopping well inside the limb.
            ctx.lineCap = 'round'; ctx.lineJoin = 'round';
            for (let i = 0; i < 15; i++) {
                let px = 30 + rand() * (size - 60), py = 30 + rand() * (size - 60);
                if (Math.hypot(px - R, py - R) > R - 46) continue;
                let ang = rand() * Math.PI * 2;
                const steps = 3 + Math.floor(rand() * 3), stepLen = 9 + rand() * 13;
                ctx.beginPath(); ctx.moveTo(px, py);
                for (let sIdx = 0; sIdx < steps; sIdx++) {
                    ang += (rand() - .5) * 1.1;
                    const nx = px + Math.cos(ang) * stepLen, ny = py + Math.sin(ang) * stepLen;
                    if (Math.hypot(nx - R, ny - R) > R - 36) break;
                    px = nx; py = ny;
                    ctx.lineTo(px, py);
                }
                ctx.globalAlpha = .5; ctx.strokeStyle = '#77828a'; ctx.lineWidth = 2.2; ctx.stroke();
                ctx.globalAlpha = .28; ctx.strokeStyle = '#aebac2'; ctx.lineWidth = 1.1; ctx.stroke();
            }
            ctx.globalAlpha = 1;
        } else if (type === 'ocean' || type === 'storm') {
            // Water worlds have no continents: broad, curved cloud-water strokes
            // and quiet tonal eddies replace all land patches.
            const count = type === 'storm' ? 18 : 14;
            for (let i = 0; i < count; i++) {
                const x = rand() * size, y = 24 + rand() * 464;
                patch(x, y, 42 + rand() * 118, 6 + rand() * 18, profile ? (i % 4 ? profile.light : profile.accent) : (i % 4 ? '#78b7c1' : '#c0d9d5'), .15 + rand() * .15, (rand() - .5) * .6);
            }
            // The water is painted with broad patches only: no eddy outlines
            // that read as broken lines over the planet.
            if (type !== 'storm') {
                for (let i = 0; i < 3; i++) patch(72 + rand() * 368, 76 + rand() * 360, 18 + rand() * 24, 8 + rand() * 10, '#b9d7cd', .24, rand());
            }
        } else if (type === 'ice') {
            // Isthar / Chrysten: a solid cold crust, not a blue cloud ball. A few
            // coherent ice shelves carry the surface; fine frost dust breaks them.
            /** @type {LandPlanSpot[] | null} */
            let shelves = fsIceLandPlan(rand, R, profile && profile.motif);
            if (!shelves) {
                const iAngle = rand() * Math.PI * 2;
                const iDist = R * (.44 + rand() * .16);
                shelves = [{
                    x: R + Math.cos(iAngle) * iDist,
                    y: R + Math.sin(iAngle) * iDist * .92,
                    s: R * (.54 + rand() * .09),
                }];
            }
            for (const [i, spot] of shelves.entries()) {
                brushLand(spot.x, spot.y, spot.s, i === 0 ? '#e6e9e1' : (i % 2 ? '#c6ccc8' : '#eef0e8'), {
                    angle: spot.angle != null ? spot.angle : (rand() - .5) * 1.2,
                    aspect: spot.aspect != null ? spot.aspect : .46 + rand() * .24,
                    single: spot.single, alpha: .92 + rand() * .05,
                    shelf: '#3c464c', light: '#f4f6ef', relief: 7,
                });
            }
            for (let i = 0; i < 22; i++) {
                const x = 24 + rand() * 464, y = 24 + rand() * 464;
                patch(x, y, 9 + rand() * 32, 4 + rand() * 13, i % 2 ? '#f0f3ec' : '#4a5459', .10 + rand() * .10, (rand() - .5) * 1.1);
            }
        } else if (type === 'rocky' || type === 'dwarf' || type === 'belted') {
            // Dry stone: broad, solid shelves of highland over the darker basin,
            // then dust and craters. The old translucent ovals read as fog on the
            // rock; a shelf with its own edge reads as ground.
            const impactProfile = profile && profile.motif === 'impact-basin-debris';
            /** @type {LandPlanSpot[] | null} */
            let shelves = fsRockyLandPlan(rand, R, profile && profile.motif);
            if (!shelves) shelves = [fsMainSpot(rand, R, .50, .60)];
            for (const [i, spot] of shelves.entries()) {
                const fill = profile ? fsShade(i ? profile.land : profile.light, .80) : (i ? '#7d7364' : '#555c5c');
                brushLand(spot.x, spot.y, spot.s, fill, {
                    angle: spot.angle != null ? spot.angle : rand() * Math.PI,
                    aspect: spot.aspect != null ? spot.aspect : .5 + rand() * .28,
                    single: spot.single, alpha: .9 + rand() * .07,
                    shelf: profile ? profile.shadow : '#1d2225', light: profile ? profile.light : '#cdc2a8',
                    relief: 5,
                });
            }
            // Stone grain: many small marks, not a few soft veils. Large pale
            // ovals on rock were indistinguishable from cloud.
            for (let i = 0; i < 46; i++) {
                const x = 22 + rand() * 468, y = 22 + rand() * 468;
                if (Math.hypot(x - R, y - R) > R - 18) continue;
                patch(x, y, 2.5 + rand() * 13, 1.5 + rand() * 6, profile ? (i % 2 ? profile.light : profile.shadow) : '#6c675d', .06 + rand() * .07, rand() * Math.PI);
            }
            const count = type === 'dwarf' ? 13 : impactProfile ? 3 : type === 'belted' ? 0 : 6;
            for (let i = 0; i < count; i++) {
                const x = 24 + rand() * 464, y = 24 + rand() * 464, r = 7 + rand() * (type === 'dwarf' ? 21 : 15);
                patch(x, y, r, r * .72, '#24282b', .28, rand());
                ctx.globalAlpha = .34; ctx.strokeStyle = '#d2c7af'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.ellipse(x - 2, y - 2, r, r * .72, 0, 0, Math.PI * 2); ctx.stroke();
            }
        } else if (type === 'acid') {
            // Fendris: sulfurous crust plates over a darker chemical sea, with
            // ochre dust between them. Solid ground, never a blue ocean.
            {
                const all = [fsMainSpot(rand, R, .48, .58)];
                for (const [i, spot] of all.entries()) {
                    brushLand(spot.x, spot.y, spot.s, i ? '#a59e44' : '#b8b04c', {
                        angle: (rand() - .5) * 1.5, aspect: .48 + rand() * .24, alpha: .82 + rand() * .10,
                        shelf: '#4c5330', light: '#d4cc6c', dark: '#59623d', relief: 6,
                    });
                }
            }
            for (let i = 0; i < 20; i++) {
                const x = 24 + rand() * 464, y = 24 + rand() * 464;
                patch(x, y, 12 + rand() * 38, 4 + rand() * 13, i % 2 ? '#d7d16c' : '#777b37', .10 + rand() * .10, (rand() - .5) * 1.0);
            }
        } else if (type === 'necronCity') {
            // Carnac: land first, nearly edge-to-edge. The clipped silhouette is
            // one continental plate; ocean appears as a few embedded seas, never
            // as a blue ring that turns the continent into an island.
            const land = ctx.createLinearGradient(40, 75, 480, 450);
            land.addColorStop(0, '#a69a6d'); land.addColorStop(.48, '#777a56'); land.addColorStop(1, '#555d45');
            ctx.globalAlpha = .97; ctx.fillStyle = land;
            ctx.beginPath();
            ctx.moveTo(-40, 56);
            ctx.bezierCurveTo(28, 80, 30, 34, 94, 56);
            ctx.bezierCurveTo(151, 78, 174, 29, 227, 57);
            ctx.bezierCurveTo(292, 83, 312, 36, 365, 62);
            ctx.bezierCurveTo(418, 88, 460, 56, 548, 73);
            ctx.lineTo(548, 194);
            ctx.bezierCurveTo(493, 209, 479, 240, 524, 269);
            ctx.bezierCurveTo(474, 299, 491, 344, 548, 360);
            ctx.lineTo(548, 540); ctx.lineTo(-40, 540); ctx.lineTo(-40, 408);
            ctx.bezierCurveTo(20, 387, 36, 352, -17, 327);
            ctx.bezierCurveTo(30, 291, 12, 248, -40, 236); ctx.closePath(); ctx.fill();
            // Inset ocean basins and long bays interrupt the continental plate.
            ctx.globalAlpha = .91; ctx.fillStyle = '#214b5b';
            ctx.beginPath(); ctx.moveTo(353, 117);
            ctx.bezierCurveTo(382, 99, 428, 112, 444, 136);
            ctx.bezierCurveTo(465, 166, 447, 190, 417, 197);
            ctx.bezierCurveTo(390, 204, 376, 190, 354, 181);
            ctx.bezierCurveTo(333, 168, 330, 134, 353, 117); ctx.closePath(); ctx.fill();
            ctx.beginPath(); ctx.moveTo(52, 328);
            ctx.bezierCurveTo(77, 301, 120, 305, 139, 328);
            ctx.bezierCurveTo(157, 349, 142, 378, 114, 386);
            ctx.bezierCurveTo(83, 393, 52, 378, 42, 357);
            ctx.bezierCurveTo(36, 347, 41, 336, 52, 328); ctx.closePath(); ctx.fill();
            ctx.beginPath(); ctx.moveTo(257, 92);
            ctx.bezierCurveTo(274, 82, 299, 91, 304, 106);
            ctx.bezierCurveTo(311, 121, 295, 133, 278, 130);
            ctx.bezierCurveTo(259, 129, 247, 108, 257, 92); ctx.closePath(); ctx.fill();
            // Soft shore highlights keep the insets integrated with the painted land.
            ctx.globalAlpha = .3; ctx.strokeStyle = '#d0bd8a'; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.ellipse(391, 153, 53, 43, -.18, .4, 5.2); ctx.stroke();
            ctx.beginPath(); ctx.ellipse(93, 350, 55, 42, .2, 3.4, 8.2); ctx.stroke();
            // Soft relief strokes break the land into ridges and basins without
            // replacing its single large silhouette with repeated ovals.
            for (let i = 0; i < 18; i++) {
                const x = 120 + rand() * 268, y = 168 + rand() * 191;
                patch(x, y, 20 + rand() * 49, 5 + rand() * 14,
                    i % 3 ? '#c0b58a' : '#444d3d', .13 + rand() * .16, (rand() - .5) * .7);
            }
            // One unmistakable necropolis: a broad built-up district with
            // broken avenues and hundreds of small roof blocks, not a target mark.
            const cx = R - 24, cy = R + 8;
            patch(cx - 20, cy - 9, 66, 42, '#40563b', .22, -.12);
            patch(cx + 30, cy + 12, 52, 34, '#4b6241', .2, .18);
            // A few incomplete, offset urban rings; gaps and uneven radii avoid
            // the perfect bullseye while retaining the source's radial city plan.
            for (const [ox, oy, rx, ry, start, end] of [
                [-4, 2, 23, 17, -.2, 4.9], [3, -2, 43, 31, .35, 5.65],
                [-9, 5, 67, 47, 1.1, 6.0], [8, 0, 91, 59, 3.0, 6.15],
            ]) {
                ctx.globalAlpha = .5; ctx.strokeStyle = '#354c36'; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.ellipse(cx + ox, cy + oy, rx, ry, -.12, start, end); ctx.stroke();
            }
            // Uneven main roads with tributary streets, all confined to the city.
            for (let road = 0; road < 8; road++) {
                const a = road * Math.PI / 4 + (rand() - .5) * .22;
                const x1 = cx + Math.cos(a) * 15, y1 = cy + Math.sin(a) * 10;
                const x2 = cx + Math.cos(a) * (84 + rand() * 12), y2 = cy + Math.sin(a) * (54 + rand() * 8);
                ctx.globalAlpha = .66; ctx.strokeStyle = road % 3 === 0 ? '#c1b77d' : '#354b36'; ctx.lineWidth = road % 3 === 0 ? 3 : 2;
                ctx.beginPath(); ctx.moveTo(x1, y1);
                ctx.quadraticCurveTo((x1 + x2) / 2 + (rand() - .5) * 17, (y1 + y2) / 2 + (rand() - .5) * 14, x2, y2);
                ctx.stroke();
            }
            // Dense, readable roof blocks of varied size and angle make the
            // metropolis visible at board scale; brighter roofs cluster at core.
            for (let i = 0; i < 190; i++) {
                const x = cx + (rand() - .5) * 174, y = cy + (rand() - .5) * 118;
                if (((x - cx) / 88) ** 2 + ((y - cy) / 60) ** 2 > 1) continue;
                ctx.save(); ctx.translate(x, y); ctx.rotate((rand() - .5) * .75);
                const core = Math.hypot((x - cx) * .8, y - cy) < 38;
                ctx.globalAlpha = core ? .72 + rand() * .2 : .48 + rand() * .25;
                ctx.fillStyle = core ? (i % 3 ? '#9cac68' : '#c0b77d') : (i % 4 ? '#677c4e' : '#9a9868');
                ctx.fillRect(-2 - rand() * 2, -1.5, 4 + rand() * 5, 2.5 + rand() * 3);
                ctx.restore();
            }
            // Power nodes belong to the city core, not to the whole planet.
            for (let i = 0; i < 9; i++) {
                const x = cx + (rand() - .5) * 62, y = cy + (rand() - .5) * 42;
                patch(x, y, 2.5 + rand() * 2.5, 2 + rand() * 2, '#83d878', .72 + rand() * .2, 0);
            }
        } else if (type === 'hive' || type === 'necron') {
            // Dense but low-contrast blocks blend into the steel surface; only a
            // few warm furnace/energy lights punctuate the city texture.
            const industrial = profile && /^city-(broken|grid)$/.test(profile.motif);
            const districtCount = type === 'necron' ? 15 : industrial ? (profile.motif === 'city-grid' ? 16 : 10) : 30;
            for (let i = 0; i < districtCount; i++) {
                const x = 20 + rand() * 472, y = 20 + rand() * 472;
                patch(x, y, (type === 'necron' ? 34 : 19) + rand() * (type === 'necron' ? 74 : 53),
                    (type === 'necron' ? 18 : 10) + rand() * (type === 'necron' ? 38 : 26),
                    profile ? (i % 2 ? profile.light : profile.land) : (type === 'necron' ? (i % 2 ? '#77818a' : '#263c4b') : (i % 2 ? '#a5a195' : '#414b52')),
                    .17 + rand() * .16, rand() * Math.PI);
            }
            const lights = type === 'necron' ? 22 : industrial ? (profile.motif === 'city-grid' ? 16 : 6) : 46;
            for (let i = 0; i < lights; i++) {
                const a = rand() * Math.PI * 2, d = 24 + rand() * 211;
                patch(R + Math.cos(a) * d, R + Math.sin(a) * d, (type === 'necron' ? 4 : 3) + rand() * 8, 2 + rand() * 5,
                    i % 8 ? '#b7b1a4' : (type === 'hive' ? '#d17a51' : '#73bdb2'), .14 + rand() * .12, a);
            }
            for (let i = 0; i < (type === 'necron' ? 12 : 9); i++) {
                const x = 48 + rand() * 416, y = 48 + rand() * 416;
                patch(x, y, 2 + rand() * 2, 2 + rand() * 2, type === 'hive' ? '#ed7748' : '#73d4c6', .45, 0);
            }
        } else if (type === 'volcanic') {
            // Basalt is land: solid dark plates with cooled, ashen rims. The fire
            // is not a scatter of orange zigzags — it follows a few connected
            // rivers and pools, so the world reads as a molten place.
            {
                /** @type {LandPlanSpot[] | null} */
                let plates = fsVolcanicLandPlan(rand, R, profile && profile.motif);
                if (!plates) plates = [fsMainSpot(rand, R, .50, .60)];
                for (const [i, spot] of plates.entries()) {
                    brushLand(spot.x, spot.y, spot.s, i ? (profile ? profile.shadow : '#171b21') : (profile ? profile.land : '#5a3329'), {
                        angle: spot.angle != null ? spot.angle : (rand() - .5) * 1.5,
                        aspect: spot.aspect != null ? spot.aspect : .48 + rand() * .24,
                        single: spot.single, alpha: .78 + rand() * .12,
                        shelf: '#08070a', light: profile ? profile.land : '#6b3a2e', dark: '#08070a', relief: 6,
                    });
                }
            }
            // Broad heat under the crust: warm pools and one connected flow.
            for (let i = 0; i < 5; i++) {
                const x = R + (rand() - .5) * 220, y = R + (rand() - .5) * 220;
                const glow = ctx.createRadialGradient(x, y, 0, x, y, 52 + rand() * 42);
                glow.addColorStop(0, 'rgba(255,140,64,.22)');
                glow.addColorStop(1, 'rgba(255,140,64,0)');
                ctx.globalAlpha = 1; ctx.fillStyle = glow;
                ctx.beginPath(); ctx.arc(x, y, 90, 0, Math.PI * 2); ctx.fill();
            }
            // Naraka's own fire is painted by its signature at the eastern limb;
            // volcanic worlds get three winding flows of their own — except
            // Barracha (ash field) and Tanvonne (crater field), whose surfaces
            // read clean without lava rivers crossing them.
            if (!profile || (profile.motif !== 'lava-limb' && profile.motif !== 'ash-vortex' && profile.motif !== 'crater-lava-field')) {
                ctx.lineCap = 'round'; ctx.lineJoin = 'round';
                for (let i = 0; i < 3; i++) {
                    // Each flow enters at one limb, bows wide across the disc
                    // and leaves at the opposite limb, so the fire lines wrap
                    // the whole planet instead of dying inside the crust.
                    const a0 = rand() * Math.PI * 2;
                    const a1 = a0 + Math.PI + (rand() - .5) * .9;
                    const x0 = R + Math.cos(a0) * (R - 6), y0 = R + Math.sin(a0) * (R - 6);
                    const x1 = R + Math.cos(a1) * (R - 6), y1 = R + Math.sin(a1) * (R - 6);
                    const dx = x1 - x0, dy = y1 - y0, span = Math.hypot(dx, dy) || 1;
                    const bow = (i % 2 ? -1 : 1) * (.35 + rand() * .25) * R;
                    const c1x = x0 + dx * .28 - dy / span * bow, c1y = y0 + dy * .28 + dx / span * bow;
                    const c2x = x0 + dx * .72 + dy / span * bow * .7, c2y = y0 + dy * .72 - dx / span * bow * .7;
                    ctx.beginPath(); ctx.moveTo(x0, y0);
                    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
                    ctx.globalAlpha = .22; ctx.strokeStyle = '#ff5a20'; ctx.lineWidth = 9 + rand() * 4; ctx.stroke();
                    ctx.globalAlpha = .72; ctx.strokeStyle = profile ? profile.accent : '#ff8a3d'; ctx.lineWidth = 2.2 + rand() * 1.4; ctx.stroke();
                }
            }
        } else if (type === 'organic' || type === 'bioship') {
            // Fleshy terrain: coherent growths with a cuticle rim, not floating
            // veils. Survey motifs choose a broad province, split growth, or
            // branching cluster; each keeps a solid coast and its world palette.
            /** @type {LandPlanSpot[] | null} */
            let growths = type === 'organic' ? fsOrganicLandPlan(rand, R, profile && profile.motif) : null;
            if (!growths) {
                const gAngle = rand() * Math.PI * 2;
                const gDist = R * (.44 + rand() * .16);
                growths = [{
                    x: R + Math.cos(gAngle) * gDist,
                    y: R + Math.sin(gAngle) * gDist * .92,
                    s: R * (.54 + rand() * .09),
                }];
            }
            for (const [i, spot] of growths.entries()) {
                brushLand(spot.x, spot.y, spot.s, profile ? fsShade(i ? profile.land : profile.light, .84) : (i ? '#5f6a46' : '#8e5651'), {
                    angle: spot.angle != null ? spot.angle : (rand() - .5) * 1.5,
                    aspect: spot.aspect != null ? spot.aspect : .50 + rand() * .22,
                    single: spot.single, alpha: .90 + rand() * .06,
                    shelf: profile ? profile.shadow : '#221a16', light: profile ? profile.light : '#c08b73',
                    dark: profile ? profile.shadow : '#3a2b22', relief: 6,
                });
            }
            for (let i = 0; i < 20; i++) {
                const x = 26 + rand() * 460, y = 26 + rand() * 460;
                patch(x, y, 4 + rand() * 12, 2 + rand() * 6, profile ? (i % 2 ? profile.accent : profile.shadow) : '#8a5a4d', .06 + rand() * .06, rand() * Math.PI);
            }
            if (type === 'bioship') {
                // A few short chitin ridges on the carapace, not lines across the
                // whole disc: the world stays a painted body, not a diagram.
                ctx.save();
                ctx.globalAlpha = .18; ctx.strokeStyle = '#d68b91';
                ctx.lineCap = 'round'; ctx.lineWidth = 7;
                for (let i = 0; i < 3; i++) {
                    const cx = R + (rand() - .5) * 150, cy = R + (rand() - .5) * 130;
                    const a = rand() * Math.PI;
                    ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * 34, cy - Math.sin(a) * 34);
                    ctx.quadraticCurveTo(cx, cy - 12, cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
                    ctx.stroke();
                }
                ctx.restore();
            }
        } else if (type === 'craftworld') {
            // A craftworld is still a world seen from above: broad wraithbone
            // plates over a dark teal shell, with city glints on the plates.
            // The old translucent ovals and the drawn cage read as diagrams
            // pinned to the planet, not as part of the same painted galaxy.
            const pAngle = rand() * Math.PI * 2;
            const pDist = R * (.44 + rand() * .16);
            const plates = [{
                x: R + Math.cos(pAngle) * pDist,
                y: R + Math.sin(pAngle) * pDist * .92,
                s: R * (.56 + rand() * .08),
            }];
            const plateAngle = (rand() - .5) * 1.2;
            for (const [i, spot] of plates.entries()) {
                const fill = profile ? fsShade(i ? profile.land : profile.light, .78) : (i ? '#7fae9d' : '#a8c9b6');
                brushLand(spot.x, spot.y, spot.s, fill, {
                    angle: plateAngle, aspect: .48 + rand() * .22, alpha: .9 + rand() * .06,
                    shelf: profile ? profile.shadow : '#081b27', light: '#e8f3df', dark: profile ? profile.accent : '#2c6a67',
                    relief: 4,
                });
            }
            // Broad wraithbone relief is part of the plateau, not a cage around
            // the globe: a long spine for Emilien, forked ribs for Sunken. The
            // marks stay at the same low contrast as the ridges of rocky worlds.
            const plate = plates[0];
            if (plate && profile && /wraithbone/.test(profile.motif)) {
                ctx.save(); ctx.translate(plate.x, plate.y); ctx.rotate(plateAngle);
                ctx.lineCap = 'round'; ctx.lineJoin = 'round';
                if (profile.motif === 'wraithbone-spine') {
                    for (let i = -2; i <= 2; i++) {
                        const off = i * 11;
                        ctx.globalAlpha = i ? .11 : .18;
                        ctx.strokeStyle = i ? profile.light : '#eef5df';
                        ctx.lineWidth = i ? 3 : 7;
                        ctx.beginPath(); ctx.moveTo(-plate.s * .58, off);
                        ctx.quadraticCurveTo(0, off + i * 3.5, plate.s * .58, off);
                        ctx.stroke();
                    }
                } else {
                    ctx.globalAlpha = .18; ctx.strokeStyle = profile.shadow; ctx.lineWidth = 5;
                    ctx.beginPath(); ctx.moveTo(-plate.s * .54, plate.s * .10);
                    ctx.bezierCurveTo(-plate.s * .18, plate.s * .02, plate.s * .12, -plate.s * .02, plate.s * .48, -plate.s * .16);
                    ctx.stroke();
                    for (let i = 0; i < 4; i++) {
                        const bx = -plate.s * .36 + i * plate.s * .25;
                        const side = i % 2 ? -1 : 1;
                        ctx.globalAlpha = .13; ctx.lineWidth = 3;
                        ctx.beginPath(); ctx.moveTo(bx, plate.s * .05 - i * 3);
                        ctx.quadraticCurveTo(bx + plate.s * .10, side * plate.s * .14,
                            bx + plate.s * .17, side * plate.s * .27);
                        ctx.stroke();
                    }
                }
                ctx.restore();
            }
            // The domes and spires are a handful of warm points on the bone,
            // not a lattice over the whole face.
            for (let i = 0; i < 9; i++) {
                const spot = plates[i % plates.length];
                if (!spot) break;
                const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * spot.s * .55;
                patch(spot.x + Math.cos(a) * d, spot.y + Math.sin(a) * d * .55,
                    1.5 + rand() * 2.5, 1.2 + rand() * 1.8, profile ? profile.accent : '#edb65d', .42 + rand() * .22, 0);
            }
        }

        // The common biome establishes material, then this named recipe adds
        // the exact landform/composition cue seen on that world's survey sheet.
        this.drawPlanetSignature(ctx, size, profile, rand, patch);

        // The surface carries no decorative weather scribbles. The separate
        // cloud layer still gives soft, moving weather without painting lines
        // over continents, cities or rifts.
        ctx.globalAlpha = 1;
        // A body, not a sticker: a real cap only where there is ice, a warm
        // highlight from the table light and a terminator that closes the limb.
        fsPaintGlobe(ctx, size, type, profile, rand);
        this.drawPlanetPoles(ctx, size, world);
        ctx.globalAlpha = .55; ctx.strokeStyle = 'rgba(226,244,255,.75)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(R, R, R - 5, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        tex.update(false);
        return tex;
    },

    planetCloudTextureProfile(view, name, tile, variant) {
        const size = 512, R = size / 2;
        let seed = 7 + (variant || 0) * 7919;
        for (let i = 0; i < name.length; i++) seed = (seed * 53 + name.charCodeAt(i)) >>> 0;
        const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        const profile = fsPlanetProfile(name, tile);
        const type = this.worldType(name, null, tile);
        // Even a dry or built-over world keeps a few high, thin clouds: the
        // disc should feel alive rather than like a printed sticker.
        const count = ({ terran: 11, ringed: 9, polar: 9, ocean: 12, storm: 14, gas: 10, ice: 7, organic: 6, volcanic: 3, hive: 4, necron: 2, necronCity: 2 })[type] || 5;
        const tex = new BABYLON.DynamicTexture('fs-planet-clouds-' + (tile || 'world') + '-' + name + (variant ? '-high' : ''), { width: size, height: size }, view.scene, true);
        tex.hasAlpha = true;
        const ctx = /** @type {any} */ (tex.getContext());
        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.beginPath(); ctx.arc(R, R, R - 3, 0, Math.PI * 2); ctx.clip();
        // A deck of discrete cloud clusters. Each cluster is a handful of
        // overlapping puffs with a bright core, so the two decks visibly turn
        // without ever looking like paint smeared over the continents.
        for (let i = 0; i < count; i++) {
            const rr = (R - 26) * Math.sqrt((i + .75) / count);
            const angle = i * 2.399963229728653 + (rand() - .5) * .5;
            const cx = R + Math.cos(angle) * rr, cy = R + Math.sin(angle) * rr;
            const big = type === 'gas' || type === 'storm';
            const flat = type === 'gas';
            // Built-up, molten and dry worlds breathe ash, smog or thin dust —
            // never white cotton on bare rock.
            const ash = ['volcanic', 'hive', 'necron', 'necronCity', 'acid', 'rocky', 'dwarf', 'belted', 'craftworld'].includes(type);
            const puff = (flat ? 40 : big ? 22 : 19) + rand() * (flat ? 32 : big ? 15 : 12);
            const puffs = flat ? 3 : 6 + Math.floor(rand() * 3);
            const rot = flat ? 0 : (rand() - .5) * .9;
            for (let j = 0; j < puffs; j++) {
                const dusty = type === 'rocky' || type === 'dwarf' || type === 'belted' || type === 'craftworld';
                // Weather is white, whatever the ground colour is: beige clouds
                // over blue water read as dirty fog. Dry rock gets pale dust.
                const color = ash ? (dusty ? '#d8d2c4' : '#4a3a36') : '#f7fdff';
                const alpha = ash ? (.022 + rand() * (dusty ? .03 : .04)) : (flat ? .04 + rand() * .04 : .15 + rand() * (big ? .06 : .09));
                if (flat) {
                    // Gas giants get low haze over their belts. It is nearly
                    // round and very soft; long streaks read as painted bars.
                    const a2 = rand() * Math.PI * 2, d = Math.sqrt(rand()) * puff * .8;
                    fsCloudPuff(ctx, cx + Math.cos(a2) * d, cy + Math.sin(a2) * d * .55,
                        puff * (.78 + rand() * .18), puff * (.30 + rand() * .12), a2 * .2, color, alpha);
                } else {
                    // A cloud cluster is a round knot of puffs: the offset is
                    // two-dimensional, so the mass never turns into a row.
                    const a2 = rand() * Math.PI * 2, d = Math.sqrt(rand()) * puff * .85;
                    const x = cx + Math.cos(a2) * d, y = cy + Math.sin(a2) * d * .82;
                    const pr = puff * (.42 + rand() * .34);
                    fsCloudPuff(ctx, x, y, pr, pr * (.78 + rand() * .22),
                        (rand() - .5) * .7, color, alpha);
                }
            }
        }
        ctx.restore();
        tex.update(false);
        return tex;
    },

    planetRingMesh(view, key, radius, material) {
        const mesh = new BABYLON.Mesh('fs-world-rings-' + key, view.scene);
        const positions = [], indices = [], segments = 128;
        // Separate, flat annular bands on the XZ tabletop plane. Their inner
        // edge stays outside the circular planet, and the gaps read as Saturn's
        // dusty ring lanes instead of an upright hoop or surface decoration.
        for (const [inner, outer] of [[1.04, 1.12], [1.16, 1.27], [1.31, 1.43], [1.48, 1.66]]) {
            const start = positions.length / 3;
            for (let i = 0; i <= segments; i++) {
                const a = Math.PI * 2 * i / segments, c = Math.cos(a), s = Math.sin(a);
                positions.push(c * radius * inner, 0, s * radius * inner);
                positions.push(c * radius * outer, 0, s * radius * outer);
            }
            for (let i = 0; i < segments; i++) {
                const a = start + i * 2, b = a + 1, c = a + 2, d = a + 3;
                indices.push(a, c, b, b, c, d);
            }
        }
        const vertexData = new BABYLON.VertexData();
        vertexData.positions = positions; vertexData.indices = indices; vertexData.normals = [];
        BABYLON.VertexData.ComputeNormals(positions, indices, vertexData.normals);
        vertexData.applyToMesh(mesh, false);
        mesh.material = material; mesh.isPickable = false;
        return mesh;
    },

    // External world features are separate meshes in the tabletop plane. They
    // never get baked into the 512px globe texture or cross its painted face.
    planetCageMesh(view, key, radius, material) {
        const paths = [], steps = 96;
        for (const factor of [1.08, 1.24, 1.4]) {
            const ring = [];
            for (let i = 0; i <= steps; i++) {
                const a = i / steps * Math.PI * 2;
                ring.push(new BABYLON.Vector3(Math.cos(a) * radius * factor, 0, Math.sin(a) * radius * factor));
            }
            paths.push(ring);
        }
        for (let i = 0; i < 20; i++) {
            const a = i * Math.PI * 2 / 20;
            const r0 = radius * (i % 2 ? 1.08 : 1.16), r1 = radius * (1.39 + (i % 4) * .025);
            paths.push([
                new BABYLON.Vector3(Math.cos(a) * r0, 0, Math.sin(a) * r0),
                new BABYLON.Vector3(Math.cos(a + .035) * r1, 0, Math.sin(a + .035) * r1),
                new BABYLON.Vector3(Math.cos(a + .07) * (r1 + radius * .13), 0, Math.sin(a + .07) * (r1 + radius * .13)),
            ]);
        }
        const mesh = BABYLON.MeshBuilder.CreateLineSystem('fs-world-cage-' + key, { lines: paths }, view.scene);
        mesh.material = material; mesh.color = new BABYLON.Color3(.38, .29, .25); mesh.alpha = .76;
        mesh.isPickable = false;
        return mesh;
    },

    planetDebrisMeshes(view, key, radius, material) {
        // A real belt, not a handful of stickers: fragments keep their own lane
        // and drift around the world. Crater marks stay on the painted surface.
        const rocks = [];
        const count = 12;
        for (let i = 0; i < count; i++) {
            rocks.push({
                angle: i * 2.399963229728653 + .35,
                lane: 1.14 + (i % 4) * .085,
                size: .045 + (i % 5) * .011,
                sx: .78 + (i % 3) * .17,
                sy: .76 + (i % 2) * .18,
                sz: .92 + (i % 4) * .12,
                speed: .055 + (i % 3) * .017,
                phase: i * 1.7,
                spin: .12 + (i % 4) * .05,
            });
        }
        return rocks.map((r, i) => {
            const size = radius * r.size;
            const rock = BABYLON.MeshBuilder.CreatePolyhedron('fs-world-debris-' + key + '-' + i,
                { type: 1, size }, view.scene);
            rock.scaling.set(r.sx, r.sy, r.sz);
            rock.material = material; rock.isPickable = false;
            rock.metadata = Object.assign({}, rock.metadata, {
                fsOrbit: { angle: r.angle, radius: radius * r.lane, height: 3 + size * .45,
                    speed: r.speed, phase: r.phase, spin: r.spin },
            });
            return rock;
        });
    },

    // A few worlds are capital ships: the hive fleet's living ship and the two
    // Eldar craftworlds. They are still ordinary world pieces — the same disc,
    // the same paint recipe and the same dossier as every other planet; only
    // their names and survey recipes tell them apart.
    isShipWorld(name, world) {
        if (world && (world.kind === 'ship' || world.ship === true
            || world.type === 'craftworld' || world.type === 'bioship')) return true;
        return /hive fleet|hive ship|craftworld|world ship|leviathan|^sunken$|^emilien$/i.test(name || '');
    },

    planetMaterial(view, name, world, tile) {
        const materialKey = (tile || 'world') + ':' + name;
        if (view.planetMaterials.has(materialKey)) return view.planetMaterials.get(materialKey);
        const profile = fsPlanetProfile(name, tile);
        const surface = new BABYLON.StandardMaterial('fs-planet-surface-' + materialKey, view.scene);
        // Every world, capital ship or rock, samples the same painted globe.
        surface.diffuseTexture = this.planetTexture(view, name, world, tile);
        // The disc samples the texture vertically mirrored — flip it back, so the
        // poles print on the caps and the icons stand upright.
        const disc = /** @type {any} */ (surface.diffuseTexture);
        disc.vScale = -1;
        disc.vOffset = 1;
        surface.specularColor = new BABYLON.Color3(.16, .18, .22);
        surface.specularPower = 48;
        surface.backFaceCulling = false;
        const clouds = new BABYLON.StandardMaterial('fs-planet-cloud-mat-' + materialKey, view.scene);
        const cloudTex = this.planetCloudTexture(view, name, tile);
        clouds.diffuseTexture = cloudTex; clouds.opacityTexture = cloudTex;
        clouds.useAlphaFromDiffuseTexture = true; clouds.alpha = .95;
        clouds.backFaceCulling = false; clouds.disableLighting = true;
        clouds.specularColor = BABYLON.Color3.Black();
        // A second, thinner veil drifts the other way. The two layers never
        // move together, so the weather slowly changes without any drawn lines.
        const clouds2 = new BABYLON.StandardMaterial('fs-planet-cloud2-mat-' + materialKey, view.scene);
        const cloudTex2 = this.planetCloudTexture(view, name, tile, 1);
        clouds2.diffuseTexture = cloudTex2; clouds2.opacityTexture = cloudTex2;
        clouds2.useAlphaFromDiffuseTexture = true; clouds2.alpha = .62;
        clouds2.backFaceCulling = false; clouds2.disableLighting = true;
        clouds2.specularColor = BABYLON.Color3.Black();
        const rim = new BABYLON.StandardMaterial('fs-planet-rim-' + materialKey, view.scene);
        rim.diffuseColor = new BABYLON.Color3(.10, .13, .17);
        rim.emissiveColor = BABYLON.Color3.FromHexString(this.worldColor(name, tile)).scale(.22);
        rim.specularColor = new BABYLON.Color3(.28, .30, .34);
        const glow = new BABYLON.StandardMaterial('fs-planet-glow-' + materialKey, view.scene);
        glow.diffuseColor = BABYLON.Color3.FromHexString(this.worldColor(name, tile));
        glow.emissiveColor = BABYLON.Color3.FromHexString(this.worldColor(name, tile)).scale(.55);
        glow.alpha = .5; glow.disableLighting = true; glow.backFaceCulling = false;
        const ring = new BABYLON.StandardMaterial('fs-planet-ring-' + materialKey, view.scene);
        const ringColor = profile && profile.motif === 'ringed-continents' ? '#b4a6c5' : (profile ? profile.light : '#b7ad91');
        ring.diffuseColor = BABYLON.Color3.FromHexString(ringColor);
        ring.emissiveColor = BABYLON.Color3.FromHexString(ringColor).scale(.24);
        ring.alpha = .84; ring.disableLighting = true; ring.backFaceCulling = false;
        const cage = new BABYLON.StandardMaterial('fs-planet-cage-mat-' + materialKey, view.scene);
        cage.diffuseColor = new BABYLON.Color3(.24, .19, .17);
        cage.emissiveColor = new BABYLON.Color3(.09, .065, .055);
        cage.alpha = .76; cage.disableLighting = true; cage.backFaceCulling = false;
        const debris = new BABYLON.StandardMaterial('fs-planet-debris-mat-' + materialKey, view.scene);
        debris.diffuseColor = new BABYLON.Color3(.43, .42, .38);
        debris.emissiveColor = new BABYLON.Color3(.07, .07, .065);
        debris.disableLighting = true; debris.backFaceCulling = false;
        const mats = { surface, clouds, clouds2, rim, glow, ring, cage, debris };
        view.planetMaterials.set(materialKey, mats);
        // The lobby stage and older callers look a world up by its bare name;
        // keep that alias while tile-scoped materials stay separate.
        if (!view.planetMaterials.has(name)) view.planetMaterials.set(name, mats);
        return mats;
    },

    // The centre of the round face of a world and the height the pieces stand on.
    discAt(app, sys, pos, metrics) {
        const p = this.areaPos(app, sys, pos, metrics);
        const z = p.y + this.PLANET_SHIFT;
        const base = app.location.terrain.heightAt(p.x, z) + 6.5;
        return { x: p.x, y: base + this.PLANET_H + .12, z, base };
    },

    updatePlanets(app, view, state) {
        const active = new Set(), ground = (x, y) => app.location.terrain.heightAt(x, y);
        for (const sys of state.systems) for (const area of sys.areas) {
            if (!area.world) continue;
            const key = sys.id + ':' + area.pos, name = area.world.name;
            active.add(key);
            let planet = view.planets.get(key);
            if (!planet) {
                {
                    // Every world, a capital ship included, is the same painted
                    // disc on the same footprint and the same recipe.
                    const capital = this.isShipWorld(name, area.world);
                    const mats = this.planetMaterial(view, name, area.world, sys.tile);
                    const diameter = this.worldDiameter(name, area.world, sys.tile);
                    const radius = diameter / 2;
                    // The body of the piece: a thin cylinder under the face.
                    const body = BABYLON.MeshBuilder.CreateCylinder('fs-world-body-' + key,
                        { diameter, height: this.PLANET_H, tessellation: 64 }, view.scene);
                    body.material = mats.rim; body.isPickable = false;
                    World3D.addObject(app.location.view, body, 'prop', { castShadow: true, ink: false, outline: false });
                    // The face: the planet itself, lying flat and facing up.
                    const face = BABYLON.MeshBuilder.CreateDisc('fs-world-' + key,
                        { radius, tessellation: 64 }, view.scene);
                    face.rotation.x = Math.PI / 2;
                    face.material = mats.surface; face.isPickable = true;
                    World3D.addObject(app.location.view, face, 'prop', { castShadow: false, ink: false, outline: false });
                    // The weather drifts above the face without moving the ground.
                    const clouds = BABYLON.MeshBuilder.CreateDisc('fs-world-clouds-' + key,
                        { radius: radius - 1, tessellation: 64 }, view.scene);
                    clouds.rotation.x = Math.PI / 2;
                    clouds.material = mats.clouds; clouds.isPickable = false;
                    World3D.addObject(app.location.view, clouds, 'prop', { castShadow: false, ink: false, outline: false });
                    // A higher, thinner veil turns the other way: two cloud decks
                    // give slow, quiet movement without a drawn weather line.
                    const clouds2 = BABYLON.MeshBuilder.CreateDisc('fs-world-clouds-high-' + key,
                        { radius: radius - 2, tessellation: 64 }, view.scene);
                    clouds2.rotation.x = Math.PI / 2;
                    clouds2.material = mats.clouds2 || mats.clouds; clouds2.isPickable = false;
                    World3D.addObject(app.location.view, clouds2, 'prop', { castShadow: false, ink: false, outline: false });
                    // A soft halo marks the edge of the world at game zoom.
                    const glow = BABYLON.MeshBuilder.CreateTorus('fs-world-halo-' + key,
                        { diameter: diameter + 5, thickness: 1.6, tessellation: 64 }, view.scene);
                    glow.material = mats.glow; glow.isPickable = false;
                    World3D.addObject(app.location.view, glow, 'prop', { castShadow: false, ink: false, outline: false });
                    let rings = null; const features = [];
                    const profile = fsPlanetProfile(name, sys.tile);
                    if (profile && profile.motif === 'ringed-continents') {
                        // Only Sarder has a true orbital ring system; Andelis' ring
                        // is an inhabited band on the face, not a second orbit.
                        rings = this.planetRingMesh(view, key, radius, mats.ring);
                        World3D.addObject(app.location.view, rings, 'prop', { castShadow: false, ink: false, outline: false });
                    }
                    if (profile && profile.motif === 'wire-cage-craters') {
                        const cage = this.planetCageMesh(view, key, radius, mats.cage);
                        cage.metadata = Object.assign({}, cage.metadata, { fsOrbitOffset: [0, 0, .45] });
                        features.push(cage);
                        World3D.addObject(app.location.view, cage, 'prop', { castShadow: false, ink: false, outline: false });
                    }
                    if (profile && profile.motif === 'impact-basin-debris') {
                        for (const rock of this.planetDebrisMeshes(view, key, radius, mats.debris)) {
                            features.push(rock);
                            World3D.addObject(app.location.view, rock, 'prop', { castShadow: true, ink: false, outline: false });
                        }
                    }
                    planet = { mesh: face, clouds, clouds2, atmosphere: glow, rim: body, rings, features, diameter, ship: capital };
                    planet.layers = [body, face, clouds, clouds2, glow, rings, ...features].filter(Boolean);
                    // A breath of light in the built-up and molten worlds: the
                    // city and lava keep a quiet pulse instead of a still print.
                    const type = this.worldType(name, area.world, sys.tile);
                    const forge = !!(area.world.assets || []).includes('forge');
                    if (!capital && (/volcanic/.test(type) || /hive|necron/.test(type) || forge)) {
                        const hex = /volcanic/.test(type) ? '#ff7136' : /necron/.test(type) ? '#5fd3c0' : '#e39a56';
                        let phase = 0;
                        for (let i = 0; i < name.length; i++) phase = (phase * 31 + name.charCodeAt(i)) % 1000;
                        planet.life = {
                            color: BABYLON.Color3.FromHexString(hex),
                            min: .012, amp: .026, speed: .42 + (phase % 7) * .018,
                            phase: phase / 1000 * Math.PI * 2,
                        };
                    }
                }
                view.planets.set(key, planet);
            }
            const disc = this.discAt(app, sys, area.pos, view.metrics);
            const cx = disc.x, cz = disc.z, base = disc.y - this.PLANET_H - .12;
            // A ship-world uses the same disc: its art is painted on the face,
            // so it lines up with the other worlds and the troops on it.
            planet.rim.position.set(cx, base + this.PLANET_H / 2, cz);
            planet.mesh.position.set(cx, base + this.PLANET_H + .12, cz);
            planet.clouds.position.set(cx, base + this.PLANET_H + .34, cz);
            if (planet.clouds2) planet.clouds2.position.set(cx, base + this.PLANET_H + .44, cz);
            planet.atmosphere.position.set(cx, base + this.PLANET_H + .2, cz);
            if (planet.rings) planet.rings.position.set(cx, base + this.PLANET_H + .22, cz);
            for (const feature of planet.features || []) {
                const orbit = feature.metadata && feature.metadata.fsOrbit;
                if (orbit) {
                    feature.position.set(cx + Math.cos(orbit.angle) * orbit.radius,
                        base + this.PLANET_H + orbit.height,
                        cz + Math.sin(orbit.angle) * orbit.radius);
                } else {
                    const [dx, dz, dy] = (feature.metadata && feature.metadata.fsOrbitOffset) || [0, 0, .45];
                    feature.position.set(cx + dx, base + this.PLANET_H + dy, cz + dz);
                }
            }
            planet.center = { x: cx, y: base + this.PLANET_H, z: cz };
            planet.mesh.metadata = Object.assign({}, planet.mesh.metadata, { fs: 'area', system: sys.id, pos: area.pos, world: name, ship: !!planet.ship });
            planet.mesh.isPickable = true;
            for (const layer of planet.layers || [planet.mesh]) layer.metadata = planet.mesh.metadata;
        }
        for (const [key, planet] of view.planets) if (!active.has(key)) {
            for (const layer of planet.layers || [planet.mesh]) layer.setEnabled(false);
        }
        for (const key of active) {
            const p = view.planets.get(key);
            for (const layer of p.layers || [p.mesh]) layer.setEnabled(true);
        }
    },

    // Where a piece stands on a world: the ring of minimap places keeps the
    // structure at the far edge and the troops in front of it, inside the circle.
    discSpread(count, index, hasStructure) {
        const r = this.PLANET_D * 0.31;
        // A lone defender holds the very centre of his world; a pair faces
        // each other along the east–west axis. Three or more keep the ring
        // that has always been used, so a full garrison does not move.
        if (count === 1) return { x: 0, y: 0 };
        if (count === 2) return { x: index === 0 ? r : -r, y: 0 };
        const step = Math.PI * 2 / count;
        // Keep the half-step stagger on worlds with a structure — a legacy of
        // structures standing on the face; harmless, and avoids moving every
        // miniature for no reason.
        const start = -Math.PI / 2 + (hasStructure ? step / 2 : 0);
        const a = start + index * step;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    },


    // Empty, tactile slots for the live board-composition phase.
    updateSetupSlots(app, view, state) {
        const board = GamePhase.of(state).is(GamePhase.SETUP) ? BoardSetup.of(state) : null;
        const setup = board && board.record;
        const active = setup && setup.myTurn;
        const occupied = new Set(state.systems.map(s => s.row + ':' + s.col));
        const legal = new Set((setup && setup.legalCells || []).map(c => c.row + ':' + c.col));
        if (setup) {
            for (const cell of setup.legalCells || []) {
                const key = cell.row + ':' + cell.col;
                if (occupied.has(key)) continue;
                let mesh = view.setupSlots.get(key);
                if (!mesh) {
                    const p = this.tilePos(app, cell, view.metrics);
                    mesh = BABYLON.MeshBuilder.CreateBox('fs-slot-' + key, {
                        width: this.TILE - 12, depth: this.TILE - 12, height: 2,
                    }, view.scene);
                    mesh.position.set(p.x, app.location.terrain.heightAt(p.x, p.y) + 1, p.y);
                    World3D.addObject(app.location.view, mesh, 'prop', { castShadow: false, outline: false });
                    mesh.metadata = { fs: 'setupCell', row: cell.row, col: cell.col };
                    view.setupSlots.set(key, mesh);
                }
                mesh.setEnabled(true);
                // The slots glow only while it is THIS seat's turn to place a
                // tile; on another player's turn they fade to an inert, dark
                // plate and stop answering the mouse as well.
                const lit = !!active && legal.has(key);
                mesh.isPickable = lit;
                mesh.material = view.material(lit ? 'setupLegal' : 'setupIdle', lit ? '#286b86' : '#111d2a',
                    { alpha: lit ? 0.72 : 0.42, emissive: lit });
            }
        }
        for (const [key, mesh] of view.setupSlots) {
            if (!setup || occupied.has(key) || !legal.has(key)) mesh.setEnabled(false);
        }
    },

    // The candidate is local to this client. It uses the same artwork and 3D
    // worlds as a committed system, but does not intercept the underlying slot.
    showSetupPreview(app, view, state, tile, cell, rotation) {
        this.clearSetupPreview(view);
        if (!tile || !cell) return;
        const sys = FS_RULES.createSystemFromTile({ systems: [] }, tile, Seat.of(state).me, cell.row, cell.col, rotation);
        sys.id = 'fs-preview';
        const ghost = Object.assign({}, view, { preview: true, tiles: new Map(), planets: new Map() });
        const rec = this.ensureTile(app, ghost, sys);
        rec.mat.alpha = .82;
        this.drawTile(ghost, sys, rec, state);
        this.updatePlanets(app, ghost, { systems: [sys] });
        for (const mesh of [rec.base, rec.top, ...rec.decorations]) mesh.isPickable = false;
        for (const planet of ghost.planets.values()) for (const mesh of planet.layers || [planet.mesh]) if (mesh) mesh.isPickable = false;
        view.setupPreview = { ghost, rec, sys };
    },

    clearSetupPreview(view) {
        const preview = view && view.setupPreview;
        if (!preview) return;
        this.removeTile(preview.ghost, preview.sys.id);
        view.setupPreview = null;
    },

    // --- the markers --------------------------------------------------------

    // The markers are NOT rebuilt from nothing on every state. Each group of meshes
    // is a PIECE: a key (who it is) and a signature (everything it is drawn from).
    // A state that leaves the signature as it was leaves the meshes alone; a piece
    // whose signature changed is disposed and built again; one that is gone is
    // disposed. A miniature costs 10–30 ms to build (a clone of every part of the
    // OBJ and its ink edges), the bots move several times a second and almost
    // nothing on the table changes between two moves — building the whole table
    // per state froze the game and fed the garbage collector.
    //
    // A piece may also name a FINE signature: what is only a place on the table
    // (where the miniature stands, which way it faces). When just that changes the
    // piece is not built again — `fine.apply` moves it where it belongs.
    beginMarkers(view) {
        if (!view.pieces) view.pieces = new Map();
        view.claimed = new Set();
        // Where every piece stands, in world coordinates: the client draws the
        // selection rings and the arrow of the march from here. Filled anew on
        // every state: the positions are cheap, the meshes are not.
        view.unitPositions = new Map();
        // The same for the dice of the battle: `side:index` → where the die lies.
        view.diePositions = new Map();
    },

    /**
     * One piece of the board: kept as it is when its signature is unchanged, built
     * again otherwise.
     * @param {any} view
     * @param {string} key who the piece is: `unit:u12`, `die:attacker:0`…
     * @param {string} sig everything the meshes are made from
     * @param {(piece: any) => void} build creates the meshes (through `addMarker`)
     * @param {{ sig: string, apply: (piece: any) => void }} [fine] the place of the piece
     */
    piece(view, key, sig, build, fine) {
        if (!view.pieces) view.pieces = new Map();
        if (!view.claimed) view.claimed = new Set();
        view.claimed.add(key);
        let rec = view.pieces.get(key);
        if (rec && rec.sig === sig) {
            if (fine && rec.fine !== fine.sig) { rec.fine = fine.sig; fine.apply(rec); }
            return rec;
        }
        if (rec) this.dropPiece(view, rec);
        rec = { key, sig: null, fine: fine ? fine.sig : '', markers: [] };
        // Tracked before it is built: a build that throws leaves its meshes to the
        // next pass (the signature stays empty, so the piece is made again).
        view.pieces.set(key, rec);
        const outer = view.open;
        view.open = rec;
        try { build(rec); } finally { view.open = outer; }
        rec.sig = sig;
        return rec;
    },

    dropPiece(view, rec) {
        const gone = new Set(rec.markers);
        for (const m of rec.markers) this.freeMarker(view, m.mesh);
        if (view.markers) view.markers = view.markers.filter(m => !gone.has(m));
        if (view.animated) view.animated = view.animated.filter(a => !rec.markers.some(m => m.mesh === a.mesh));
        view.pieces.delete(rec.key);
    },

    // The end of the pass: whatever the state no longer has leaves the table.
    endMarkers(view) {
        for (const rec of [...view.pieces.values()]) if (!view.claimed.has(rec.key)) this.dropPiece(view, rec);
    },

    // The whole board goes at once (the next pass builds it from nothing).
    clearMarkers(view) {
        view.unitPositions = new Map();
        view.diePositions = new Map();
        for (const rec of [...(view.pieces ? view.pieces.values() : [])]) this.dropPiece(view, rec);
        for (const m of view.markers || []) this.freeMarker(view, m.mesh);
        view.markers = [];
        view.animated = [];
    },

    addAnimated(view, mesh, axis, speed) {
        view.animated.push({ mesh, axis: axis || 'y', speed: speed || .5 });
        return mesh;
    },

    addMarker(view, mesh, kind) {
        this.inkMarker(view, mesh, kind);
        const marker = { mesh };
        (view.markers || (view.markers = [])).push(marker);
        let rec = view.open;
        if (!rec) {
            // Outside any piece the mesh lives until the next pass, as markers
            // always did: the piece is never claimed, so `endMarkers` takes it.
            if (!view.pieces) view.pieces = new Map();
            view.looseSeq = (view.looseSeq || 0) + 1;
            rec = { key: 'loose:' + view.looseSeq, sig: null, fine: '', markers: [] };
            view.pieces.set(rec.key, rec);
        }
        rec.markers.push(marker);
        return mesh;
    },

    // The two calls into the toon pipeline of World3D: a mesh enters it (shadow,
    // ink edges) and leaves it (removeObject disposes the mesh with its children).
    inkMarker(view, mesh, kind) {
        // HighlightLayer's stencil mask floods these overlapping tabletop meshes.
        // Keep the ink edges but don't obscure the miniatures with silhouette masks.
        World3D.addObject(view.app.location.view, mesh, kind || 'actor', { outline: false });
    },

    freeMarker(view, mesh) {
        World3D.removeObject(view.app.location.view, mesh);
    },

    // Lighten (amt > 0) or darken (amt < 0) a #rrggbb color.
    shade(hex, amt) {
        const n = parseInt(String(hex || '').replace('#', ''), 16);
        if (!Number.isFinite(n)) return '#888888';
        const f = v => Math.max(0, Math.min(255, Math.round(v + amt * 2.55)));
        const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
        return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
    },

    // The palette of one army: primary + two secondary colors painted onto
    // different parts of every model of that army.
    paletteKey(palette) {
        if (!palette) return '';
        return [palette.primary, palette.secondary1, palette.secondary2].map(c => String(c || '').toLowerCase()).join('|');
    },

    // A reusable, subtle armor pattern keeps UV-mapped OBJ miniatures from reading as flat solid-color plastic.
    factionModelMaterial(view, faction, color) {
        const base = color || this.factionColor(faction);
        const cacheKey = faction + ':' + base.toLowerCase();
        if (view.modelMaterials.has(cacheKey)) return view.modelMaterials.get(cacheKey);
        const texture = new BABYLON.DynamicTexture('fs-armor-map-' + cacheKey, { width: 256, height: 256 }, view.scene, true);
        const ctx = /** @type {any} */ (texture.getContext());
        ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
        const gradient = ctx.createLinearGradient(0, 0, 256, 256);
        gradient.addColorStop(0, 'rgba(255,255,255,.19)'); gradient.addColorStop(.52, 'rgba(18,25,32,.06)');
        gradient.addColorStop(1, 'rgba(2,5,9,.45)');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, 256, 256);
        // Repeating low-contrast plate seams, recessed panels and fasteners read as painted armor at game zoom.
        for (let y = 8; y < 256; y += 48) for (let x = 8; x < 256; x += 64) {
            ctx.fillStyle = 'rgba(5,9,13,.17)'; ctx.fillRect(x + 2, y + 2, 54, 34);
            ctx.strokeStyle = 'rgba(238,224,190,.20)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x + 51, y + 1); ctx.lineTo(x + 57, y + 7); ctx.stroke();
            ctx.strokeStyle = 'rgba(2,5,8,.56)';
            ctx.beginPath(); ctx.moveTo(x + 2, y + 36); ctx.lineTo(x + 55, y + 36); ctx.stroke();
            ctx.fillStyle = 'rgba(225,220,199,.38)';
            for (const [dx, dy] of [[5, 6], [51, 7], [5, 30], [51, 30]]) {
                ctx.beginPath(); ctx.arc(x + dx, y + dy, 1.15, 0, Math.PI * 2); ctx.fill();
            }
        }
        // A restrained hazard stripe at the UV corner acts as a tiny faction-neutral insignia.
        ctx.save(); ctx.globalAlpha = .22; ctx.strokeStyle = '#f0d89b'; ctx.lineWidth = 3;
        for (let x = -28; x < 72; x += 12) { ctx.beginPath(); ctx.moveTo(x, 256); ctx.lineTo(x + 36, 220); ctx.stroke(); }
        ctx.restore();
        texture.update(false);
        const material = new BABYLON.StandardMaterial('fs-mini-' + cacheKey, view.scene);
        material.diffuseTexture = texture;
        material.diffuseColor = new BABYLON.Color3(1, 1, 1);
        material.specularColor = new BABYLON.Color3(.34, .31, .25);
        material.specularPower = 36;
        view.modelMaterials.set(cacheKey, material);
        return material;
    },

    // The repository contains faction OBJ miniatures. Babylon's bundled loader imports them
    // directly; normalize their arbitrary source scale once, cache them, then clone for units.
    // The model of every unit, as the faction's own smoly file lists them
    // (Warhammer/<faction>/Начальные силы.txt): unit id -> [folder, obj file].
    FACTION_UNIT_MODELS: {
        "адептус-механикус": {
            "скитарии": ["Warhammer/Адептус механикус/", "D431C9519F34BBE811FFCD0D2609BDA9735C741D_T0.obj"],
            "крепкие-крейсеры": ["Warhammer/Адептус механикус/", "3BE5D3DB99F0A3C584A3DA58B36C2CC406D931CE_AM_0.obj"],
            "катафроны": ["Warhammer/Адептус механикус/", "AFC42C2393DAD418C7B2B601224BA90079D0985A_AMT1.obj"],
            "онагры": ["Warhammer/Адептус механикус/", "C304DE083789B61E2FB865F744E148F5DF44B84E_AMT2.obj"],
            "боевые-ковчеги": ["Warhammer/Адептус механикус/", "A96F77829B8CAC97D2BCE819B2D06FBB86A9687B_AM_2.obj"],
            "тяжелые-титаны": ["Warhammer/Адептус механикус/", "994C1CD1DB5EA6A1E1FB1902141B7FA8F4494174_warlord titan MARS model.obj"],
        },
        "имперская-гвардия": {
            "гвардейцы": ["Warhammer/Имперская гвардия/", "httpcloud3steamusercontentcomugc26496097488227680129294A782921CE77B7507EBA8D7ED2A3006C7B65.obj"],
            "крейсеры": ["Warhammer/Имперская гвардия/", "ChaosValkyrie04.obj"],
            "огрины": ["Warhammer/Имперская гвардия/", "httpcloud3steamusercontentcomugc26496097488230945447A6EE60C64DC360A66F170C11DA907C59DE3A1D.obj"],
            "танки-леман-русс": ["Warhammer/Имперская гвардия/", "httpcloud3steamusercontentcomugc2649609748823623469F753CAF7D6C1BF58A61A877D82D25C238B8E10F.obj"],
            "линкоры": ["Warhammer/Имперская гвардия/", "httpswwwdropboxcomsid3nfm1xvj9s2q3Imperial20Battleshipobjdl1.obj"],
            "титаны": ["Warhammer/Имперская гвардия/", "42C0F2AB8E2EAA44283EFCFB3F2831ED1376CC59_GIT3.obj"],
        },
        "инквизиция": {
            "инквизиторские-штурмовики": ["Warhammer/Инквизиция/", "95B7BC4021996924208CB2160EF132E56E03B730_IT0.obj"],
            "инквизиторские-крейсеры": ["Warhammer/Инквизиция/", "FFDD6945972A41BFABAADA65DA589D2F46C809DB_I_0.obj"],
            "караул-смерти": ["Warhammer/Инквизиция/", "2D71889AA08FB8BEDA139B52DFFF7D6A717C4146_HellblasterAssault.obj"],
            "вилькирии": ["Warhammer/Инквизиция/", "9D8EE79386E31D5DD2575149D33709418ADB183F_IT2.obj"],
            "черные-корабли": ["Warhammer/Инквизиция/", "6F3B44EADB288257CC4D6BAF8580B791A45A6DF6_I_2.obj"],
            "рыцари-немезиды": ["Warhammer/Инквизиция/", "957DA5F5A445692801FA5D6C27851B74533A6215_T3.obj"],
        },
        "космодесант": {
            "скауты": ["Warhammer/Космодесантники/", "SpaceScout02.obj"],
            "ударные-крейсера": ["Warhammer/Космодесантники/", "0E405721B5FD19190188F6C4C9EDBE696489835F_stormtalon_bolter.obj"],
            "космодесант": ["Warhammer/Космодесантники/", "SpaceMarine05.obj"],
            "ленд-рейдеры": ["Warhammer/Космодесантники/", "SpaceLandRaider01.obj"],
            "боевые-баржи": ["Warhammer/Космодесантники/", "httpsdrivegooglecomucexportdownloadid0BHqqb4mcF7STUJuUXZRSF8yNWc.obj"],
            "титаны-класса-варлорд": ["Warhammer/Космодесантники/", "1CC0F9F686C4C83D69BC2EB4D827FFB228BA901F_httpsdldropboxusercontentcomu14731293TTS40KKnights40kKnightErrantobj.obj"],
        },
        "некроны": {
            "воины": ["Warhammer/Некроны/", "httpsmymixtapemoejhrctrobj.obj"],
            "крейсеры-жнец": ["Warhammer/Некроны/", "4F00FB00519DBF071C1B86E18162B85CAA4622AD_necron ships long.obj"],
            "бессмертные": ["Warhammer/Некроны/", "httpcloud3steamusercontentcomugc848475996211039793137E820AA2286700A764245F86B3562BBD25ED7.obj"],
            "монолиты": ["Warhammer/Некроны/", "httpsmymixtapemoejfekczobj.obj"],
            "корабли-гробницы": ["Warhammer/Некроны/", "6BF96780487A503FF692A757FFC42B92C011D75A_necron ship big2.obj"],
            "ктан": ["Warhammer/Некроны/", "httpsmymixtapemoeibzatkobj.obj"],
        },
        "орки": {
            "бойзы": ["Warhammer/Орки/", "OrkBoyz02.obj"],
            "атакующие-корабли-класса-натиск": ["Warhammer/Орки/", "571F92A507921521517B943BB75A75BEBDA155A2_Dakkajet Wazbomm.obj"],
            "нобзы": ["Warhammer/Орки/", "OrkNobz06.obj"],
            "батлвагоны": ["Warhammer/Орки/", "OrkBattlewagon02.obj"],
            "килл-круизеры": ["Warhammer/Орки/", "OrkLanda.obj"],
            "гарганты": ["Warhammer/Орки/", "68658BD82767739E6BC307FACCADE8B4F962E9E2_httpsdldropboxusercontentcomu98218671OrksEpicGreatGargantobj.obj"],
        },
        "сестры-битвы": {
            "сестры-ренетентии": ["Warhammer/Сестры битвы/", "86471B86C1F5BA8CA41811BDB47FFAF83D277BBC_SoBT0.obj"],
            "легкие-крейсеры-непокорный": ["Warhammer/Сестры битвы/", "28E7C22A9EE990CB7DC6C1CAC67E5B2AED74AEF5_AS_0.obj"],
            "сестры-битвы": ["Warhammer/Сестры битвы/", "675403A6C99587F1EAC8A3726A43B440949B0AD5_BattleSister_model.obj"],
            "танки-экзорцист": ["Warhammer/Сестры битвы/", "DCAB1D653F0E028AEF368AF08D11CAA6126A6529_Exorcist_model.obj"],
            "гранд-крейсеры-месть": ["Warhammer/Сестры битвы/", "46F0CC7C10546B8C268635ED698A7BE4CF4560BC_AS_2.obj"],
            "живая-святая": ["Warhammer/Сестры битвы/", "B4A4AC190E83DB41970D6FF91951FDC85A68C0BD_Celestine8.obj"],
        },
        "империя-тау": {
            "воины-огня": ["Warhammer/Тау/", "httppastebincomrawphpi9HhMFJgb.obj"],
            "крейсеры-защитник": ["Warhammer/Тау/", "httpsmymixtapemoeqciqzoobj.obj"],
            "бронекостюмы": ["Warhammer/Тау/", "httpspasteeerj5tuE.obj"],
            "танки-рыба-молот": ["Warhammer/Тау/", "httpsmymixtapemoecxnotmobj.obj"],
            "линкоры-хранитель": ["Warhammer/Тау/", "httpsmymixtapemoekbloohobj.obj"],
            "бронекостюмы-превосходство": ["Warhammer/Тау/", "httpsmymixtapemoekfulghobj.obj"],
        },
        "тираниды": {
            "гаунты": ["Warhammer/Тираниды/", "httpcloud3steamusercontentcomugc84847428632403524DED796262D17635176C51507FDA4E5DB04604335.obj"],
            "пожиратели": ["Warhammer/Тираниды/", "httpswwwdropboxcomsm74w1tnhkb63zobVoid20Fiend20Cruiserobjdl1.obj"],
            "воины": ["Warhammer/Тираниды/", "httpcloud3steamusercontentcomugc8484742863241109907A85B1915B21411B8729014BADDF7EF4050349D.obj"],
            "карнифексы": ["Warhammer/Тираниды/", "httpcloud3steamusercontentcomugc84847599620931370FB6427684D91D871693916BDED5236E7A06A7743.obj"],
            "корабли-ульи": ["Warhammer/Тираниды/", "httpswwwdropboxcomsi1sn8luql1hudt7Hive20Shipobjdl1 (1).obj"],
            "био-титаны": ["Warhammer/Тираниды/", "httpcloud3steamusercontentcomugc848475996209410615F019F4B182734CA046B21935BDBA5B1D411B025.obj"],
        },
        "космодесант-хаоса": {
            "культисты": ["Warhammer/Хаос/", "ChaosCultist.obj"],
            "эсминцы-класса-иконоборец": ["Warhammer/Хаос/", "httpsdrivegooglecomucexportdownloadid0BHqqb4mcF7SekxxQWpZWVZ6NUk.obj"],
            "космодесант-хаоса": ["Warhammer/Хаос/", "ChaosMarine.obj"],
            "хелбруты": ["Warhammer/Хаос/", "ChaosHelbrute.obj"],
            "отвратительные-тяжелые-крейсеры": ["Warhammer/Хаос/", "httpsdrivegooglecomucexportdownloadid0BHqqb4mcF7SazZ1QzVUcTM5V3c.obj"],
            "титаны-хаоса-класса-налетчик": ["Warhammer/Хаос/", "ChaosTitan.obj"],
        },
        "эльдары": {
            "аспектные-воины": ["Warhammer/Эльдары/", "Аспектные воины.obj"],
            "фрегаты-класса-хелебор": ["Warhammer/Эльдары/", "Хелебор.unity3d"],
            "призрачные-стражи": ["Warhammer/Эльдары/", "EldarWraithguard01.obj"],
            "гравитанки-сокол": ["Warhammer/Эльдары/", "EldarFalcon02.obj"],
            "исследователи-пустоты": ["Warhammer/Эльдары/", "EldarStalker02.obj"],
            "боевые-титаны-класса-варлок": ["Warhammer/Эльдары/", "EldarTitan.obj"],
        },
        "темные-эльдары": {
            "каббалиты-воины": ["Warhammer/Тёмные эльдары/", "085F623BF953FE8A518C507DE1F4EA7D1D398B20_DET0.obj"],
            "крейсеры-пыток": ["Warhammer/Тёмные эльдары/", "8A77DA9A78BE067E7A7C14589AD184C0B4B90752_DE_0.obj"],
            "ведьмы": ["Warhammer/Тёмные эльдары/", "06B4FC4DB30FB73D7ED273981FB315D4BCF14CA8_Wych3kabal1.obj"],
            "опустошители": ["Warhammer/Тёмные эльдары/", "E431D7EB8CF705C4A0F49874489FD2D98BAEDD31_DET2.obj"],
            "гаснущие-солнца": ["Warhammer/Тёмные эльдары/", "8D52815467AB422CB8E65D8EB87FA0C04340CEE9_DE_2.obj"],
        },
    },

    // The tabletop models of the structures, as the author put them into
    // Warhammer/ (Бастион.obj, Город.obj, фабрика.obj).
    STRUCTURE_MODELS: {
        bastion: 'Бастион.obj',
        city: 'Город.obj',
        factory: 'фабрика.obj',
    },

    // The loaded OBJ of a structure type (geometry only — the colour of the
    // owner is put on the clones). Null until it arrives; then a model.
    structureModel(view, type) {
        const file = this.STRUCTURE_MODELS[type];
        if (!file) return null;
        if (typeof FSModelLoaders !== 'undefined') FSModelLoaders.register();
        if (!view.structureModelCache) view.structureModelCache = new Map();
        if (!view.structureModelLoads) view.structureModelLoads = new Map();
        const key = type;
        if (view.structureModelCache.has(key)) return view.structureModelCache.get(key);
        if (view.structureModelLoads.has(key)) return null;
        const loader = typeof BABYLON !== 'undefined' && BABYLON.SceneLoader;
        if (!loader || !loader.ImportMeshAsync) { view.structureModelCache.set(key, null); return null; }
        const imported = typeof BABYLON.ImportMeshAsync === 'function'
            ? BABYLON.ImportMeshAsync(file, view.scene, { rootUrl: 'Warhammer/', pluginOptions: { obj: { skipMaterials: true } } })
            : loader.ImportMeshAsync('', 'Warhammer/', file, view.scene);
        if (!imported || typeof imported.then !== 'function') { view.structureModelCache.set(key, null); return null; }
        const promise = imported.then(result => {
            const root = new BABYLON.TransformNode('fs-structure-model-' + type, view.scene);
            const parts = (result.meshes || []).filter(m => m && m.getTotalVertices && m.getTotalVertices() > 0);
            for (const mesh of parts) { mesh.parent = root; mesh.isPickable = false; mesh.computeWorldMatrix(true); }
            let min = new BABYLON.Vector3(Infinity, Infinity, Infinity);
            let max = new BABYLON.Vector3(-Infinity, -Infinity, -Infinity);
            for (const mesh of parts) {
                const box = mesh.getBoundingInfo().boundingBox;
                min = BABYLON.Vector3.Minimize(min, box.minimumWorld);
                max = BABYLON.Vector3.Maximize(max, box.maximumWorld);
            }
            const size = max.subtract(min), largest = Math.max(size.x, size.y, size.z);
            if (!parts.length || !Number.isFinite(largest) || largest <= 0) throw new Error('OBJ не содержит видимой геометрии');
            // The structure stands on the planet's rim: it is normalised to a
            // landmark size (about ten times the raw units the models ship in)
            // so it reads on the table.
            const scale = this.STRUCTURE_SIZE / largest;
            const offX = -(min.x + max.x) * .5 * scale, offY = -min.y * scale, offZ = -(min.z + max.z) * .5 * scale;
            root.scaling.setAll(scale);
            root.position.set(offX, offY, offZ);
            root.setEnabled(false);
            const model = { uid: view.modelSeq = (view.modelSeq || 0) + 1, root, parts, scale, offset: { x: offX, y: offY, z: offZ } };
            view.structureModelCache.set(key, model);
            view.structureModelLoads.delete(key);
            if (view.onModelReady) view.onModelReady();
            return model;
        }).catch(error => {
            console.warn('FSView: не удалось загрузить модель строения ' + type + ': ' + ((error && error.message) || error));
            view.structureModelCache.set(key, null);
            view.structureModelLoads.delete(key);
            return null;
        });
        view.structureModelLoads.set(key, promise);
        return null;
    },

    // --- model tuning: the «front» and the size of every miniature -----------
    //
    // The OBJs ship in arbitrary poses and sizes: the normalisation makes the
    // largest side the game size, but it cannot know which way the model
    // FACES. The combat code turns every miniature so its +Z looks at the
    // enemy — for a model whose gun pod is not +Z that looks wrong. This
    // table is the manual correction, one entry per model («faction/id» for a
    // unit that has its own OBJ, «faction/*ground» / «faction/*ship» for a
    // shared by-type model): yaw in degrees (how much to turn the holder so
    // the model's real front points where the code points +Z) and a scale
    // multiplier on the normalised size. Three layers stack: the defaults of
    // this table < js/fs/FSModelTuning.json (served by the local dev server,
    // written by the lobby tuner) < the unsaved draft in localStorage.
    MODEL_TUNING: {
        // 'космодесант/боевые-баржи': { yaw: 90, scale: 1 },
    },

    /** The localStorage key of the tuner's unsaved draft. */
    TUNE_STORE: 'fs.modelTuning',

    /** The key a tuning entry is written under: the exact unit when it has its
     * own OBJ, else the shared by-type model that will actually be loaded. */
    tuningKey(faction, unitType, unitId) {
        const byUnit = this.FACTION_UNIT_MODELS[faction] && unitId
            ? this.FACTION_UNIT_MODELS[faction][unitId] : null;
        return faction + '/' + (byUnit ? unitId : '*' + unitType);
    },

    /** The three layers of one key side by side (read-only views). */
    tuneLayers(key) {
        const local = (typeof Store !== 'undefined' && Store.getJSON)
            ? (Store.getJSON(this.TUNE_STORE, {}) || {}) : {};
        return {
            code: this.MODEL_TUNING[key] || null,
            file: (this.tuningFile || {})[key] || null,
            local: local[key] || null,
        };
    },

    /** The effective tune of one model: yaw in degrees and a scale multiplier.
     * The by-type model merges under the exact-unit one so a shared default
     * holds for every unit of a type until a unit overrides it. */
    tuneFor(faction, unitType, unitId) {
        const out = { yaw: 0, scale: 1 };
        const localAll = (typeof Store !== 'undefined' && Store.getJSON)
            ? (Store.getJSON(this.TUNE_STORE, {}) || {}) : {};
        for (const key of [faction + '/*' + unitType, faction + '/' + unitId]) {
            for (const one of [this.MODEL_TUNING[key], (this.tuningFile || {})[key], localAll[key]]) {
                if (!one) continue;
                if (Number.isFinite(one.yaw)) out.yaw = one.yaw;
                if (Number.isFinite(one.scale) && one.scale > 0) out.scale = one.scale;
            }
        }
        return out;
    },

    /** Every tuned key, merged: the content the file export carries. */
    tuneAll() {
        const local = (typeof Store !== 'undefined' && Store.getJSON)
            ? (Store.getJSON(this.TUNE_STORE, {}) || {}) : {};
        const out = {};
        for (const src of [this.MODEL_TUNING, this.tuningFile || {}, local]) {
            for (const [key, one] of Object.entries(src)) {
                if (!one) continue;
                const next = Object.assign({}, out[key]);
                if (Number.isFinite(one.yaw)) next.yaw = one.yaw;
                if (Number.isFinite(one.scale) && one.scale > 0) next.scale = one.scale;
                if (Object.keys(next).length) out[key] = next;
            }
        }
        return out;
    },

    /** The tuner's draft: an unsaved correction lives in localStorage, above
     * the file and the code table, until it is saved to the server or exported. */
    setTuneLocal(key, patch) {
        if (typeof Store === 'undefined' || !Store.getJSON) return;
        const all = Store.getJSON(this.TUNE_STORE, {}) || {};
        if (patch === null) delete all[key];
        else all[key] = Object.assign({}, all[key], patch);
        if (!Object.keys(all).length) Store.remove(this.TUNE_STORE);
        else Store.set(this.TUNE_STORE, JSON.stringify(all));
    },

    /** The tuning file the dev server writes: optional, absence is silence. */
    fetchTuning() {
        if (typeof fetch !== 'function') return Promise.resolve(null);
        const done = data => {
            this.tuningFile = (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
            return this.tuningFile;
        };
        this.tuningPromise = fetch('js/fs/FSModelTuning.json', { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : {})).then(done).catch(() => done(null));
        return this.tuningPromise;
    },

    // --- the lobby tuner stage: two facing rows, like a battle ----------------

    // Типичная среднестатистическая планета с карты (Alco: вместимость 3,
    // 1 ресурс, 1 кузница) — эталон размера под моделями в режиме настройки.
    STAGE_WORLD: { name: 'Alco', capacity: 3, materiel: 1, assets: ['forge'] },
    STAGE_GUARD_FACTION: 'имперская-гвардия',
    STAGE_GUARD_T0: { ground: 'гвардейцы', ship: 'крейсеры' },

    // Настоящая планета как на карте игры (обод, диск поверхности с полюсами,
    // облака и ореол атмосферы), но для сцены настройки — не кликабельная.
    createStagePlanet(app, view, id, x, z) {
        const world = this.STAGE_WORLD;
        const mats = this.planetMaterial(view, world.name, world);
        const diameter = this.worldDiameter(world.name, world);
        const radius = diameter / 2;
        const base = app.location.terrain.heightAt(x, z) + 6.5;
        const body = BABYLON.MeshBuilder.CreateCylinder('fs-stage-world-body-' + id,
            { diameter, height: this.PLANET_H, tessellation: 64 }, view.scene);
        body.position.set(x, base + this.PLANET_H / 2, z);
        body.material = mats.rim; body.isPickable = false;
        const face = BABYLON.MeshBuilder.CreateDisc('fs-stage-world-' + id,
            { radius, tessellation: 64 }, view.scene);
        face.rotation.x = Math.PI / 2;
        face.position.set(x, base + this.PLANET_H + .12, z);
        face.material = mats.surface; face.isPickable = false;
        const clouds = BABYLON.MeshBuilder.CreateDisc('fs-stage-world-clouds-' + id,
            { radius: radius - 1, tessellation: 64 }, view.scene);
        clouds.rotation.x = Math.PI / 2;
        clouds.position.set(x, base + this.PLANET_H + .34, z);
        clouds.material = mats.clouds; clouds.isPickable = false;
        const glow = BABYLON.MeshBuilder.CreateTorus('fs-stage-world-halo-' + id,
            { diameter: diameter + 5, thickness: 1.6, tessellation: 64 }, view.scene);
        glow.position.set(x, base + this.PLANET_H + .2, z);
        glow.material = mats.glow; glow.isPickable = false;
        World3D.addObject(app.location.view, body, 'prop', { castShadow: true, ink: false, outline: false });
        for (const mesh of [face, clouds, glow]) {
            World3D.addObject(app.location.view, mesh, 'prop', { castShadow: false, ink: false, outline: false });
        }
        view.stageNodes.push(body, face, clouds, glow);
        return base + this.PLANET_H + .12;
    },

    // One printed world exactly as updatePlanets builds it — rim body, face,
    // two cloud decks, halo, and the profile's rings, cage or debris — but
    // standing at an explicit place of the lobby planet stage and never
    // pickable. The record joins view.planets under a 'stage:' key, so the
    // clouds drift and a living world pulses just like on the board;
    // clearPlanetStage takes it away again.
    createStagePlanetWorld(app, view, entry, x, z) {
        const world = entry.world, name = entry.name, tile = entry.tile;
        const capital = this.isShipWorld(name, world);
        const mats = this.planetMaterial(view, name, world, tile);
        const diameter = this.worldDiameter(name, world, tile);
        const radius = diameter / 2;
        const base = app.location.terrain.heightAt(x, z) + 6.5;
        const body = BABYLON.MeshBuilder.CreateCylinder('fs-stage-world-body-' + entry.id,
            { diameter, height: this.PLANET_H, tessellation: 64 }, view.scene);
        body.material = mats.rim; body.isPickable = false;
        World3D.addObject(app.location.view, body, 'prop', { castShadow: true, ink: false, outline: false });
        const face = BABYLON.MeshBuilder.CreateDisc('fs-stage-world-' + entry.id,
            { radius, tessellation: 64 }, view.scene);
        face.rotation.x = Math.PI / 2;
        face.material = mats.surface; face.isPickable = false;
        World3D.addObject(app.location.view, face, 'prop', { castShadow: false, ink: false, outline: false });
        const clouds = BABYLON.MeshBuilder.CreateDisc('fs-stage-world-clouds-' + entry.id,
            { radius: radius - 1, tessellation: 64 }, view.scene);
        clouds.rotation.x = Math.PI / 2;
        clouds.material = mats.clouds; clouds.isPickable = false;
        World3D.addObject(app.location.view, clouds, 'prop', { castShadow: false, ink: false, outline: false });
        const clouds2 = BABYLON.MeshBuilder.CreateDisc('fs-stage-world-clouds-high-' + entry.id,
            { radius: radius - 2, tessellation: 64 }, view.scene);
        clouds2.rotation.x = Math.PI / 2;
        clouds2.material = mats.clouds2 || mats.clouds; clouds2.isPickable = false;
        World3D.addObject(app.location.view, clouds2, 'prop', { castShadow: false, ink: false, outline: false });
        const glow = BABYLON.MeshBuilder.CreateTorus('fs-stage-world-halo-' + entry.id,
            { diameter: diameter + 5, thickness: 1.6, tessellation: 64 }, view.scene);
        glow.material = mats.glow; glow.isPickable = false;
        World3D.addObject(app.location.view, glow, 'prop', { castShadow: false, ink: false, outline: false });
        let rings = null; const features = [];
        const profile = fsPlanetProfile(name, tile);
        if (profile && profile.motif === 'ringed-continents') {
            rings = this.planetRingMesh(view, 'stage:' + entry.id, radius, mats.ring);
            World3D.addObject(app.location.view, rings, 'prop', { castShadow: false, ink: false, outline: false });
        }
        if (profile && profile.motif === 'wire-cage-craters') {
            const cage = this.planetCageMesh(view, 'stage:' + entry.id, radius, mats.cage);
            cage.metadata = Object.assign({}, cage.metadata, { fsOrbitOffset: [0, 0, .45] });
            features.push(cage);
            World3D.addObject(app.location.view, cage, 'prop', { castShadow: false, ink: false, outline: false });
        }
        if (profile && profile.motif === 'impact-basin-debris') {
            for (const rock of this.planetDebrisMeshes(view, 'stage:' + entry.id, radius, mats.debris)) {
                features.push(rock);
                World3D.addObject(app.location.view, rock, 'prop', { castShadow: true, ink: false, outline: false });
            }
        }
        const planet = { mesh: face, clouds, clouds2, atmosphere: glow, rim: body, rings, features, diameter, ship: capital };
        planet.layers = [body, face, clouds, clouds2, glow, rings, ...features].filter(Boolean);
        const type = this.worldType(name, world, tile);
        const forge = !!(world.assets || []).includes('forge');
        if (!capital && (/volcanic/.test(type) || /hive|necron/.test(type) || forge)) {
            const hex = /volcanic/.test(type) ? '#ff7136' : /necron/.test(type) ? '#5fd3c0' : '#e39a56';
            let phase = 0;
            for (let i = 0; i < name.length; i++) phase = (phase * 31 + name.charCodeAt(i)) % 1000;
            planet.life = {
                color: BABYLON.Color3.FromHexString(hex),
                min: .012, amp: .026, speed: .42 + (phase % 7) * .018,
                phase: phase / 1000 * Math.PI * 2,
            };
        }
        planet.rim.position.set(x, base + this.PLANET_H / 2, z);
        planet.mesh.position.set(x, base + this.PLANET_H + .12, z);
        planet.clouds.position.set(x, base + this.PLANET_H + .34, z);
        if (planet.clouds2) planet.clouds2.position.set(x, base + this.PLANET_H + .44, z);
        planet.atmosphere.position.set(x, base + this.PLANET_H + .2, z);
        if (planet.rings) planet.rings.position.set(x, base + this.PLANET_H + .22, z);
        for (const feature of planet.features || []) {
            const orbit = feature.metadata && feature.metadata.fsOrbit;
            if (orbit) {
                feature.position.set(x + Math.cos(orbit.angle) * orbit.radius,
                    base + this.PLANET_H + orbit.height,
                    z + Math.sin(orbit.angle) * orbit.radius);
            } else {
                const [dx, dz, dy] = (feature.metadata && feature.metadata.fsOrbitOffset) || [0, 0, .45];
                feature.position.set(x + dx, base + this.PLANET_H + dy, z + dz);
            }
        }
        planet.center = { x, y: base + this.PLANET_H, z };
        const meta = { fs: 'planetStage', world: name, tile };
        for (const layer of planet.layers) { layer.metadata = meta; layer.isPickable = false; }
        if (!view.planets) view.planets = new Map();
        view.planets.set('stage:' + entry.id, planet);
        return planet;
    },

    // Every printed world of the catalogue, tile by tile in catalogue order:
    // the same worlds the board draws, each occurrence on its own tile.
    allWorlds() {
        const out = [];
        const catalog = typeof FS_CATALOG !== 'undefined' ? FS_CATALOG : null;
        for (const tile of (catalog && catalog.tiles) || []) {
            for (const area of tile.areas || []) {
                if (!area || !area.world) continue;
                out.push({ id: tile.id + ':' + area.pos, tile: tile.id, pos: area.pos, name: area.world.name, world: area.world });
            }
        }
        return out;
    },

    // The planet stage of the lobby test mode «Все планеты»: every world of
    // the catalogue laid out in a grid in tile order, so each one can be
    // looked at exactly as the board draws it. The places are kept in
    // view.planetStage for the lobby list that flies the camera to a world.
    buildPlanetStage(app, view) {
        this.clearModelStage(view);
        this.clearPlanetStage(view);
        if (!app || !app.location) return;
        const worlds = this.allWorlds();
        const cx = app.location.width / 2, cz = app.location.height / 2;
        const cols = Math.max(1, Math.ceil(Math.sqrt(worlds.length)));
        const rows = Math.ceil(worlds.length / cols);
        const step = this.PLANET_D + 46;
        view.planetStage = worlds.map((entry, i) => {
            const col = i % cols, row = Math.floor(i / cols);
            const x = cx + (col - (cols - 1) / 2) * step;
            const z = cz + (row - (rows - 1) / 2) * step;
            this.createStagePlanetWorld(app, view, entry, x, z);
            return {
                id: entry.id, tile: entry.tile, name: entry.name, x, z,
                type: this.worldType(entry.name, entry.world, entry.tile),
                capacity: entry.world.capacity, materiel: entry.world.materiel,
                assets: (entry.world.assets || []).slice(),
            };
        });
    },

    // The stage worlds leave the table with the mode; their shared materials
    // stay cached for the board, exactly as in clearModelStage.
    clearPlanetStage(view) {
        if (!view) return;
        const locationView = view.app && view.app.location && view.app.location.view;
        for (const [key, planet] of [...(view.planets || new Map())]) {
            if (!key.startsWith('stage:')) continue;
            for (const layer of planet.layers || [planet.mesh]) {
                try {
                    if (locationView && typeof World3D !== 'undefined' && layer && layer.getTotalVertices) {
                        World3D.removeObject(locationView, layer);
                    } else if (layer) {
                        layer.dispose(false, false);
                    }
                } catch (e) { /* already gone */ }
            }
            view.planets.delete(key);
        }
        view.planetStage = null;
    },

    placeStageMiniature(view, tag, factionId, unitType, unitId, pos, rowYaw) {
        const tune = this.tuneFor(factionId, unitType, unitId);
        const model = this.factionModel(view, factionId, unitType, unitId,
            { primary: this.factionColor(factionId) });
        const holder = new BABYLON.TransformNode('fs-stage-' + tag, view.scene);
        holder.metadata = { stageUnit: unitId, stageFaction: factionId, stageType: unitType };
        if (model) {
            const scl = (unitType === 'ship' ? 1 : this.ON_WORLD) * tune.scale;
            this.placeFactionModel(holder, model, pos, scl, false, rowYaw + tune.yaw * Math.PI / 180);
            // The cached original stays hidden; the stage gets its own clones.
            for (let pi = 0; pi < model.parts.length; pi++) {
                const source = model.parts[pi];
                const clone = source.clone('fs-stage-part-' + tag + '-' + pi, holder, false);
                if (!clone) continue;
                clone.material = model.materials[model.partMats[pi]] || model.materials[0];
                clone.isPickable = false;
                clone.setEnabled(true);
            }
        } else if (unitType === 'ship') {
            holder.position.set(pos.x, pos.y + 4, pos.z);
            const unitMat = view.material('stage-' + factionId, this.factionColor(factionId), { emissive: true });
            const hull = BABYLON.MeshBuilder.CreateCylinder('fs-stage-hull-' + tag,
                { height: 30, diameterTop: 2.5, diameterBottom: 8, tessellation: 8 }, view.scene);
            hull.parent = holder; hull.rotation.z = Math.PI / 2; hull.material = unitMat; hull.isPickable = false;
            const wing = BABYLON.MeshBuilder.CreateBox('fs-stage-wing-' + tag,
                { width: 13, depth: 23, height: 2 }, view.scene);
            wing.parent = holder; wing.position.x = -2; wing.material = unitMat; wing.isPickable = false;
            const cockpit = BABYLON.MeshBuilder.CreateSphere('fs-stage-cockpit-' + tag,
                { diameter: 4, segments: 8 }, view.scene);
            cockpit.parent = holder; cockpit.position.set(4, 2, 0);
            cockpit.material = view.material('unit-cockpit', '#a9e7ff', { emissive: true });
            cockpit.isPickable = false;
            holder.scaling.setAll(tune.scale);
            holder.rotation.y = rowYaw + tune.yaw * Math.PI / 180;
        } else {
            // No OBJ yet (loading) or none at all: the board's fallback silhouette.
            holder.position.set(pos.x, pos.y + 9, pos.z);
            const mesh = BABYLON.MeshBuilder.CreateCylinder('fs-stage-sh-' + tag,
                { diameterTop: 16, diameterBottom: 24, height: 18, tessellation: 8 }, view.scene);
            mesh.parent = holder;
            mesh.isPickable = false;
            mesh.material = view.material('stage-' + factionId, this.factionColor(factionId), { emissive: true });
            holder.scaling.setAll(tune.scale);
            holder.rotation.y = rowYaw + tune.yaw * Math.PI / 180;
        }
        view.stageNodes.push(holder);
        return holder;
    },

    /**
     * The stage of the lobby model tuner: every unit of the faction stands
     * twice — one copy in the attacker's row, one in the defender's — so the
     * rows face each other exactly the way the combat code turns them. A model
     * whose front is off is seen immediately.
     */
    buildModelStage(app, view, factionId) {
        this.clearModelStage(view);
        if (!view.stageNodes) view.stageNodes = [];
        if (!app || !app.location) return;
        const cx = app.location.width / 2, cz = app.location.height / 2;
        // One faction: its units stand twice, as attackers and as defenders.
        // «Все фракции»: two blocks of rows facing each other across the
        // centre line — built to compare the height of every miniature at
        // once. The facing of every row is the same battle transform.
        const rows = factionId === '__all__'
            ? FS_CATALOG.factions.map((f, i) => ({
                faction: f.id,
                z: cz + (i < Math.ceil(FS_CATALOG.factions.length / 2) ? 1 : -1)
                    * (80 + (i % Math.ceil(FS_CATALOG.factions.length / 2)) * 116),
                yaw: i < Math.ceil(FS_CATALOG.factions.length / 2) ? Math.PI : 0,
            }))
            : [{ faction: factionId, z: cz + 115, yaw: Math.PI }, { faction: factionId, z: cz - 115, yaw: 0 }];
        // Под каждой моделью лежит среднестатистическая планета с карты игры
        // (Ø96, высота 7, поверхность с полюсами, облака и атмосфера), чтобы
        // сразу сопоставлять габариты отряда с миром, на котором он стоит.
        const spreadX = 128;
        const pairOffset = this.PLANET_D * 0.23;
        rows.forEach((row, ri) => {
            const faction = FS_CATALOG.faction(row.faction);
            if (!faction) return;
            const units = faction.units || [];
            units.forEach((u, i) => {
                const x = cx + (i - (units.length - 1) / 2) * spreadX;
                const y = this.createStagePlanet(app, view, ri + '-' + u.id, x, row.z);
                const refUnit = u.kl === 0 ? this.STAGE_GUARD_T0[u.type] : null;
                if (refUnit) {
                    const ux = x - pairOffset, rx = x + pairOffset;
                    this.placeStageMiniature(view, ri + '-' + u.id, row.faction, u.type, u.id,
                        { x: ux, y, z: row.z }, row.yaw);
                    const refHolder = this.placeStageMiniature(view, ri + '-' + u.id + '-ig-t0',
                        this.STAGE_GUARD_FACTION, u.type, refUnit, { x: rx, y, z: row.z }, row.yaw);
                    refHolder.metadata.stageRefFor = u.id;
                } else {
                    this.placeStageMiniature(view, ri + '-' + u.id, row.faction, u.type, u.id,
                        { x, y, z: row.z }, row.yaw);
                }
            });
        });
        // The contested area between the rows: a quiet line on the table,
        // wide enough for the widest row on the stage.
        const widest = Math.max(1, ...rows.map(r => ((FS_CATALOG.faction(r.faction) || {}).units || []).length));
        const line = BABYLON.MeshBuilder.CreateBox('fs-stage-line',
            { width: (widest * spreadX) + 60, depth: 2, height: 1 }, view.scene);
        line.position.set(cx, app.location.terrain.heightAt(cx, cz) + 5, cz);
        line.material = view.material('stage-line', '#d8b873', { emissive: true });
        view.stageNodes.push(line);
    },

    clearModelStage(view) {
        const locationView = view && view.app && view.app.location && view.app.location.view;
        for (const node of view.stageNodes || []) {
            // Never dispose materials or textures: the stage clones share the
            // cached faction and planet materials with the board — burning them
            // kills every model or world of that kind until reload.
            try {
                if (locationView && typeof World3D !== 'undefined' && node && node.getTotalVertices) {
                    World3D.removeObject(locationView, node);
                } else if (node) {
                    node.dispose(false, false);
                }
            } catch (e) { /* already gone */ }
        }
        view.stageNodes = [];
    },

    // --- the lobby icon tuner (test mode «icons»): stance of unit portraits --
    //
    // The portrait generator ships a base stance per unit
    // (FS_ICON_TUNING_BASE: audited yaw turn over the camera start, framing by
    // tier). Here the owner turns the miniature, picks framing, distance and
    // tilt, and exports the deltas as a JSON file for the generator. The
    // draft lives in localStorage; the export carries only the deltas.

    ICON_TUNE_STORE: 'fs.iconTuning',

    iconBaseFor(key) {
        const base = (typeof FS_ICON_TUNING_BASE !== 'undefined' && FS_ICON_TUNING_BASE) || {};
        return base[key] || { yaw: 0, framing: 'auto', tier: 1 };
    },

    iconDraftAll() {
        return (typeof Store !== 'undefined' && Store.getJSON)
            ? (Store.getJSON(this.ICON_TUNE_STORE, {}) || {}) : {};
    },

    /** The effective stance of one portrait: base plus this browser's draft. */
    iconTuneFor(key) {
        const base = this.iconBaseFor(key);
        const draft = this.iconDraftAll()[key] || {};
        return {
            baseYaw: Number.isFinite(base.yaw) ? base.yaw : 0,
            baseFraming: base.framing || 'auto',
            tier: Number.isFinite(base.tier) ? base.tier : 1,
            yaw: Number.isFinite(draft.yaw) ? draft.yaw : 0,
            framing: draft.framing || base.framing || 'auto',
            zoom: Number.isFinite(draft.zoom) && draft.zoom > 0 ? draft.zoom : 1,
            tilt: Number.isFinite(draft.tilt) ? draft.tilt : 0,
            panY: Number.isFinite(draft.panY) ? draft.panY : 0,
            panX: Number.isFinite(draft.panX) ? draft.panX : 0,
            azim: Number.isFinite(draft.azim) ? draft.azim : 0,
            startYaw: typeof base.startYaw === 'number' ? base.startYaw : null,
            humanoid: base.humanoid === true,
            ext: Array.isArray(base.ext) ? base.ext : null,
            hullY0: Number.isFinite(base.hullY0) ? base.hullY0 : 0,
            shape: base.shape || '',
        };
    },

    /** One draft key: patch merges, null deletes; default values prune away
     * so the export stays a pure delta file. */
    setIconTuneLocal(key, patch) {
        if (typeof Store === 'undefined' || !Store.getJSON || !key) return;
        const all = this.iconDraftAll();
        if (patch === null) delete all[key];
        else {
            const next = Object.assign({}, all[key], patch);
            if (!next.yaw) delete next.yaw;
            if (!next.framing || next.framing === 'auto') delete next.framing;
            if (!next.zoom || next.zoom === 1) delete next.zoom;
            if (!next.tilt) delete next.tilt;
            if (!next.panY) delete next.panY;
            if (!next.panX) delete next.panX;
            if (!next.azim) delete next.azim;
            if (Object.keys(next).length) all[key] = next; else delete all[key];
        }
        if (!Object.keys(all).length) Store.remove(this.ICON_TUNE_STORE);
        else Store.set(this.ICON_TUNE_STORE, JSON.stringify(all));
    },

    /** The export file: this browser's deltas over the generator's base. */
    iconTuneExport() {
        const units = {};
        const draft = this.iconDraftAll();
        for (const key of Object.keys(draft).sort()) units[key] = draft[key];
        return { version: 1, kind: 'fs-unit-icon-tuning', units };
    },

    /** A downloaded settings file back into the draft: each unit in the file
     * replaces its stored pose (sanitised to the known fields, defaults
     * pruned), units the file does not mention keep theirs — so tuning can
     * continue in any browser from the same poses. Returns the unit count. */
    importIconTuning(units) {
        if (!units || typeof units !== 'object') return 0;
        const FRAMINGS = ['auto', 'full', 'portrait', 'close', 'half'];
        let count = 0;
        for (const key of Object.keys(units)) {
            const raw = units[key];
            if (!raw || typeof raw !== 'object') continue;
            const clean = {};
            for (const f of ['yaw', 'tilt', 'azim', 'panX', 'panY']) {
                if (Number.isFinite(raw[f])) clean[f] = raw[f];
            }
            if (Number.isFinite(raw.zoom) && raw.zoom > 0) clean.zoom = raw.zoom;
            if (FRAMINGS.includes(raw.framing)) clean.framing = raw.framing;
            this.setIconTuneLocal(key, null);
            if (Object.keys(clean).length) {
                this.setIconTuneLocal(key, clean);
                if (this.iconDraftAll()[key]) count++;
            }
        }
        return count;
    },

    placeIconMiniature(view, key, factionId, unitType, unitId, pos, yawRad) {
        const model = this.factionModel(view, factionId, unitType, unitId,
            { primary: this.factionColor(factionId) });
        const holder = new BABYLON.TransformNode('fs-icon-' + unitId, view.scene);
        holder.metadata = { iconUnit: unitId, iconFaction: factionId, iconKey: key };
        if (model) {
            const scl = (unitType === 'ship' ? 1 : this.ON_WORLD) * 7;
            this.placeFactionModel(holder, model, pos, scl, false, yawRad);
            for (let pi = 0; pi < model.parts.length; pi++) {
                const source = model.parts[pi];
                const clone = source.clone('fs-icon-part-' + unitId + '-' + pi, holder, false);
                if (!clone) continue;
                clone.material = model.materials[model.partMats[pi]] || model.materials[0];
                clone.isPickable = false;
                clone.setEnabled(true);
            }
        } else {
            holder.position.set(pos.x, pos.y + 9, pos.z);
            holder.rotation.y = yawRad;
            const mesh = BABYLON.MeshBuilder.CreateCylinder('fs-icon-sh-' + unitId,
                { diameterTop: 16, diameterBottom: 24, height: 18, tessellation: 8 }, view.scene);
            mesh.parent = holder;
            mesh.isPickable = false;
            mesh.material = view.material('icon-' + factionId, this.factionColor(factionId), { emissive: true });
        }
        view.iconNodes.push(holder);
        return holder;
    },

    /**
     * The stage of the icon tuner: one miniature alone on the stage planet,
     * turned the way its portrait is turned (broadside by the model's own
     * extents, a twist to the viewer), plus the base turn and the draft.
     * The game camera cannot go as low as the portrait's, so the pitch the
     * frame sets is only an approximation of the portrait's elevation.
     */
    buildIconStage(app, view, key) {
        if (!view || !app || !app.location || !key) { this.clearIconStage(view); return; }
        this.clearModelStage(view);
        this.clearIconStage(view);
        if (!view.iconNodes) view.iconNodes = [];
        const slash = key.indexOf('/');
        const factionId = key.slice(0, slash), unitId = key.slice(slash + 1);
        const faction = typeof FS_CATALOG !== 'undefined' && FS_CATALOG.faction ? FS_CATALOG.faction(factionId) : null;
        const def = faction && (faction.units || []).find(u => u.id === unitId);
        if (!def) return;
        const cx = app.location.width / 2, cz = app.location.height / 2;
        const topY = this.createStagePlanet(app, view, 'icon', cx, cz);
        const eff = this.iconTuneFor(key);
        const base = this.iconBaseFor(key);
        const stage = {
            key, factionId, unitId, type: def.type, kl: def.kl,
            cx, cz, topY, eff, humanoid: false, resolved: eff.framing, size: null,
        };
        view.iconStage = stage;
        if (typeof base.humanoid === 'boolean') stage.humanoid = base.humanoid;
        // The generator's own start turn (broadside + twist over the audited
        // base, on the stand-stripped model) — re-deriving it from the raw
        // bounds disagreed by a quarter turn whenever the base plate tipped
        // the extents, so the stage stood sideways to the portrait.
        let yawRad = (typeof eff.startYaw === 'number' ? eff.startYaw + eff.yaw : eff.baseYaw + eff.yaw) * Math.PI / 180;
        const model = this.factionModel(view, factionId, def.type, unitId,
            { primary: this.factionColor(factionId) });
        if (model && model.size) {
            const s = model.size;
            // Frame and aim by the stripped hull (the generator's extents),
            // not the raw bounds with their stand: a ship's stand is a third
            // of its height, and the raw box centred the portrait window on
            // the pole instead of the hull.
            stage.size = Array.isArray(base.ext) && base.ext.length === 3
                ? { x: base.ext[0], y: base.ext[1], z: base.ext[2] } : s;
            stage.hullY0 = Number.isFinite(base.hullY0) ? base.hullY0 : 0;
            if (typeof base.humanoid !== 'boolean') {
                stage.humanoid = def.type !== 'ship'
                    && s.y >= 0.9 * Math.min(s.x, s.z) && s.y >= 0.45 * Math.max(s.x, s.z);
            }
            if (typeof base.startYaw !== 'number') {
                const baseYaw = s.x >= s.z ? 0 : Math.PI / 2;
                yawRad = baseYaw + (stage.humanoid ? 0.42 : 0.5) + eff.baseYaw * Math.PI / 180 + eff.yaw * Math.PI / 180;
            }
            if (stage.resolved === 'auto') stage.resolved = stage.humanoid ? 'portrait' : 'full';
        }
        stage.scl = (def.type === 'ship' ? 1 : this.ON_WORLD) * 7;
        stage.yawRad = yawRad;
        const posY = topY + (def.type === 'ship' ? 20 : 0);
        this.placeIconMiniature(view, key, factionId, def.type, unitId, { x: cx, y: posY, z: cz }, yawRad);
    },

    /** The portrait camera of the icon stage: the portrait's own elevation
     * and azimuth, the target and distance solved from the model's extents
     * so the stance's framing fills the frame the way the generator's
     * parallel projection crops it (the game camera is perspective, so the
     * fit is close rather than exact). The tuner runs the camera free, so
     * the game's pitch floor does not stand in the way. */
    frameIconStage(view) {
        const st = view && view.iconStage;
        const cam = view && view.app && view.app.camera;
        if (!st || !cam) return;
        const resolved = st.resolved && st.resolved !== 'auto' ? st.resolved : 'full';
        const eff = st.eff || {};
        const elBase = st.humanoid ? 10 : st.type === 'ship' ? 18 : 22;
        st.elBase = elBase;
        cam.azimuth = -Math.PI / 2 + (eff.azim || 0) * Math.PI / 180;
        const elDeg = Math.max(-85, Math.min(88, elBase + (eff.tilt || 0)));
        cam.pitch = elDeg * Math.PI / 180;
        const scl = st.scl || 1;
        let zoom = null;
        let panShift = 0;
        let panXw = 0;
        let aimFrac = resolved === 'portrait' ? 0.72 : 0.45;
        if (st.size) {
            const s = st.size;
            const yawRad = st.yawRad || 0;
            const cw = Math.abs(Math.cos(yawRad)), sw = Math.abs(Math.sin(yawRad));
            const projW = (s.x * cw + s.z * sw) * scl;
            const projD = (s.x * sw + s.z * cw) * scl;
            const sizeY = s.y * scl;
            const el = cam.pitch;
            const projH = sizeY * Math.cos(el) + projD * Math.sin(el);
            let span;
            if (resolved === 'portrait') {
                const vh = projH * (projH > 1.5 * projW ? 0.5 : 0.62);
                span = vh * 1.12;
                aimFrac = Math.min(0.9, Math.max(0.55, 1 - (vh / Math.max(projH, 1e-6)) / 2));
            } else if (resolved === 'half') {
                span = Math.max(projW * 0.55, projH * 1.12);
            } else if (resolved === 'close') {
                span = Math.max(projW, projH) * 1.03;
            } else {
                span = Math.max(projW, projH) * 1.12;
            }
            const clientH = (cam.view && cam.view.world && cam.view.world.canvas && cam.view.world.canvas.clientHeight) || 600;
            zoom = clientH * (eff.zoom || 1) / Math.max(span, 1e-6);
            // The vertical shift: the whole camera rig rises or sinks by a
            // fraction of the frame side, so the figure slides in the crop
            // exactly as the portrait window slides in the generator.
            st.spanAuto = span;
            if (eff.panY) panShift = eff.panY * span / (eff.zoom || 1);
            if (eff.panX) panXw = eff.panX * span / (eff.zoom || 1);
        }
        if (zoom === null || !Number.isFinite(zoom)) {
            const zoomBase = { portrait: 2.5, half: 1.8, close: 1.45, full: 1.05 }[resolved] || 1.05;
            zoom = zoomBase * (eff.zoom || 1);
        }
        cam.zoomTarget = Math.max(0.12, Math.min(24, zoom));
        cam.zoom = cam.zoomTarget;
        const sizeY = st.size ? st.size.y * scl : 20;
        const hover = st.type === 'ship' ? 20 : 0;
        const aimAutoY = st.topY + hover + (st.hullY0 || 0) * scl + sizeY * aimFrac;
        st.aimAutoY = aimAutoY;
        const aimY = aimAutoY + panShift;
        if (typeof cam.lookAt === 'function') {
            const rx = -Math.sin(cam.azimuth), rz = Math.cos(cam.azimuth);
            cam.lookAt(st.cx + rx * panXw, st.cz + rz * panXw);
        }
        let groundH = 0;
        try { groundH = view.app.location.terrain.heightAt(st.cx, st.cz); } catch (e) { groundH = 0; }
        cam.lift = Math.max(0, aimY - groundH);
        if (cam.target) cam.target.h = groundH + cam.lift;
        if (typeof cam._apply === 'function') cam._apply();
    },

    /**
     * The free camera is part of the stance: whatever viewpoint the owner
     * orbited, pitched, zoomed or panned to is folded back into the unit's
     * draft — azimuth delta from the portrait front, elevation as a tilt
     * over the portrait base, distance as the painter zoom against the
     * auto span, aim offsets as frame fractions — so the export carries the
     * whole camera pose beside the model's own turn, and coming back to
     * the unit restores the exact viewpoint instead of the front.
     */
    captureIconCamera(view, key) {
        const st = view && view.iconStage;
        const cam = view && view.app && view.app.camera;
        if (!st || !cam || !key || st.key !== key) return;
        const D180 = 180 / Math.PI;
        let azim = (cam.azimuth + Math.PI / 2) * D180;
        azim = ((azim + 540) % 360) - 180;
        const patch = {
            azim: Math.round(azim * 10) / 10,
            tilt: Math.round((cam.pitch * D180 - (st.elBase || 0)) * 10) / 10,
        };
        const clientH = (cam.view && cam.view.world && cam.view.world.canvas && cam.view.world.canvas.clientHeight) || 600;
        const zoomT = cam.zoomTarget || cam.zoom || 1;
        const visible = clientH / Math.max(zoomT, 1e-6);
        if (st.spanAuto > 0) patch.zoom = Math.round(st.spanAuto / visible * 1000) / 1000;
        if (cam.target && visible > 0) {
            if (st.aimAutoY !== undefined) patch.panY = Math.round((cam.target.h - st.aimAutoY) / visible * 1000) / 1000;
            const rx = -Math.sin(cam.azimuth), rz = Math.cos(cam.azimuth);
            patch.panX = Math.round(((cam.target.x - st.cx) * rx + (cam.target.y - st.cz) * rz) / visible * 1000) / 1000;
        }
        this.setIconTuneLocal(key, patch);
    },

    clearIconStage(view) {
        if (!view) return;
        const locationView = view.app && view.app.location && view.app.location.view;
        for (const node of view.iconNodes || []) {
            try {
                if (locationView && typeof World3D !== 'undefined' && node && node.getTotalVertices) {
                    World3D.removeObject(locationView, node);
                } else if (node) {
                    node.dispose(false, false);
                }
            } catch (e) { /* already gone */ }
        }
        view.iconNodes = [];
        view.iconStage = null;
    },

    factionModel(view, faction, unitType, unitId, palette) {
        // The model of the unit itself, per the faction's smoly file; the old
        // per-type pair stays as the fallback. The army palette changes the
        // paint, so it is part of the cache key.
        const byUnit = this.FACTION_UNIT_MODELS[faction] && unitId
            ? this.FACTION_UNIT_MODELS[faction][unitId] : null;
        const pKey = this.paletteKey(palette);
        const specs = {
            'космодесант': { ground: ['Warhammer/Космодесантники/', 'SpaceMarine05.obj'], ship: ['Warhammer/Космодесантники/', '0E405721B5FD19190188F6C4C9EDBE696489835F_stormtalon_bolter.obj'] },
            'орки': { ground: ['Warhammer/Орки/', 'OrkBoyz02.obj'], ship: ['Warhammer/Орки/', 'OrkLanda.obj'] },
            'космодесант-хаоса': { ground: ['Warhammer/Хаос/', 'ChaosMarine.obj'] },
            'эльдары': { ground: ['Warhammer/Эльдары/', 'EldarWraithguard01.obj'], ship: ['Warhammer/Эльдары/', 'EldarFalcon02.obj'] },
            'темные-эльдары': { ground: ['Warhammer/Тёмные эльдары/', '06B4FC4DB30FB73D7ED273981FB315D4BCF14CA8_Wych3kabal1.obj'], ship: ['Warhammer/Тёмные эльдары/', '8D52815467AB422CB8E65D8EB87FA0C04340CEE9_DE_2.obj'] },
            'сестры-битвы': { ground: ['Warhammer/Сестры битвы/', '675403A6C99587F1EAC8A3726A43B440949B0AD5_BattleSister_model.obj'] },
            'адептус-механикус': { ground: ['Warhammer/Адептус механикус/', '3BE5D3DB99F0A3C584A3DA58B36C2CC406D931CE_AM_0.obj'] },
            'инквизиция': { ground: ['Warhammer/Инквизиция/', '2D71889AA08FB8BEDA139B52DFFF7D6A717C4146_HellblasterAssault.obj'] },
            'имперская-гвардия': { ground: ['Warhammer/Имперская гвардия/', 'httpcloud3steamusercontentcomugc26496097488230945447A6EE60C64DC360A66F170C11DA907C59DE3A1D.obj'], ship: ['Warhammer/Имперская гвардия/', 'httpswwwdropboxcomsid3nfm1xvj9s2q3Imperial20Battleshipobjdl1.obj'] },
            'некроны': { ground: ['Warhammer/Некроны/', 'httpsmymixtapemoeibzatkobj.obj'], ship: ['Warhammer/Некроны/', '4F00FB00519DBF071C1B86E18162B85CAA4622AD_necron ships long.obj'] },
            'тираниды': { ground: ['Warhammer/Тираниды/', 'httpcloud3steamusercontentcomugc84847428632403524DED796262D17635176C51507FDA4E5DB04604335.obj'], ship: ['Warhammer/Тираниды/', 'httpswwwdropboxcomsm74w1tnhkb63zobVoid20Fiend20Cruiserobjdl1.obj'] },
            'империя-тау': { ground: ['Warhammer/Тау/', 'httppastebincomrawphpi9HhMFJgb.obj'], ship: ['Warhammer/Тау/', 'httpsmymixtapemoecxnotmobj.obj'] },
        };
        const key = faction + ':' + unitType + ':' + (unitId || '') + ':' + pKey;
        if (!view.modelCache) view.modelCache = new Map();
        if (!view.modelLoads) view.modelLoads = new Map();
        if (view.modelCache.has(key)) return view.modelCache.get(key);
        if (view.modelLoads.has(key)) return null;
        if (typeof FSModelLoaders !== 'undefined') FSModelLoaders.register();
        const spec = byUnit || (specs[faction] && specs[faction][unitType]);
        const loader = typeof BABYLON !== 'undefined' && /** @type {any} */ (BABYLON.SceneLoader);
        if (!spec || !loader || !loader.ImportMeshAsync) { view.modelCache.set(key, null); return null; }
        // All imported meshes receive our faction material, so OBJ material files are
        // unnecessary (and several of the source models reference missing .mtl files).
        const imported = typeof BABYLON.ImportMeshAsync === 'function'
            ? BABYLON.ImportMeshAsync(spec[1], view.scene, { rootUrl: spec[0], pluginOptions: { obj: { skipMaterials: true } } })
            : loader.ImportMeshAsync('', spec[0], spec[1], view.scene);
        if (!imported || typeof imported.then !== 'function') { view.modelCache.set(key, null); return null; }
        const promise = imported.then(result => {
            const root = new BABYLON.TransformNode('fs-model-' + faction, view.scene);
            const parts = (result.meshes || []).filter(m => m && m.getTotalVertices && m.getTotalVertices() > 0);
            // The army palette: primary on the big body, secondary1 on the high
            // parts (helm, backpack, top of the hull), secondary2 on the rest.
            const pal = palette || {};
            const materials = [
                this.factionModelMaterial(view, faction, pal.primary),
                this.factionModelMaterial(view, faction, pal.secondary1 || this.shade(pal.primary || this.factionColor(faction), 45)),
                this.factionModelMaterial(view, faction, pal.secondary2 || this.shade(pal.primary || this.factionColor(faction), -35)),
            ];
            for (const mesh of parts) {
                mesh.parent = root;
                mesh.isPickable = false;
                mesh.computeWorldMatrix(true);
            }
            const partMats = parts.map(mesh => {
                const box = mesh.getBoundingInfo().boundingBox;
                const s = box.maximumWorld.subtract(box.minimumWorld);
                return { mesh, vol: s.x * s.y * s.z, cy: (box.minimumWorld.y + box.maximumWorld.y) * .5 };
            });
            const maxVol = Math.max(0, ...partMats.map(p => p.vol));
            const rest = partMats.filter(p => p.vol < maxVol * .25).sort((a, b) => b.cy - a.cy);
            const topCount = Math.max(1, Math.ceil(rest.length * .5));
            const topSet = new Set(rest.slice(0, topCount).map(p => p.mesh));
            for (const p of partMats) {
                p.mesh.material = p.vol >= maxVol * .25 ? materials[0] : (topSet.has(p.mesh) ? materials[1] : materials[2]);
            }
            let min = new BABYLON.Vector3(Infinity, Infinity, Infinity);
            let max = new BABYLON.Vector3(-Infinity, -Infinity, -Infinity);
            for (const mesh of parts) {
                const box = mesh.getBoundingInfo().boundingBox;
                min = BABYLON.Vector3.Minimize(min, box.minimumWorld);
                max = BABYLON.Vector3.Maximize(max, box.maximumWorld);
            }
            const size = max.subtract(min), largest = Math.max(size.x, size.y, size.z);
            if (!parts.length || !Number.isFinite(largest) || largest <= 0) throw new Error('OBJ не содержит видимой геометрии');
            const scale = (unitType === 'ship' ? 36 : 27) / largest;
            root.scaling.setAll(scale);
            root.position.set(-(min.x + max.x) * .5 * scale, -min.y * scale, -(min.z + max.z) * .5 * scale);
            root.setEnabled(false);
            // The uid tells a piece which model it was made from: a new one (the
            // cache was cleared, the paint changed) means the clones are stale.
            const model = { uid: view.modelSeq = (view.modelSeq || 0) + 1, root, parts, materials,
                partMats: parts.map(m => materials.indexOf(m.material)), size: size.scale(scale) };
            view.modelCache.set(key, model);
            view.modelLoads.delete(key);
            if (view.onModelReady) view.onModelReady();
            return model;
        }).catch(error => {
            console.warn('FSView: не удалось загрузить модель ' + faction + '/' + unitType + ': ' + ((error && error.message) || error));
            view.modelCache.set(key, null);
            view.modelLoads.delete(key);
            return null;
        });
        view.modelLoads.set(key, promise);
        return null;
    },

    // Kick off the load of every miniature of every playing faction (and of the
    // three structure models) the moment the board is drawn: a unit placed a
    // minute later finds its model already in the cache and appears as itself
    // at once, with no stand-in shape in between.
    preloadArmyModels(view, state) {
        if (!state || !Array.isArray(state.players)) return;
        for (const p of state.players) {
            const faction = typeof FS_CATALOG !== 'undefined' && FS_CATALOG ? FS_CATALOG.faction(p.faction) : null;
            if (!faction || !faction.units) continue;
            for (const def of faction.units) {
                this.factionModel(view, p.faction, def.type, def.id, p.palette);
            }
        }
        for (const type of Object.keys(this.STRUCTURE_MODELS)) this.structureModel(view, type);
    },

    placeFactionModel(holder, model, pos, scale, routed, yaw) {
        const k = scale || 1;
        if (routed) {
            holder.position.set(
                pos.x + (-model.root.position.y + model.size.y / 2) * k,
                pos.y + (model.root.position.x + model.size.x / 2) * k,
                pos.z + model.root.position.z * k,
            );
            holder.scaling.copyFrom(model.root.scaling);
            holder.scaling.scaleInPlace(k);
            holder.rotation.z = Math.PI / 2;
            return;
        }
        const ox = model.root.position.x * k;
        const oy = model.root.position.y * k;
        const oz = model.root.position.z * k;
        if (yaw) {
            const c = Math.cos(yaw), s = Math.sin(yaw);
            holder.position.set(pos.x + ox * c + oz * s, pos.y + oy, pos.z - ox * s + oz * c);
            holder.rotation.y = yaw;
        } else {
            holder.position.set(pos.x + ox, pos.y + oy, pos.z + oz);
        }
        holder.scaling.copyFrom(model.root.scaling);
        holder.scaling.scaleInPlace(k);
    },

    addFactionUnit(view, unit, pos, offset, color, unitType, scale, palette) {
        // unit.unit is the type id ('гвардейцы'), unit.id is just the uid —
        // the per-unit model table is keyed by the type id. The owner's army
        // palette decides which color each part of the miniature gets.
        const model = this.factionModel(view, unit.faction, unitType, unit.unit, palette);
        if (!model) return null;
        // No extra base disc or rim under the miniature: the model itself has
        // its own stand, and a black circle around it only gets in the way.
        const holder = new BABYLON.TransformNode('fs-unit-model-' + unit.id, view.scene);
        // The manual tune of the model: the scale rides the normalised size,
        // the base yaw stands the model on its corrected front even outside a
        // battle (where the facing below rewrites the rotation outright).
        const tune = this.tuneFor(unit.faction, unitType, unit.unit);
        const yaw = !unit.routed && tune.yaw ? tune.yaw * Math.PI / 180 : 0;
        this.placeFactionModel(holder, model, { x: pos.x + offset.x, y: pos.y, z: pos.z + offset.y }, scale * tune.scale, unit.routed, yaw);
        holder.metadata = { fs: 'unit', unit: unit.id, system: unit.system, pos: unit.area };
        for (let i = 0; i < model.parts.length; i++) {
            const source = model.parts[i];
            const clone = source.clone('fs-unit-part-' + unit.id + '-' + i, holder, false);
            if (!clone) continue;
            clone.material = model.materials[model.partMats[i]] || model.materials[0];
            clone.isPickable = true;
            clone.metadata = { fs: 'unit', unit: unit.id, system: unit.system, pos: unit.area };
            clone.setEnabled(true);
        }
        this.addMarker(view, holder, 'actor');
        return holder;
    },

    // The metrics of the board: where the tiles stand and where the middle is.
    measure(app, view, state) {
        const raw = sys => ({
            x: sys.col * this.TILE,
            y: sys.row * this.TILE,
        });
        const game = GamePhase.of(state);
        const board = game.is(GamePhase.SETUP) ? BoardSetup.of(state) : null;
        const pts = (board && board.active
            ? state.systems.concat(board.record.legalCells || []) : state.systems).map(raw);
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const p of pts) {
            minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x + this.TILE);
            minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y + this.TILE);
        }
        if (!pts.length) { view.metrics = null; view.metricsKey = ''; return; }
        const originX = app.location.width / 2;
        const originY = app.location.height / 2;
        view.metrics = {
            originX, originY,
            cx: originX + (minX + maxX - this.TILE) / 2,
            cy: originY + (minY + maxY - this.TILE) / 2,
            w: maxX - minX,
            h: maxY - minY,
        };
        // Where the board stands on the table: every piece is placed from it, so
        // a piece is kept only while this is the same (it moves while tiles are laid).
        view.metricsKey = [originX, originY, view.metrics.cx, view.metrics.cy, view.metrics.w, view.metrics.h].join(',');
    },

    // --- the miniatures ----------------------------------------------------------

    // Where an OBJ miniature stands: the same call builds it and moves it, so a
    // moved piece cannot differ from a new one. The pieces are picked by their
    // metadata — a unit that marched into another area says so.
    placeHolder(holder, model, pos, scale, routed, yaw, area) {
        holder.rotation.set(0, 0, 0);
        this.placeFactionModel(holder, model, pos, scale, routed, yaw);
        if (!area) return;
        for (const m of [holder].concat(holder.getChildMeshes ? holder.getChildMeshes(false) : [])) {
            if (m.metadata && m.metadata.fs === 'unit') m.metadata = Object.assign({}, m.metadata, area);
        }
    },

    // One unit of the board: a piece of its own. A miniature of an OBJ is KEPT
    // while only its place changes (a march, a new neighbour, a turn to the enemy):
    // it is moved. The stand-in shapes that show until the OBJ has loaded are
    // cheap and are made again.
    drawUnit(view, q) {
        const u = q.unit, def = q.def;
        // The turn the miniature finally stands at: to the enemy in a battle,
        // otherwise its own. A demoralised one lies and turns nowhere.
        const yaw = q.routed ? 0 : (q.turn != null ? q.turn : q.yaw);
        const model = def ? this.factionModel(view, u.faction, def.type, u.unit, q.palette) : null;
        const place = [q.x, q.y, q.z, q.routed ? 1 : 0, q.mScale, yaw, q.sysId, q.pos].join(',');
        const look = [u.id, u.unit, u.faction, def ? def.type : '', q.color, this.paletteKey(q.palette),
            q.reinforcement ? 1 : 0, view.matte ? 'matte' : ''].join('|');
        const spot = { x: q.x, y: q.y, z: q.z }, area = { system: q.sysId, pos: q.pos };
        // Until the OBJ of this unit has loaded there is NOTHING in its place:
        // no cone, no stand-in hull. The key carries the model uid, so the
        // moment the file arrives the piece is rebuilt as the real miniature.
        this.piece(view, 'unit:' + u.id, model ? look + '|M' + model.uid : look + '|W', rec => {
            if (!model) return;
            const holder = def && this.addFactionUnit(view, u, q.base, q.off, q.color, def.type, q.onWorld, q.palette);
            if (!holder) return;
            rec.holder = holder; rec.model = model;
            this.placeHolder(holder, model, spot, q.mScale, q.routed, yaw, area);
        }, model ? { sig: place, apply: rec => this.placeHolder(rec.holder, rec.model, spot, q.mScale, q.routed, yaw, area) } : undefined);
    },

    // The miniature of a structure; the caller keeps it as a piece (see `piece`).
    drawStructure(app, view, s, sys, ownerSeat, color, structModel, h) {
        const disc = this.discAt(app, sys, s.area, view.metrics);
        const diag = (this.PLANET_D / 2 + 15) * Math.SQRT1_2;   // past the rim, to the upper-left
        let sx = disc.x - diag;
        const sz = disc.z - diag;
        if (s.type === 'factory') sx -= 10;   // the factory stands a touch further left
        const tileH = h(sx, sz) + 6.5;   // the flat printed top of the tile
        // Until the OBJ of the structure has loaded there is NOTHING in its
        // place: no procedural boxes standing in for the miniature. The
        // piece key carries the model uid, so the real model appears as soon
        // as the file arrives.
        if (!structModel) return;
        const root = new BABYLON.TransformNode('fs-structure-' + s.id, view.scene);
        // 30% smaller than the landmark size the models normalise to —
        // the fort keeps its own extra notch below the rest.
        const scaleMul = s.type === 'bastion' ? 0.6 : 0.7;
        root.scaling.setAll(structModel.scale * scaleMul);
        root.position.set(sx + structModel.offset.x * scaleMul, tileH + structModel.offset.y * scaleMul, sz + structModel.offset.z * scaleMul);
        const meta = { fs: 'structure', structure: s.id, system: s.system, pos: s.area };
        root.metadata = meta;
        // The real tabletop model of the structure, in the owner's colour.
        const mat = view.material('struct-obj-' + s.type + '-' + ownerSeat, color);
        for (let i = 0; i < structModel.parts.length; i++) {
            const clone = structModel.parts[i].clone('fs-struct-part-' + s.id + '-' + i, root, false);
            if (!clone) continue;
            clone.material = mat;
            clone.isPickable = true;
            clone.metadata = meta;
            clone.setEnabled(true);
        }
        this.addMarker(view, root, 'actor');
    },

    // The token of an objective with its flag; the caller keeps it as a piece (see `piece`).
    drawObjective(app, view, o, sys, ownerColor, h, team) {
        const p = this.areaPos(app, sys, o.area, view.metrics);
        const root = new BABYLON.TransformNode('fs-objective-' + o.id, view.scene);
        root.position.set(p.x + 40, h(p.x, p.y) + 6.5, p.y + 40);
        const teamOwned = Number.isInteger(team);
        // Coalition tokens are the team's pieces: every one uses the same
        // canonical team paint and symbol, regardless of its faction metadata.
        // Outside the Coalition the printed faction flag is unchanged.
        const color = teamOwned ? this.teamObjectiveColor(team) : (this.factionColor(o.faction) || ownerColor || '#e3b64f');
        const identity = teamOwned ? 'team-' + team : 'faction-' + o.faction;
        const gold = view.material('objective-bronze', '#b88a43');
        const base = view.material('objective-base-' + identity + '-' + color, color);
        const gem = view.material('objective-' + identity + '-' + color, color);
        const plinth = BABYLON.MeshBuilder.CreateCylinder('fs-objective-plinth-' + o.id, { diameter: 17, height: 3, tessellation: 12 }, view.scene);
        plinth.parent = root; plinth.position.y = 1.5; plinth.material = base;
        const medallion = BABYLON.MeshBuilder.CreateCylinder('fs-objective-face-' + o.id, { diameter: 13, height: 1.5, tessellation: 12 }, view.scene);
        medallion.parent = root; medallion.position.y = 3.4; medallion.material = gem;
        const crest = BABYLON.MeshBuilder.CreatePolyhedron('fs-objective-crest-' + o.id, { type: 1, size: 4 }, view.scene);
        crest.parent = root; crest.position.y = 5.3; crest.material = gold; crest.isPickable = false;
        // The flag stands on the token — one piece, moved and collected as one.
        const flag = new BABYLON.TransformNode('fs-objective-flag-' + o.id, view.scene);
        flag.parent = root;
        flag.position.y = 8.2;
        const pole = BABYLON.MeshBuilder.CreateCylinder('fs-objective-flagpole-' + o.id,
            { diameter: .9, height: 12, tessellation: 8 }, view.scene);
        pole.parent = flag; pole.position.y = 6; pole.material = view.material('flag-pole', '#8a94a0');
        const cloth = BABYLON.MeshBuilder.CreatePlane('fs-objective-flagcloth-' + o.id,
            { width: 10, height: 5.6, sideOrientation: BABYLON.Mesh.DOUBLESIDE }, view.scene);
        cloth.parent = flag; cloth.position.set(5.1, 10.4, 0);
        cloth.material = teamOwned
            ? this.teamObjectiveFlagMaterial(view, team, color)
            : this.factionFlagMaterial(view, o.faction, color);
        pole.isPickable = false; cloth.isPickable = false;
        const meta = { fs: 'area', system: o.system, pos: o.area };
        root.metadata = meta; plinth.metadata = meta; medallion.metadata = meta; crest.metadata = meta;
        this.addMarker(view, root, 'prop');
    },

    // The pile of order tokens of one system; the caller keeps it as a piece (see `piece`).
    drawOrderTokens(app, view, state, sys, h) {
        const p = this.tilePos(app, sys, view.metrics);
        const base = h(p.x, p.y) + 8 + this.MARKER_Y;
        sys.tokens.forEach((tok, i) => {
            const owner = state.players.find(p2 => p2.seat === tok.seat);
            const faction = owner ? owner.faction : '';
            // In the coalition the token is the team's: the team's colour on
            // the body and the team's symbol on the closed face, never the
            // colour or the crest of whichever player laid it.
            const teams = Teams.of(state);
            const team = teams.coalition ? teams.teamOf(tok.seat) : null;
            const identity = Number.isInteger(team)
                ? this.teamOrderTexture(view, team, this.teamObjectiveColor(team)) : null;
            const color = identity ? this.teamObjectiveColor(team) : ((owner && owner.color) || this.factionColor(faction));
            const root = new BABYLON.TransformNode('fs-tok-' + sys.id + '-' + i, view.scene);
            // The pile grows upwards: every new token lies on the one below.
            root.position.set(p.x, base + i * 7.4, p.y);
            root.rotation.y = i * 0.35;
            const body = BABYLON.MeshBuilder.CreateCylinder('fs-tok-body-' + sys.id + '-' + i, {
                diameter: 30, height: 6, tessellation: 6,
            }, view.scene);
            body.parent = root;
            // The order token does not light up: its flat colour and the
            // faction crest on its face carry the seat and the army.
            body.material = view.material('tok-body-' + color, color);
            // The face of the token: while the order is closed the whole table
            // sees the faction of the owner and nothing else. The sign of the
            // order appears only when the player turns the token over.
            const faceName = tok.faceUp ? 'order' : 'faction';
            const top = BABYLON.MeshBuilder.CreateDisc('fs-tok-top-' + sys.id + '-' + i, {
                radius: 13.4, tessellation: 24,
            }, view.scene);
            top.parent = root;
            top.rotation.x = Math.PI / 2;
            top.position.y = 3.15;
            const topMat = view.material('tok-face-' + faceName + '-' + tok.order + '-' + color, color);
            topMat.diffuseTexture = tok.faceUp
                ? this.orderTexture(view, tok.order)
                : (identity || this.factionTexture(view, faction));
            topMat.opacityTexture = topMat.diffuseTexture;
            topMat.useAlphaFromDiffuseTexture = true;
            topMat.backFaceCulling = false;
            top.material = topMat;
            // The side that lies on the table carries the other mark.
            const bottom = BABYLON.MeshBuilder.CreateDisc('fs-tok-bottom-' + sys.id + '-' + i, {
                radius: 13.4, tessellation: 24,
            }, view.scene);
            bottom.parent = root;
            bottom.rotation.x = -Math.PI / 2;
            bottom.position.y = -3.15;
            // One material per order: the texture is set on it below, so a shared one
            // would show the order of whichever token was drawn last.
            const low = view.material('tok-under-' + faceName + '-' + faction + '-' + tok.order + '-face', color);
            low.diffuseTexture = tok.faceUp
                ? (identity || this.factionTexture(view, faction))
                : this.orderTexture(view, tok.order);
            low.opacityTexture = low.diffuseTexture;
            low.useAlphaFromDiffuseTexture = true;
            low.backFaceCulling = false;
            bottom.material = low;
            // The token is a mouse target: clicking it opens its order.
            const meta = { fs: 'order', system: sys.id, seat: tok.seat, order: tok.order };
            root.metadata = meta;
            for (const mesh of [body, top, bottom]) { mesh.isPickable = true; mesh.metadata = meta; }
            this.addMarker(view, root, 'actor');
        });
    },

    // One warp storm; the caller keeps it as a piece (see `piece`).
    drawStorm(view, storm, pos, h) {
        const horizontal = pos.horizontal;
        const root = new BABYLON.TransformNode('fs-storm-' + storm.id, view.scene);
        root.position.set(pos.x, h(pos.x, pos.y) + 6.5, pos.y);
        const moved = storm.moved === true;
        const selected = view.stormPending === storm.id;
        const meta = { fs: 'storm', storm: storm.id, edge: pos.edge, key: pos.key,
            tiles: pos.tiles, system: storm.system, side: storm.side };
        root.metadata = meta;
        const barrier = BABYLON.MeshBuilder.CreateBox('fs-storm-barrier-' + storm.id, {
            width: horizontal ? this.TILE - 20 : 6,
            depth: horizontal ? 6 : this.TILE - 20,
            height: 4,
        }, view.scene);
        barrier.parent = root; barrier.position.y = 2;
        // A storm that already moved this phase is duller; the chosen one glows green.
        barrier.material = selected
            ? view.material('storm-barrier-sel', '#35d07f', { emissive: true, alpha: 0.95 })
            : moved
                ? view.material('storm-barrier-moved', '#463c50', {})
                : view.material('storm-barrier', '#8b376f', { emissive: true });
        // The barrier is the mouse target: a click on it selects the storm.
        barrier.isPickable = true;
        barrier.metadata = meta;
        this.addMarker(view, root, 'prop');
    },

    // One green ghost of a storm; the caller keeps it as a piece (see `piece`).
    drawStormGhost(view, ghost, pos, h) {
        const horizontal = pos.horizontal;
        const root = new BABYLON.TransformNode('fs-storm-ghost-' + ghost.storm + '-' + ghost.dir, view.scene);
        root.position.set(pos.x, h(pos.x, pos.y) + 6.5, pos.y);
        root.metadata = { fs: 'storm-ghost', storm: ghost.storm, dir: ghost.dir,
            edge: pos.edge, key: pos.key, tiles: pos.tiles,
            system: ghost.system, side: ghost.side };
        const barrier = BABYLON.MeshBuilder.CreateBox('fs-storm-ghost-barrier-' + ghost.storm + '-' + ghost.dir, {
            width: horizontal ? this.TILE - 20 : 6,
            depth: horizontal ? 6 : this.TILE - 20,
            height: 5,
        }, view.scene);
        barrier.parent = root; barrier.position.y = 2.5;
        barrier.material = view.material('storm-ghost', '#35d07f', { emissive: true, alpha: 0.45 });
        barrier.isPickable = true;
        barrier.metadata = root.metadata;
        this.addMarker(view, root, 'prop');
    },

    // One free border of the map-composition phase: the exact place the storm
    // would occupy. A click selects it; «Подтвердить» commits it — the same
    // click-then-confirm model the movement phase uses.
    drawSetupStormSlot(view, slot, pos, h) {
        const horizontal = pos.horizontal;
        const selected = view.setupStormPending === slot.key;
        const root = new BABYLON.TransformNode('fs-setup-storm-' + slot.key, view.scene);
        root.position.set(pos.x, h(pos.x, pos.y) + 6.5, pos.y);
        const meta = { fs: 'setup-storm-slot', key: slot.key, edge: pos.edge, tiles: pos.tiles,
            system: slot.system, side: slot.side };
        root.metadata = meta;
        const barrier = BABYLON.MeshBuilder.CreateBox('fs-setup-storm-barrier-' + slot.key, {
            width: horizontal ? this.TILE - 54 : 7,
            depth: horizontal ? 7 : this.TILE - 54,
            height: 4,
        }, view.scene);
        barrier.parent = root; barrier.position.y = 2;
        barrier.material = selected
            ? view.material('setup-storm-slot-sel', '#35d07f', { emissive: true, alpha: 0.92 })
            : view.material('setup-storm-slot', '#7fc7b0', { emissive: true, alpha: 0.3 });
        barrier.isPickable = true;
        barrier.metadata = meta;
        this.addMarker(view, root, 'prop');
    },

    // The whole board from the state.
    update(app, view, state) {
        // A team game is drawn matte: the miniatures and the structures do not
        // glow. The flags and the order tokens no longer glow at all — their
        // colour and blazon carry the identity.
        view.matte = Teams.of(state).active;
        this.measure(app, view, state);
        // Reconcile before enabling slots: a rolled-back tile must not cover one.
        this.syncTiles(view, state);
        // The tiles.
        for (const sys of state.systems) {
            const rec = this.ensureTile(app, view, sys);
            const key = sys.areas.map(a => {
                const world = a.world ? a.world.name + a.world.materiel + a.world.capacity + a.world.assets.join('') : '-';
                return world + '@' + this.areaOccupants(state, sys.id, a.pos).join(',');
            }).join('|');
            if (rec.drawn !== key) {
                rec.drawn = key;
                this.drawTile(view, sys, rec, state);
            }
        }
        this.updateSetupSlots(app, view, state);
        this.updatePlanets(app, view, state);
        // The markers: what the last state drew and this one does not change stays
        // as it is (see `piece`); only the rest is built again.
        this.beginMarkers(view);
        const h = (x, y) => app.location.terrain.heightAt(x, y);
        // The units.
        this.preloadArmyModels(view, state);
        const byArea = new Map();
        for (const u of state.units) {
            const key = u.system + ':' + u.area;
            if (!byArea.has(key)) byArea.set(key, []);
            byArea.get(key).push(u);
        }
        for (const [key, list] of byArea) {
            const [sysId, pos] = key.split(':');
            const sys = Board.of(state).system(sysId);
            if (!sys) continue;
            const area = sys.areas.find(a => a.pos === pos);
            const world = !!(area && area.world);
            // A world is a round table-piece: the troops stand on it. In the void
            // they hover over the sector itself.
            const disc = world ? this.discAt(app, sys, pos, view.metrics) : null;
            const hasStructure = world && state.structures.some(st => st.system === sysId && st.area === pos);
            const ground = list.filter(u => { const d = FS_RULES.unitOf(state, u); return !d || d.type !== 'ship'; });
            const onWorld = world ? FSView.ON_WORLD : 1;
            const placed = [];
            list.forEach(u => {
                const owner = state.players.find(p2 => p2.seat === u.seat);
                const reinforcement = !!u.reinforcementCombat;
                const color = reinforcement ? '#f4f1e8' : ((owner && owner.color) || this.factionColor(owner ? owner.faction : ''));
                const palette = reinforcement ? { primary: color, secondary1: color, secondary2: color } : (owner && owner.palette);
                const def = FS_RULES.unitOf(state, u);
                const isShip = !!(def && def.type === 'ship');
                const p = this.areaPos(app, sys, pos, view.metrics);
                let base, off;
                if (world && !isShip) {
                    const index = ground.indexOf(u);
                    off = this.discSpread(ground.length, index, hasStructure);
                    base = { x: disc.x, y: disc.y, z: disc.z };
                } else {
                    off = this.spread(list.length, list.indexOf(u));
                    base = { x: p.x, y: h(p.x, p.y) + 4 + this.MARKER_Y, z: p.y };
                }
                if (view.unitPositions) view.unitPositions.set(u.id, { x: base.x + off.x, y: base.y, z: base.z + off.y });
                const tune = this.tuneFor(owner ? owner.faction : '', def && def.type, u.unit);
                placed.push({ unit: u, def, color, palette, reinforcement, isShip, base, off, onWorld, sysId, pos,
                    x: base.x + off.x, y: base.y, z: base.z + off.y, seat: u.seat,
                    routed: !!u.routed, yaw: tune.yaw * Math.PI / 180, scl: tune.scale,
                    mScale: onWorld * tune.scale, turn: null });
            });
            // During a battle every miniature turns to face the enemy: the front
            // of the model (the gun) is its +Z, so rotation.y = atan2(dx, dz).
            const co = state.combat;
            if (co && co.system === sysId && co.pos === pos) {
                for (const side of ['attacker', 'defender']) {
                    // The whole side faces the foe: the allies of a team stand together.
                    const mine = CombatSides.seatsOf(co, side);
                    const foeSeats = CombatSides.seatsOf(co, CombatSides.foe(side));
                    const foes = placed.filter(q => foeSeats.includes(q.seat));
                    if (!foes.length) continue;
                    const fx = foes.reduce((a, q) => a + q.x, 0) / foes.length;
                    const fz = foes.reduce((a, q) => a + q.z, 0) / foes.length;
                    for (const q of placed) {
                        if (!mine.includes(q.seat) || q.routed) continue;
                        // The manual correction of the model's front rides on
                        // top of the facing turn: a wrong-side OBJ is fixed in
                        // the lobby tuner, and the fix shows up exactly here.
                        q.turn = Math.atan2(fx - q.x, fz - q.z) + (q.yaw || 0);
                    }
                }
            }
            for (const q of placed) this.drawUnit(view, q);
        }
        // Structures are small, quiet tabletop miniatures standing at the
        // upper-left shoulder of the world they stand on — off the planet's rim,
        // on the printed tile, never on the planet's face, and without glow.
        for (const s of state.structures) {
            const sys = Board.of(state).system(s.system);
            if (!sys) continue;
            const ownerSeat = Teams.of(state).structureOwnerSeat(s);
            const owner = state.players.find(p2 => p2.seat === ownerSeat);
            const color = (owner && owner.palette && owner.palette.primary) || (owner && owner.color) || this.factionColor(owner ? owner.faction : '');
            const structModel = this.structureModel(view, s.type);
            this.piece(view, 'structure:' + s.id,
                [s.id, s.type, Teams.of(state).structureTeam(s), ownerSeat, s.system, s.area, color,
                    structModel ? structModel.uid : 0, view.metricsKey].join('|'),
                () => this.drawStructure(app, view, s, sys, ownerSeat, color, structModel, h));
        }
        // The objective tokens.
        const teams = Teams.of(state);
        for (const o of state.objectives) {
            if (o.taken) continue;                  // the token is already in the play area
            const sys = Board.of(state).system(o.system);
            if (!sys) continue;
            const team = teams.coalition ? teams.objectiveTeam(o) : null;
            const owner = FS_RULES.objectiveOwner(state, o);
            const ownerColor = Number.isInteger(team)
                ? this.teamObjectiveColor(team)
                : (owner && owner.color) || this.factionColor(o.faction) || '#e3b64f';
            // In a Coalition the faction remains private rule metadata (for cards
            // naming a faction); it cannot change a team's visible token identity.
            const identity = Number.isInteger(team) ? 'team-' + team : 'faction-' + o.faction;
            this.piece(view, 'objective:' + o.id, [o.id, o.system, o.area, identity, ownerColor, view.metricsKey, view.matte ? 'matte' : ''].join('|'),
                () => this.drawObjective(app, view, o, sys, ownerColor, h, team));
        }
        // The order tokens in the hexes of the tiles: a hex of the colour of the
        // owner, the mark of the order on the top face and the mark of the faction
        // on the bottom one. The tokens of one system lie on top of each other.
        for (const sys of state.systems) {
            if (!sys.tokens.length) continue;
            const marks = sys.tokens.map(tok => {
                const owner = state.players.find(p2 => p2.seat === tok.seat);
                return [tok.seat, tok.order, !!tok.faceUp, owner ? owner.faction : '', (owner && owner.color) || ''];
            });
            this.piece(view, 'tokens:' + sys.id, JSON.stringify([view.metricsKey, view.matte ? 'matte' : '', marks]),
                () => this.drawOrderTokens(app, view, state, sys, h));
        }
        // Warp storms are barriers on the canonical edge BETWEEN two tiles.
        // The shared WarpStormField computes that position; no tile centre is
        // ever offset by a magic half-tile here.
        for (const storm of state.storms) {
            const pos = FS_WARP_STORMS.position(state, storm, view.metrics, this.TILE);
            if (!pos) continue;
            // A storm that already moved this phase is duller; the chosen one glows green.
            this.piece(view, 'storm:' + storm.id,
                JSON.stringify([storm.id, pos, storm.moved === true, view.stormPending === storm.id, storm.system, storm.side]),
                () => this.drawStorm(view, storm, pos, h));
        }
        // The free borders of the map-composition phase: every place a storm
        // may still be put, picked directly on the board.
        for (const slot of view.setupStormSlots || []) {
            const pos = FS_WARP_STORMS.position(state, slot, view.metrics, this.TILE);
            if (!pos) continue;
            this.piece(view, 'setup-storm:' + slot.key,
                JSON.stringify([slot, pos, view.setupStormPending === slot.key]),
                () => this.drawSetupStormSlot(view, slot, pos, h));
        }
        // The green ghosts: where the chosen storm may go right now.
        for (const ghost of view.stormGhosts || []) {
            const pos = FS_WARP_STORMS.position(state, ghost, view.metrics, this.TILE);
            if (!pos) continue;
            this.piece(view, 'ghost:' + ghost.storm + ':' + ghost.dir, JSON.stringify([ghost, pos]),
                () => this.drawStormGhost(view, ghost, pos, h));
        }
        this.drawCombat(app, view, state);
        // What the state no longer has leaves the table.
        this.endMarkers(view);
    },

    // --- the fight on the board ----------------------------------------------
    //
    // A battle is not a separate table: it happens right where the armies
    // stand, in the contested sector of the board, on the same 3D plane as the
    // whole game. The dice fly in from over the map and land on the ground of
    // the sector next to the fighters; the cubes of the played cards lie in
    // front of them. The cards themselves are not in the world — the hand is
    // the bar at the bottom of the screen, the played cards are in the panel.
    drawCombat(app, view, state) {
        const c = state.combat;
        if (!view.flights) view.flights = new Map();
        if (!view.combatSeen) view.combatSeen = new Set();
        if (!view.reinforceAnchors) view.reinforceAnchors = [];
        view.reinforceAnchors.length = 0;
        view.unitChips = view.unitChips || [];
        view.unitChips.length = 0;
        if (!c) { view.combatSeen.clear(); view.flights.clear(); this.drawUnitChips(app, view, state); return; }
        const field = BattleField.of(c);
        const sys = Board.of(state).system(field.system);
        if (!sys) return;
        const area = sys.areas.find(a => a.pos === field.pos);
        if (!area) return;
        const C = this.COMBAT;
        const tile = this.tilePos(app, sys, view.metrics);
        const ap = this.areaPos(app, sys, field.pos, view.metrics);
        const disc = area.world ? this.discAt(app, sys, field.pos, view.metrics) : null;
        // The contested sector: its centre and the ground of the battle. On a
        // world the middle of the sector is the planet itself — the pieces on
        // it stand higher, exactly as the miniatures do.
        const ax = ap.x, az = ap.y;
        const tileTop = app.location.terrain.heightAt(tile.x, tile.y) + 6.5;
        const groundY = (x, z) => tileTop + (disc && Math.hypot(x - disc.x, z - disc.z) < this.PLANET_D / 2 ? this.PLANET_H : 0);
        // Половина стороны области: ровно то же расстояние, на котором стоят
        // миры (areaPos). Раньше здесь было вдвое меньше, и кубики боя жались к
        // центру области.
        const d = this.TILE * this.AREA;
        for (const side of [{ id: 'attacker', seat: CombatSides.seatOf(c, 'attacker') },
            { id: 'defender', seat: CombatSides.seatOf(c, 'defender') }]) {
            const sign = side.id === 'attacker' ? 1 : -1;
            // The direction from the centre of the sector to the centroid of the
            // side's fighters: the dice and the cubes of a side lie on its own
            // side of the battlefield, next to its miniatures — never across.
            const ups = state.units
                .filter(u => field.holds(u) && u.seat === side.seat)
                .map(u => view.unitPositions && view.unitPositions.get(u.id))
                .filter(Boolean);
            let dir = { x: 0, z: sign };
            let cd = 0;   // how far the troops' centroid stands from the centre
            if (ups.length) {
                let mx = 0, mz = 0;
                for (const p of ups) { mx += p.x; mz += p.z; }
                const dx = mx / ups.length - ax, dz = mz / ups.length - az;
                const len = Math.hypot(dx, dz);
                if (len > 2) dir = { x: dx / len, z: dz / len };
                cd = len;
            }
            // On a world the dice lie on the table ring just OUTSIDE the planet,
            // clear of the miniatures that stand on it; in the void they start
            // beyond the troops' centroid. Extra rows never clamp into one heap.
            const base = disc ? this.PLANET_D / 2 + 8 : (ups.length ? Math.min(cd + 26, d - 10) : d - 10);
            // A point at `dist` from the centre along the side's direction, shifted
            // `along` across it (the rows run perpendicular to the direction),
            // clamped back into the tile.
            const rowPos = (dist, along) => ({
                x: Math.max(ax - (d + 2), Math.min(ax + (d + 2), ax + dir.x * dist - dir.z * along)),
                z: Math.max(az - (d + 2), Math.min(az + (d + 2), az + dir.z * dist + dir.x * along)),
            });
            // The dice of the side land on the ground of the sector, in rows at
            // the edge on the side of its own troops.
            const turn = CombatTurn.of(c);
            const dice = turn.dice(side.id);
            // A spent die lies on the ground, spent where it fell: it is
            // marked spent and stays; the living dice keep their places.
            const diceLive = dice.map((face, i) => ({ face, i })).filter(x => x.face !== null && x.face !== undefined);
            // Spacing by the die's diagonal, not its edge: a turned die must
            // not cut into its neighbour. On a world ALL dice of the side lie
            // in one arc on the table ring OUTSIDE the planet (around the
            // planet's centre, so even the 8th die keeps its own place); in
            // the void they stand in rows of four marching inwards.
            diceLive.forEach(({ face, i }) => {
                let pt;
                if (disc) {
                    const ang = Math.max(C.die * 1.45, C.die * Math.SQRT2 * 1.03) / base;
                    const a0 = Math.atan2(dir.z, dir.x);
                    const a = a0 + (i - (dice.length - 1) / 2) * ang;
                    pt = { x: disc.x + base * Math.cos(a), z: disc.z + base * Math.sin(a) };
                } else {
                    const row = Math.floor(i / 4);
                    const inRow = i % 4;
                    const nRow = Math.min(4, dice.length - row * 4);
                    const dist = Math.max(10, base - row * C.die * 1.75);
                    pt = rowPos(dist, (inRow - (nRow - 1) / 2) * C.die * 1.7);
                }
                const rest = { x: pt.x, y: groundY(pt.x, pt.z) + C.die / 2, z: pt.z };
                if (view.diePositions) view.diePositions.set(side.id + ':' + i, { x: rest.x, y: rest.y, z: rest.z });
                // A die is kept while its round, its face and its place on the table are
                // the same: its flight goes on in the same node.
                this.piece(view, 'die:' + side.id + ':' + i,
                    JSON.stringify([turn.round, face, field.system, field.pos, rest.x, rest.y, rest.z]), () => {
                    const node = new BABYLON.TransformNode('fs-die-' + side.id + '-' + i, view.scene);
                    node.position.set(rest.x, rest.y, rest.z);
                    node.rotation.y = (i * 1.7) % (Math.PI / 2);
                    node.metadata = { fs: 'die', system: field.system, pos: field.pos, side: side.id, face, index: i };
                    const cube = BABYLON.MeshBuilder.CreateBox('fs-die-body-' + side.id + '-' + i, { size: C.die }, view.scene);
                    cube.parent = node;
                    cube.material = view.material('die-body-' + (face || 'blank'), fsDieColor(face));
                    const faceMesh = BABYLON.MeshBuilder.CreateDisc('fs-die-face-' + side.id + '-' + i, {
                        radius: C.die * 0.48, tessellation: 18,
                    }, view.scene);
                    faceMesh.parent = node;
                    faceMesh.rotation.x = Math.PI / 2;
                    faceMesh.position.y = C.die / 2 + 0.06;
                    const mat = view.material('die-face-' + (face || 'blank'), '#f4ecd9');
                    mat.diffuseTexture = this.dieTexture(view, face || 'blank');
                    mat.opacityTexture = mat.diffuseTexture;
                    mat.useAlphaFromDiffuseTexture = true;
                    mat.backFaceCulling = false;
                    faceMesh.material = mat;
                    for (const mesh of [cube, faceMesh]) {
                        mesh.isPickable = true;
                        mesh.metadata = node.metadata;
                    }
                    this.addMarker(view, node, 'actor');
                    const key = 'die:' + turn.round + ':' + side.id + ':' + i + ':' + (face || 'blank');
                    if (!view.combatSeen.has(key)) {
                        view.combatSeen.add(key);
                        // The die lands where it was put: the flight takes it there
                        // from over the map.
                        this.throwDie(view, node, key, i, side.id, rest);
                    } else {
                        const f = view.flights.get(key);
                        if (f) {
                            f.node = node;
                            // The row may have shifted since the throw (a die was added):
                            // the flight lands where the die stands now, not where it stood.
                            f.to = rest;
                            if (!f.done) this.placeFlight(node, f);
                            else node.position.set(rest.x, rest.y, rest.z);
                        }
                    }
                });
            });
            // The cubes of the side: the attack and defence tokens of its cards
            // and the reinforcement tokens it spent — on the ground in front.
            const tokens = CombatCubes.of(c).values(side.id);
            const cubes = [];
            for (let i = 0; i < (tokens.att || 0); i++) cubes.push('cube.att');
            for (let i = 0; i < (tokens.def || 0); i++) cubes.push('cube.def');
            cubes.forEach((icon, i) => {
                const row = Math.floor(i / 8);
                const inRow = i % 8;
                const nRow = Math.min(8, cubes.length - row * 8);
                const pt = rowPos(disc ? base - 13 : Math.max(6, base - 16 - row * 10.5), (inRow - (nRow - 1) / 2) * 12.5);
                this.piece(view, 'cube:' + side.id + ':' + i,
                    JSON.stringify([icon, pt.x, pt.z, groundY(pt.x, pt.z), field.system, field.pos]), () => {
                    const node = new BABYLON.TransformNode('fs-ctok-' + side.id + '-' + i, view.scene);
                    node.position.set(pt.x, groundY(pt.x, pt.z) + 1.4, pt.z);
                    node.metadata = { fs: 'token', system: field.system, pos: field.pos, side: side.id };
                    // The one-round attack/defence tokens are tokens, not cubes:
                    // flat discs with the bolter/shield blazon, exactly like the
                    // reinforcement tokens.
                    const isAtt = icon.indexOf('att') >= 0;
                    const body = BABYLON.MeshBuilder.CreateCylinder('fs-ctok-body-' + side.id + '-' + i,
                        { diameter: 10, height: 2.8, tessellation: 24 }, view.scene);
                    body.parent = node;
                    body.material = view.material('ctok-' + icon, isAtt ? '#c85a3f' : '#4173ba', { emissive: true });
                    const face = BABYLON.MeshBuilder.CreateDisc('fs-ctok-face-' + side.id + '-' + i,
                        { radius: 4.4, tessellation: 24 }, view.scene);
                    face.parent = node;
                    face.rotation.x = Math.PI / 2;
                    face.position.y = 1.45;
                    const fmat = view.material('ctok-face-' + icon, '#f4ecd9');
                    fmat.diffuseTexture = this.iconTexture(view, icon.replace('cube.', 'token.'), '#f4ecd9');
                    fmat.opacityTexture = fmat.diffuseTexture;
                    fmat.useAlphaFromDiffuseTexture = true;
                    fmat.backFaceCulling = false;
                    face.material = fmat;
                    body.isPickable = true;
                    body.metadata = node.metadata;
                    this.addMarker(view, node, 'prop');
                });
            });
            // A reinforcement token IS the faction's CL0 unit (the rules,
            // "Reinforcement Tokens"): its own miniature, painted fully white.
            // Until the OBJ loads (or if it fails) a flat white disc stands in.
            const tokenState = CombatTokens.of(c);
            const reinforce = Number(tokenState.used(side.id));
            const flipped = typeof FS_RULES !== 'undefined' ? FS_RULES.reinforceFlipped(state, side.id) : [];
            const live = [];
            for (let i = 0; i < reinforce; i++) if (tokenState.alive(side.id, i)) live.push(i);
            const sidePlayer = state.players[side.seat] || {};
            const reinDef = typeof FS_RULES !== 'undefined'
                ? FS_RULES.reinforceUnitDef(sidePlayer.faction, area.world ? 'ground' : 'ship') : null;
            const reinModel = reinDef
                ? this.factionModel(view, sidePlayer.faction, reinDef.type, reinDef.id, null) : null;
            const reinTune = reinDef
                ? this.tuneFor(sidePlayer.faction, reinDef.type, reinDef.id) : { yaw: 0, scale: 1 };
            const foeSeat = CombatSides.seatOf(c, side.id === 'attacker' ? 'defender' : 'attacker');
            const foeUps = state.units
                .filter(u => field.holds(u) && u.seat === foeSeat)
                .map(u => view.unitPositions && view.unitPositions.get(u.id))
                .filter(Boolean);
            const foeCenter = foeUps.length
                ? { x: foeUps.reduce((sx, p) => sx + p.x, 0) / foeUps.length, z: foeUps.reduce((sz, p) => sz + p.z, 0) / foeUps.length }
                : null;
            const whiteMat = view.material('rein-white', '#f4f1e8');
            // The reinforcement stands WITH the fighters — on the same ring the
            // miniatures occupy, in the gaps between them, never down among
            // the dice or the tokens.
            const reinPositions = [];
            {
                const ringR = disc ? this.PLANET_D * 0.31 : 34;
                const centroid = ups.length
                    ? { x: ups.reduce((sx, p) => sx + p.x, 0) / ups.length, z: ups.reduce((sx, p) => sx + p.z, 0) / ups.length }
                    : (disc ? { x: disc.x, z: disc.z } : ap);
                const angles = ups.map(p => Math.atan2(p.z - centroid.z, p.x - centroid.x)).sort((a, b) => a - b);
                if (angles.length) {
                    const gaps = [];
                    for (let ai = 0; ai < angles.length; ai++) {
                        const a = angles[ai], b = ai + 1 < angles.length ? angles[ai + 1] : angles[0] + Math.PI * 2;
                        gaps.push({ mid: (a + b) / 2, width: b - a });
                    }
                    gaps.sort((a, b) => b.width - a.width);
                    for (let i = 0; i < live.length; i++) {
                        const g = gaps[i % gaps.length];
                        const ang = g.mid + Math.floor(i / gaps.length) * 0.38;
                        reinPositions.push({ x: centroid.x + Math.cos(ang) * ringR, z: centroid.z + Math.sin(ang) * ringR });
                    }
                } else {
                    const step = Math.PI * 2 / Math.max(1, live.length);
                    for (let i = 0; i < live.length; i++) {
                        const ang = -Math.PI / 2 + i * step;
                        reinPositions.push({ x: centroid.x + Math.cos(ang) * ringR, z: centroid.z + Math.sin(ang) * ringR });
                    }
                }
            }
            for (let k = 0; k < live.length; k++) {
                const i = live[k];
                const pt = reinPositions[k];
                const isRouted = flipped.indexOf(i) >= 0;
                // The CL0 miniature, every part plain white; a routed token
                // lies flipped on its side, inert.
                const reinScale = (area.world ? this.ON_WORLD : 1) * reinTune.scale;
                const baseYaw = reinTune.yaw * Math.PI / 180;
                const reinYaw = isRouted ? 0 : (foeCenter ? Math.atan2(foeCenter.x - pt.x, foeCenter.z - pt.z) + baseYaw : baseYaw);
                const spot = { x: pt.x, y: groundY(pt.x, pt.z), z: pt.z };
                view.reinforceAnchors.push({ side: side.id, index: i, routed: isRouted, x: pt.x, y: groundY(pt.x, pt.z), z: pt.z });
                const place = [spot.x, spot.y, spot.z, isRouted ? 1 : 0, reinScale, reinYaw].join(',');
                const look = [side.id, i, field.system, field.pos, sidePlayer.faction].join('|');
                // An OBJ token is kept while it only changes its place. Until the
                // model of the reinforcement has loaded there is NOTHING in its
                // place — no stand-in disc; the key carries the model uid, so
                // the white miniature appears the moment the file arrives.
                this.piece(view, 'rein:' + side.id + ':' + i, reinModel ? look + '|M' + reinModel.uid : look + '|W', rec => {
                    if (!reinModel) return;
                    const node = new BABYLON.TransformNode('fs-rein-' + side.id + '-' + i, view.scene);
                    node.position.set(pt.x, groundY(pt.x, pt.z) + 1.4, pt.z);
                    // The id is what the damage command names; the white miniature
                    // on the board is therefore pickable like any other unit.
                    node.metadata = { fs: 'token', system: field.system, pos: field.pos, side: side.id,
                        reinforce: true, index: i, reinforceId: 'reinforce-' + side.id + '-' + i };
                    rec.holder = node; rec.model = reinModel;
                    this.placeHolder(node, reinModel, spot, reinScale, isRouted, reinYaw);
                    for (let p = 0; p < reinModel.parts.length; p++) {
                        const clone = reinModel.parts[p].clone('fs-rein-part-' + side.id + '-' + i + '-' + p, node, false);
                        if (!clone) continue;
                        clone.material = whiteMat;
                        clone.isPickable = true;
                        clone.metadata = node.metadata;
                        clone.setEnabled(true);
                    }
                    this.addMarker(view, node, 'prop');
                }, reinModel ? { sig: place, apply: rec => this.placeHolder(rec.holder, rec.model, spot, reinScale, isRouted, reinYaw) } : undefined);
            }
        }
        // The chips are rebuilt after the whole sector is placed.
        this.drawUnitChips(app, view, state);
    },

    // The dice, health and morale of every fighter in the contested sector
    // are printed under its miniature: the rulebook's own attributes, updated
    // on every state change — never after a frame has gone by. The first
    // segment is the fighter's dice count (its `combat` profile), shown
    // instead of a unit portrait, which said nothing about the fight.
    drawUnitChips(app, view, state) {
        const layer = typeof document !== 'undefined' ? document.getElementById('fs-unit-chips') : null;
        if (layer) layer.replaceChildren();
        view.unitChipNodes = [];
        view.unitChips = view.unitChips || [];
        view.unitChips.length = 0;
        const c = state.combat;
        const items = [];
        // A model's imported origin can be away from its visible geometry,
        // especially after turning to face the opponent. Keep the actual root
        // so the chip follows the miniature, not that arbitrary origin.
        const roots = new Map();
        for (const marker of view.markers || []) {
            const mesh = marker.mesh, meta = mesh && mesh.metadata;
            if (!meta) continue;
            if (meta.fs === 'unit' && meta.unit != null) roots.set(meta.unit, mesh);
            if (meta.fs === 'token' && meta.reinforceId) roots.set(meta.reinforceId, mesh);
        }
        const field = c ? BattleField.of(c) : null;
        for (const u of (state.units || [])) {
            // Outside a battle every miniature keeps its printed plaque. During
            // a battle only the fighters of the contested sector are listed;
            // the other armies must not appear to be participants in the fight.
            if (field && !field.holds(u)) continue;
            const def = typeof FS_RULES !== 'undefined' ? FS_RULES.unitOf(state, u) : null;
            if (!def) continue;
            const p = view.unitPositions && view.unitPositions.get(u.id);
            if (!p) continue;
            // The base is the rulebook health of THIS piece — never the seat:
            // a seat number (0/1) as the base printed every chip as one heart.
            // Outside combat there are no combat-card modifiers yet.
            const hp = c ? CombatDamage.of(c).health(u.seat, def.health || 1) : (def.health || 1);
            items.push({
                key: u.id + ':' + hp + ':' + (u.routed ? 1 : 0) + ':' + (def.morale || 0) + ':' + (def.combat || 0),
                x: p.x, y: p.y + 1, z: p.z, root: roots.get(u.id),
                hp, morale: u.routed ? 0 : (def.morale || 0), dice: def.combat || 0,
                routed: !!u.routed,
                label: def.name || 'Отряд',
                unit: { faction: u.faction, unit: u.unit }, unitId: u.id,
            });
        }
        if (c) for (const slot of (view.reinforceAnchors || [])) {
            const def0 = typeof FS_RULES !== 'undefined'
                ? FS_RULES.reinforceTokenDef(state, slot.side) : null;
            const hp = typeof FS_RULES !== 'undefined'
                ? FS_RULES.reinforceTokenHealth(state, slot.side) : (def0 ? def0.health : 1);
            const seat = CombatSides.seatOf(c, slot.side);
            const faction = seat != null && state.players[seat] ? state.players[seat].faction : null;
            items.push({
                key: 'rein:' + slot.side + ':' + slot.index + ':' + hp + ':' + (slot.routed ? 1 : 0) + ':' + (def0 ? def0.combat || 0 : 0),
                x: slot.x, y: slot.y + 1, z: slot.z, root: roots.get('reinforce-' + slot.side + '-' + slot.index),
                hp, morale: slot.routed ? 0 : (def0 ? def0.morale || 0 : 0), dice: def0 ? def0.combat || 0 : 0,
                routed: !!slot.routed,
                label: def0 ? def0.name : 'Подкрепление',
                unit: def0 && faction ? { faction, unit: def0.id } : null,
                unitId: 'reinforce-' + slot.side + '-' + slot.index,
            });
        }
        view.unitChips = items;
    },

    // The chip belongs under the visible miniature, not under the origin of an
    // imported OBJ or the middle of its base. Project its world-space bounds:
    // centre the chip at the foot of the model and clear its lowest screen edge.
    // If the mesh is unavailable (e.g. during a rebuild), use its board position.
    chipAnchor(worldView, item) {
        const fallback = worldView.projectToScreen(item.x, item.z, item.y);
        const root = item.root;
        if (!root || typeof root.getHierarchyBoundingVectors !== 'function' || (typeof root.isDisposed === 'function' && root.isDisposed())) return fallback;
        try {
            const bounds = root.getHierarchyBoundingVectors(true), min = bounds.min, max = bounds.max;
            if (!min || !max || ![min.x, min.y, min.z, max.x, max.y, max.z].every(Number.isFinite)
                || min.x > max.x || min.y > max.y || min.z > max.z) return fallback;
            const center = worldView.projectToScreen((min.x + max.x) / 2, (min.z + max.z) / 2, min.y);
            if (!center || center.behind) return center || fallback;
            let bottom = -Infinity;
            for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
                const corner = worldView.projectToScreen(x, z, y);
                if (corner && !corner.behind && Number.isFinite(corner.y)) bottom = Math.max(bottom, corner.y);
            }
            if (Number.isFinite(bottom)) center.y = bottom;
            return center;
        } catch (e) {
            return fallback;
        }
    },

    // One frame: every chip is folded to its miniature's screen place.
    chipTick(view) {
        try {
            const layer = typeof document !== 'undefined' ? document.getElementById('fs-unit-chips') : null;
            if (!layer || !view.scene || typeof BABYLON === 'undefined') return;
            const items = view.unitChips || [];
            const nodes = view.unitChipNodes || (view.unitChipNodes = []);
            while (nodes.length > items.length) { const n = nodes.pop(); if (layer.contains(n)) layer.removeChild(n); }
            while (nodes.length < items.length) {
                const chip = document.createElement('div');
                chip.className = 'fs-unit-chip';
                layer.appendChild(chip);
                nodes.push(chip);
            }
            if (!items.length) return;
            const worldView = view.app && view.app.location && view.app.location.view;
            const canvas = worldView && worldView.world && worldView.world.canvas;
            if (!worldView || !canvas || typeof worldView.projectToScreen !== 'function') return;
            // View3D returns canvas-local CSS pixels, not render-buffer pixels.
            // Translate those into the layer's coordinates, including any canvas
            // offset or CSS scaling. Read both rectangles before changing styles.
            const canvasRect = canvas.getBoundingClientRect(), layerRect = layer.getBoundingClientRect();
            const scaleX = canvasRect.width / (canvas.clientWidth || canvasRect.width || 1);
            const scaleY = canvasRect.height / (canvas.clientHeight || canvasRect.height || 1);
            for (let i = 0; i < items.length; i++) {
                const it = items[i], chip = nodes[i];
                const p = this.chipAnchor(worldView, it);
                if (!p || p.behind || !Number.isFinite(p.x) || !Number.isFinite(p.y)) { chip.style.display = 'none'; continue; }
                chip.style.display = 'flex';
                chip.style.left = (canvasRect.left - layerRect.left + p.x * scaleX) + 'px';
                chip.style.top = (canvasRect.top - layerRect.top + p.y * scaleY + 4) + 'px';
                // Selection is a UI state, not part of the health key: update it
                // even when the numbers under the miniature have not changed.
                const isSelected = !!(view.selectedUnitIds && it.unitId && view.selectedUnitIds.includes(it.unitId));
                chip.className = 'fs-unit-chip' + (it.routed ? ' is-routed' : '') + (isSelected ? ' is-selected' : '');
                chip.title = it.label + ' · Кубы: ' + (it.dice || 0) + ' · Здоровье: ' + it.hp + ' · Мораль: ' + it.morale;
                if (chip.dataset.key !== it.key) {
                    chip.dataset.key = it.key;
                    chip.innerHTML = '';
                    if (typeof FSIcons !== 'undefined' && FSIcons.url) {
                        const mk = (icon, text, title) => {
                            const box = document.createElement('span');
                            const ico = document.createElement('span');
                            const portrait = FSIcons.hasPortrait && FSIcons.hasPortrait(icon);
                            ico.className = 'fs-ico fs-ico-svg' + (portrait ? ' fs-ico-portrait' : '');
                            ico.dataset.icon = icon;
                            ico.style.backgroundImage = FSIcons.url(icon);
                            if (title) { ico.title = title; ico.setAttribute('aria-label', title); }
                            box.appendChild(ico);
                            if (text !== '') {
                                const b = document.createElement('b');
                                b.textContent = String(text);
                                box.appendChild(b);
                            }
                            return box;
                        };
                        chip.appendChild(mk('ui.die', it.dice || 0, 'Кубы бойца: ' + (it.dice || 0)));
                        chip.appendChild(mk('mark.health', it.hp));
                        chip.appendChild(mk('icon.morale', it.morale));
                    } else {
                        chip.textContent = it.hp + ' / ' + it.morale;
                    }
                }
            }
        } catch (e) {
            if (!this._chipWarn) { this._chipWarn = true; console.warn('FSView.chipTick:', e && e.message); }
        }
    },

    // A die is thrown across the map: it starts high over the board, far from
    // the sector, turns in the air and lands on the ground of the sector where
    // it stays.
    throwDie(view, node, key, index, side, rest) {
        const back = side === 'defender' ? -1 : 1;
        const from = {
            x: rest.x - 420 - index * 30,
            y: 240 + (index % 4) * 20,
            z: rest.z + back * (260 + index * 16),
        };
        const ctrl = { x: (from.x + rest.x) * 0.5, y: 320 + index * 10, z: (from.z + rest.z) * 0.5 };
        view.flights.set(key, {
            kind: 'die', t: 0, dur: 1.1, done: false, node, from, ctrl, to: rest,
            spin: 6 + index * 1.3,
        });
        this.placeFlight(node, view.flights.get(key));
    },

    placeFlight(node, f) {
        const t = Math.max(0, Math.min(1, f.t));
        const u = 1 - t;
        const p = {
            x: u * u * f.from.x + 2 * u * t * f.ctrl.x + t * t * f.to.x,
            y: u * u * f.from.y + 2 * u * t * f.ctrl.y + t * t * f.to.y,
            z: u * u * f.from.z + 2 * u * t * f.ctrl.z + t * t * f.to.z,
        };
        // The last part of the flight is a small bounce on the ground.
        const hop = t > 0.74 ? Math.sin((t - 0.74) / 0.26 * Math.PI) * 16 : 0;
        node.position.set(p.x, p.y + hop, p.z);
        const spin = f.spin * u;
        node.rotation.x = spin * 0.8;
        node.rotation.z = spin * 0.55;
        node.rotation.y = spin * 0.4;
    },

    // The flights of the dice, advanced once per frame.
    tweenTick(view) {
        if (!view.flights || !view.flights.size) return;
        let dt = 0.016;
        try { dt = Math.min(0.05, view.scene.getEngine().getDeltaTime() / 1000) || 0.016; } catch (e) { dt = 0.016; }
        for (const f of view.flights.values()) {
            if (f.done) continue;
            f.t = Math.min(1, f.t + dt / f.dur);
            if (f.t < 0) continue;
            const node = f.node;
            if (node) this.placeFlight(node, f);
            if (f.t >= 1) {
                f.done = true;
                if (node && node.rotation) {
                    node.rotation.x = 0; node.rotation.y = 0; node.rotation.z = 0;
                    node.position.y = f.to.y;
                }
            }
        }
    },

    // A small painted plate: an icon of the interface standing in the world.
    iconTexture(view, name, color) {
        if (!view.iconTex) view.iconTex = new Map();
        const key = name + '|' + (color || '');
        if (view.iconTex.has(key)) return view.iconTex.get(key);
        const S = 128;
        const tex = new BABYLON.DynamicTexture('fs-icon-' + key.replace(/[^a-z0-9]/gi, '-'), { width: S, height: S }, view.scene, true);
        tex.hasAlpha = true;
        const ctx = tex.getContext();
        if (ctx) {
            ctx.clearRect(0, 0, S, S);
            if (typeof FSIcons !== 'undefined') FSIcons.canvas(ctx, name, S / 2, S / 2, S * 0.94, color ? { color } : null);
        }
        tex.update();
        view.iconTex.set(key, tex);
        return tex;
    },

    // The face of a die, drawn as the game draws it: the blazon in dark ink on
    // the paper face, large enough to read at the zoom of the board.
    dieTexture(view, face) {
        if (!view.dieTex) view.dieTex = new Map();
        if (view.dieTex.has(face)) return view.dieTex.get(face);
        const S = 96;
        const tex = new BABYLON.DynamicTexture('fs-die-' + face, { width: S, height: S }, view.scene, true);
        tex.hasAlpha = true;
        const ctx = tex.getContext();
        if (ctx) {
            ctx.clearRect(0, 0, S, S);
            const name = ({ att: 'die.att', def: 'die.def', morale: 'die.morale' })[face] || 'die.blank';
            if (typeof FSIcons !== 'undefined') FSIcons.canvas(ctx, name, S / 2, S / 2, S * 0.94, { color: FSIcons.color.ink });
        }
        tex.update();
        view.dieTex.set(face, tex);
        return tex;
    },

    // The markers of a void sector around each other.
    spread(count, index) {
        const a = count <= 1 ? Math.PI / 4 : index / count * Math.PI * 2;
        const r = 34;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    },

    // The legal moves are shown as rings.
    highlight(view, list) {
        if (!view || !view.highlights) return;
        for (let i = 0; i < view.highlights.length; i++) {
            const ring = view.highlights[i];
            const target = list[i];
            if (!target) { ring.setEnabled(false); continue; }
            ring.setEnabled(true);
            ring.position.set(target.x, target.y, target.z);
        }
    },

    clearHighlights(view) {
        if (!view || !view.highlights) return;
        for (const ring of view.highlights) ring.setEnabled(false);
    },

    // --- what the mouse is doing --------------------------------------------
    //
    // The player picks a group of units on the board and points at a sector.
    // The board answers with the drifting arrow of the march and with a ring
    // under every picked piece — no list of units in the panel is needed.

    ensureArrow(app, view) {
        if (view.arrow) return view.arrow;
        const scene = view.scene;
        const root = new BABYLON.TransformNode('fs-arrow', scene);
        // Dashed stripes: uScale is set per length, uOffset makes them march.
        const tex = new BABYLON.DynamicTexture('fs-arrow-tex', { width: 64, height: 16 }, scene, true);
        tex.hasAlpha = true;
        const ctx = /** @type {any} */ (tex.getContext());
        ctx.clearRect(0, 0, 64, 16);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 38, 16);
        tex.update(false);
        tex.uScale = 1; tex.vScale = 1;
        const beamMat = new BABYLON.StandardMaterial('fs-arrow-mat', scene);
        beamMat.diffuseTexture = tex;
        beamMat.opacityTexture = tex;
        beamMat.useAlphaFromDiffuseTexture = true;
        beamMat.emissiveColor = new BABYLON.Color3(.42, .95, .62);
        beamMat.diffuseColor = new BABYLON.Color3(.5, 1, .7);
        beamMat.specularColor = BABYLON.Color3.Black();
        beamMat.disableLighting = true;
        beamMat.alpha = .85;
        const headMat = new BABYLON.StandardMaterial('fs-arrow-head-mat', scene);
        headMat.diffuseColor = new BABYLON.Color3(.5, 1, .7);
        headMat.emissiveColor = new BABYLON.Color3(.4, .95, .62);
        headMat.specularColor = BABYLON.Color3.Black();
        headMat.disableLighting = true;
        const beam = BABYLON.MeshBuilder.CreateGround('fs-arrow-beam', { width: 1, height: 9 }, scene);
        beam.parent = root; beam.material = beamMat; beam.isPickable = false;
        const head = BABYLON.MeshBuilder.CreateDisc('fs-arrow-head', { radius: 7, tessellation: 3 }, scene);
        head.rotation.x = Math.PI / 2;
        head.parent = root; head.material = headMat; head.isPickable = false;
        for (const mesh of [beam, head]) {
            World3D.addObject(app.location.view, mesh, 'prop', { castShadow: false, ink: false, outline: false });
        }
        root.setEnabled(false);
        view.arrow = { root, beam, head, beamMat, headMat, tex };
        return view.arrow;
    },

    // from/to: {x, z} on the board; ok: the move is legal (green) or not (red).
    showArrow(app, view, from, to, ok) {
        const arrow = this.ensureArrow(app, view);
        const dx = to.x - from.x, dz = to.z - from.z;
        const len = Math.hypot(dx, dz);
        if (!Number.isFinite(len) || len < 6) { this.hideArrow(view); return; }
        // The callers pass board coordinates; a missing height must not turn the
        // whole arrow into NaN and make it invisible.
        const fy = Number.isFinite(from.y) ? from.y : 0;
        const ty = Number.isFinite(to.y) ? to.y : fy;
        const y = Math.max(fy, ty) + this.SELECT_Y * .6;
        arrow.root.position.set(from.x, y, from.z);
        arrow.root.rotation.y = Math.atan2(-dz, dx);
        // The strip stops short of the arrowhead so the head reads as a tip.
        const body = Math.max(2, len - 16);
        arrow.beam.scaling.x = body;
        arrow.beam.position.set(body / 2, 0, 0);
        arrow.tex.uScale = Math.max(1, body / 26);
        arrow.head.position.set(len - 7, 0, 0);
        const color = ok ? new BABYLON.Color3(.44, .98, .66) : new BABYLON.Color3(1, .38, .32);
        arrow.beamMat.emissiveColor = color; arrow.beamMat.diffuseColor = color;
        arrow.headMat.emissiveColor = color; arrow.headMat.diffuseColor = color;
        arrow.root.setEnabled(true);
    },

    hideArrow(view) {
        if (view && view.arrow) view.arrow.root.setEnabled(false);
    },

    // A ring under every picked piece.
    showSelection(app, view, list) {
        if (!view) return;
        if (!view.scene) {
            view.selection = [];
            for (const ring of view.selectionRings || []) ring.setEnabled(false);
            return;
        }
        if (!view.selection) view.selection = [];
        if (!view.selectionRings) view.selectionRings = [];
        while (view.selectionRings.length < 24) {
            const ring = BABYLON.MeshBuilder.CreateTorus('fs-pick-' + view.selectionRings.length,
                { diameter: 34, thickness: 2.4, tessellation: 32 }, view.scene);
            ring.isPickable = false;
            ring.setEnabled(false);
            const material = new BABYLON.StandardMaterial('fs-pick-mat-' + view.selectionRings.length, view.scene);
            material.emissiveColor = new BABYLON.Color3(.55, .95, .62);
            material.diffuseColor = new BABYLON.Color3(.55, .95, .62);
            material.disableLighting = true;
            ring.material = material;
            World3D.addObject(app.location.view, ring, 'prop', { castShadow: false, ink: false, outline: false });
            view.selectionRings.push(ring);
        }
        for (let i = 0; i < view.selectionRings.length; i++) {
            const ring = view.selectionRings[i];
            const item = list[i];
            if (!item) { ring.setEnabled(false); continue; }
            ring.setEnabled(true);
            ring.position.set(item.x, item.y + .6, item.z);
            if (ring.material && item.color) ring.material.emissiveColor = BABYLON.Color3.FromHexString(item.color);
            if (ring.metadata == null) ring.metadata = {};
            ring.metadata.phase = i * 0.8;
            // A smaller piece (a die) gets a smaller ring: `size` is its diameter.
            ring.metadata.base = item.size ? item.size / 34 : 1;
            ring.scaling.set(ring.metadata.base, 1, ring.metadata.base);
        }
        view.selection = list.slice(0, view.selectionRings.length);
    },

    clearSelection(view) {
        if (!view) return;
        view.selection = [];
        for (const ring of view.selectionRings || []) ring.setEnabled(false);
    },

    // A translucent token shows where an objective would be placed.
    showGhost(app, view, pos, color) {
        this.clearGhost(view);
        const scene = view.scene;
        const root = new BABYLON.TransformNode('fs-ghost', scene);
        root.position.set(pos.x, pos.y + 8, pos.z);
        const gem = new BABYLON.StandardMaterial('fs-ghost-mat', scene);
        gem.diffuseColor = BABYLON.Color3.FromHexString(color || '#d8b873');
        gem.emissiveColor = BABYLON.Color3.FromHexString(color || '#d8b873').scale(.7);
        gem.alpha = .55; gem.disableLighting = true;
        const disc = BABYLON.MeshBuilder.CreateCylinder('fs-ghost-disc', { diameter: 20, height: 3, tessellation: 20 }, scene);
        disc.parent = root; disc.position.y = 1; disc.material = gem; disc.isPickable = false;
        const ring = BABYLON.MeshBuilder.CreateTorus('fs-ghost-ring', { diameter: 30, thickness: 1.6, tessellation: 28 }, scene);
        ring.parent = root; ring.material = gem; ring.isPickable = false;
        for (const mesh of [disc, ring]) World3D.addObject(app.location.view, mesh, 'prop', { castShadow: false, ink: false, outline: false });
        view.ghost = { root, disc, ring, mat: gem };
        return root;
    },

    clearGhost(view) {
        const ghost = view && view.ghost;
        if (!ghost) return;
        World3D.removeObject(view.app.location.view, ghost.disc);
        World3D.removeObject(view.app.location.view, ghost.ring);
        ghost.root.dispose();
        ghost.mat.dispose(false, false);
        view.ghost = null;
    },

    // The pulse of everything that has to be alive: the arrow, the rings.
    pulse(view) {
        const t = view.clock || 0;
        const arrow = view.arrow;
        if (arrow && arrow.root && arrow.root.isEnabled()) {
            if (arrow.tex) arrow.tex.uOffset = (-t * 1.6) % 1;
            const s = .92 + Math.sin(t * 7) * .13;
            arrow.head.scaling.set(s, 1, s);
            arrow.beamMat.alpha = .62 + Math.sin(t * 5) * .18;
        }
        for (const ring of view.selectionRings || []) {
            if (ring.isEnabled && ring.isEnabled()) {
                const phase = (ring.metadata && ring.metadata.phase) || 0;
                const base = (ring.metadata && ring.metadata.base) || 1;
                const s = base * (1 + Math.sin(t * 4.2 + phase) * .07);
                ring.scaling.set(s, 1, s);
            }
        }
        if (view.ghost) {
            const s = 1 + Math.sin(t * 3.4) * .06;
            view.ghost.ring.scaling.set(s, 1, s);
        }
    },

    // Where a point of the board is on the screen, in the CSS pixels of the canvas.
    // The floating plaques of the interface sit on top of it.
    project(app, x, y, z) {
        const scene = app.location.view.scene;
        const engine = scene.getEngine ? scene.getEngine() : null;
        const camera = scene.activeCamera;
        if (!engine || !camera || !BABYLON.Vector3 || !BABYLON.Matrix) return null;
        const width = engine.getRenderWidth(), height = engine.getRenderHeight();
        if (!width || !height) return null;
        const p = BABYLON.Vector3.Project(new BABYLON.Vector3(x, y, z), BABYLON.Matrix.Identity(),
            scene.getTransformMatrix(), camera.viewport.toGlobal(width, height));
        const canvas = app.location.view.world && app.location.view.world.canvas;
        // Before the first frame the transform matrix is not ready yet.
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
        const cssWidth = (canvas && canvas.clientWidth) || width;
        const k = cssWidth / width;
        if (!Number.isFinite(k) || k <= 0) return { x: p.x, y: p.y };
        return { x: p.x * k, y: p.y * k };
    },

    // What is under the pointer.
    pickAt(app, view, px, py) {
        const scene = view.scene;
        const pick = scene.pick(px, py, mesh => !!mesh.metadata && mesh.metadata.fs);
        if (!pick || !pick.hit || !pick.pickedMesh) return null;
        return pick.pickedMesh.metadata;
    },
};
