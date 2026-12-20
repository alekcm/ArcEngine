// Map inscriptions are baked into shared texture atlases and laid flat on the
// board. Geometry is batched by atlas/material and map tile, not projected into
// DOM elements every frame. Batches are rebuilt only when their contents change.
const EUBoardLabels = {
    init(world) {
        for (const page of this.coatPages || []) page.active = false;
        this.world = world;
        this.labels = [];
        this.pages = [];
        this.batches = [];
        this.dirty = true;
        this.signature = '';
        this.coats = new Map();
        this.coatPages = [];
        this.statusMat = null;
        this.seats = new Map();
    },
    add(text, x, z, extra) {
        const rec = { text, x, z, ...extra, index: this.labels.length, owner: null, status: null };
        this.labels.push(rec);
        return rec;
    },
    finish() {
        const w = this.world;
        // Pre-create the shared shield materials for the realms on the board.
        const realms = new Set(Object.keys(w._map.realms || {}));
        for (const p of w._map.provinces || []) if (p.owner) realms.add(p.owner);
        for (const realm of realms) this.coatMaterial(realm);
        this.paintAll();
        this.prepareStatusIcons();
        this.dirty = true;
    },
    prepareStatusIcons() {
        const tex = new BABYLON.DynamicTexture('boardStatus', { width: 1024, height: 64 }, this.world.scene, false);
        tex.hasAlpha = true;
        const ctx = tex.getContext();
        const glyphs = ['⚔', 'S', '⚑', '!', 'R', '+1', '♛', '★', '◆', '♥'];
        glyphs.forEach((glyph, i) => {
            ctx.fillStyle = i === 3 || i === 4 ? '#9d3429' : '#dfcba0';
            ctx.fillRect(i * 64 + 3, 3, 58, 58);
            ctx.strokeStyle = i === 3 || i === 4 ? '#e6c797' : '#8f7448'; ctx.lineWidth = 3; ctx.strokeRect(i * 64 + 3, 3, 58, 58);
            ctx.fillStyle = i === 3 || i === 4 ? '#fff0cc' : '#443525'; ctx.font = 'bold 38px sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(glyph, i * 64 + 32, 34, 54);
        });
        tex.update();
        const mat = this.statusMat = new BABYLON.StandardMaterial('boardStatusMat', this.world.scene);
        mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true; mat.disableLighting = true;
        mat.emissiveColor = new BABYLON.Color3(1, 1, 1); mat.backFaceCulling = false;
    },
    seatMaterial(seat) {
        const key = String(seat.name || '') + ':' + !!seat.bot;
        if (this.seats.has(key)) return this.seats.get(key);
        const tex = new BABYLON.DynamicTexture('boardSeat:' + key, { width: 256, height: 32 }, this.world.scene, false);
        tex.hasAlpha = true;
        const ctx = tex.getContext();
        ctx.fillStyle = seat.bot ? '#dac9a4' : '#e8d9af'; ctx.fillRect(0, 0, 256, 32);
        ctx.strokeStyle = '#937447'; ctx.strokeRect(.5, .5, 255, 31);
        ctx.fillStyle = '#3f3527'; ctx.font = 'bold 21px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(seat.name || ''), 128, 16, 246); tex.update();
        const mat = new BABYLON.StandardMaterial('boardSeatMat:' + key, this.world.scene);
        mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true; mat.disableLighting = true;
        mat.emissiveColor = new BABYLON.Color3(1, 1, 1); mat.backFaceCulling = false;
        this.seats.set(key, mat);
        return mat;
    },
    // One pre-rendered flat shield per realm in a shared atlas. Only the quad
    // and its atlas coordinates are inserted into city batches on ownership or
    // diplomacy changes; no SVG/DOM work happens during rendering.
    coatMaterial(realm) {
        if (this.coats.has(realm)) return this.coats.get(realm);
        const index = this.coats.size, pageNo = Math.floor(index / 256), slot = index % 256;
        let page = this.coatPages[pageNo];
        if (!page) {
            const tex = new BABYLON.DynamicTexture('boardCoats:' + pageNo, { width: 2048, height: 2048 }, this.world.scene, false);
            tex.hasAlpha = true;
            const mat = new BABYLON.StandardMaterial('boardCoatsMat:' + pageNo, this.world.scene);
            mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true;
            mat.disableLighting = true; mat.emissiveColor = new BABYLON.Color3(1, 1, 1);
            mat.backFaceCulling = false;
            this.coatPages[pageNo] = page = { tex, mat, active: true, pending: false };
        }
        const col = slot % 16, row = Math.floor(slot / 16), x = col * 128, y = row * 128;
        const ctx = page.tex.getContext();
        const schedule = () => {
            if (!page.active || page.pending) return;
            page.pending = true;
            requestAnimationFrame(() => { page.pending = false; if (page.active) page.tex.update(); });
        };
        ctx.fillStyle = this.world.colorForRealm(realm);
        ctx.beginPath(); ctx.moveTo(x+18,y+8); ctx.lineTo(x+110,y+8); ctx.lineTo(x+110,y+70);
        ctx.lineTo(x+64,y+120); ctx.lineTo(x+18,y+70); ctx.closePath(); ctx.fill();
        schedule();
        if (typeof Image !== 'undefined') {
            const svg = EUPresentation.shield(realm).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
            const img = new Image();
            img.onload = () => { if (!page.active) return; ctx.clearRect(x,y,128,128); ctx.drawImage(img,x+8,y+2,112,124); schedule(); };
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        }
        const result = { pageNo, mat: page.mat, uv: [col / 16, 1 - (row + 1) / 16, (col + 1) / 16, 1 - row / 16] };
        this.coats.set(realm, result);
        return result;
    },
    page(index) {
        const n = Math.floor(index / 512);
        if (!this.pages[n]) {
            const tex = new BABYLON.DynamicTexture('boardNames:' + n, { width: 2048, height: 2048 }, this.world.scene, false);
            tex.hasAlpha = true;
            const mat = new BABYLON.StandardMaterial('boardNamesMat:' + n, this.world.scene);
            mat.diffuseTexture = tex;
            mat.opacityTexture = tex;
            mat.useAlphaFromDiffuseTexture = true;
            mat.disableLighting = true;
            mat.emissiveColor = new BABYLON.Color3(1, 1, 1);
            mat.backFaceCulling = false;
            mat.specularColor = new BABYLON.Color3(0, 0, 0);
            mat.zOffset = -2;
            this.pages[n] = { tex, mat };
        }
        return this.pages[n];
    },
    paint(rec) {
        const page = this.page(rec.index), ctx = page.tex.getContext();
        const i = rec.index % 512, x = (i % 8) * 256, y = Math.floor(i / 8) * 32;
        ctx.clearRect(x, y, 256, 32);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = rec.seaLabel ? 'italic 20px Georgia, serif'
            : rec.areaLabel ? 'bold 20px Georgia, serif'
            : (rec.capital ? 'bold ' : '') + '20px Georgia, serif';
        // Crop each atlas cell to its actual inscription. A short city name must
        // not leave a long empty strip between its lettering and its shield.
        const text = String(rec.text || '');
        const textWidth = Math.min(228, ctx.measureText(text).width);
        const cellWidth = Math.max(28, Math.ceil(textWidth + (rec.province ? 22 : 12)));
        const left = Math.floor((256 - cellWidth) / 2);
        rec.cellLeft = left; rec.cellWidth = cellWidth;
        if (rec.province) {
            // A small parchment cartouche, not a solid black bar. Its outline
            // and inner line echo the printed board and the city's gold rim.
            const l = x + left + 1, r = x + left + cellWidth - 1;
            ctx.beginPath();
            ctx.moveTo(l + 5, y + 3); ctx.lineTo(r - 5, y + 3);
            ctx.quadraticCurveTo(r, y + 3, r, y + 8);
            ctx.lineTo(r, y + 24); ctx.quadraticCurveTo(r, y + 29, r - 5, y + 29);
            ctx.lineTo(l + 5, y + 29); ctx.quadraticCurveTo(l, y + 29, l, y + 24);
            ctx.lineTo(l, y + 8); ctx.quadraticCurveTo(l, y + 3, l + 5, y + 3);
            ctx.closePath();
            ctx.fillStyle = rec.capital ? 'rgba(245,225,177,.96)' : 'rgba(235,224,191,.93)'; ctx.fill();
            ctx.strokeStyle = rec.capital ? '#8f6c39' : '#9a8760'; ctx.lineWidth = 1.4; ctx.stroke();
            ctx.fillStyle = 'rgba(255,251,231,.48)'; ctx.fillRect(l + 6, y + 5, Math.max(0, r - l - 12), 1);
            ctx.fillStyle = '#382e24';
        } else if (rec.seaLabel) {
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(28,57,65,.9)';
            ctx.fillStyle = rec.closed ? '#9eaeb0' : '#d9e7df';
            ctx.strokeText(text, x + 128, y + 16, 228);
        } else {
            // Area names read as ink printed directly on the map, with a thin
            // parchment-coloured keyline for contrast on different realm colours.
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(245,232,195,.9)';
            ctx.fillStyle = '#45392a';
            ctx.strokeText(text, x + 128, y + 16, 228);
        }
        ctx.fillText(text, x + 128, y + 16, 228);
        if (rec.closed) {
            ctx.strokeStyle = '#b8c6c3'; ctx.lineWidth = 1; ctx.beginPath();
            ctx.moveTo(x + left + 4, y + 16); ctx.lineTo(x + left + cellWidth - 4, y + 16); ctx.stroke();
        }
    },
    paintAll() {
        for (const rec of this.labels) this.paint(rec);
        for (const page of this.pages) page.tex.update();
    },
    refreshLanguage() {
        const w = this.world;
        for (const r of this.labels) {
            if (r.province) r.text = EUPresentation.city(r.province);
            else if (r.areaLabel) r.text = EUPresentation.area(r.area);
            else if (r.seaLabel) r.text = w._seaLabel(r.seaName);
        }
        this.paintAll();
        // Cropped text widths also change the world geometry and shield offset.
        this.dirty = true;
    },
    setCity(rec, owner, status) {
        const next = JSON.stringify([owner, status]);
        rec.owner = owner; rec.status = status;
        if (rec.coatKey !== next) { rec.coatKey = next; this.dirty = true; }
    },
    // Each batch has its own bounding box, so Babylon can frustum-cull it.
    update() {
        const w = this.world, radius = w.camera.radius;
        const levels = [2300, 3200, 4200, 4600, 4800, 5600, 5800, 7400, 8600, 10200, 12500, 13500].map(v => radius < v ? 1 : 0).join('');
        const sig = [levels, w._labelsOn, w._schematic, w._lobby, w._layer, w._selection, w._selectionArea,
            w._hoverName, [...w._moveNames].join('|'), w._highlight && w._highlight.id].join(':');
        if (!this.dirty && this.signature === sig) return;
        this.signature = sig; this.dirty = false;
        for (const m of this.batches) m.dispose();
        this.batches = [];
        const groups = new Map();
        const addQuad = (key, mat, rec, x, z, width, height, y, uv, meta) => {
            // Moderate-sized geographical chunks avoid rendering the entire world at once.
            key += ':' + Math.floor(x / 6000) + ':' + Math.floor(z / 6000);
            let g = groups.get(key);
            if (!g) groups.set(key, g = { mat, positions: [], normals: [], uvs: [], indices: [], faces: [] });
            const n = g.positions.length / 3, l = x - width / 2, r = x + width / 2, b = z - height / 2, t = z + height / 2;
            g.positions.push(l,y,b, r,y,b, r,y,t, l,y,t);
            for (let j=0;j<4;j++) g.normals.push(0,1,0);
            g.uvs.push(uv[0],uv[1], uv[2],uv[1], uv[2],uv[3], uv[0],uv[3]);
            g.indices.push(n,n+2,n+1, n,n+3,n+2);
            g.faces.push(meta, meta);
        };
        for (const rec of this.labels) {
            const pinned = !!(w._lobby && w._preview && rec.province && w._preview.capitals && w._preview.capitals.has(rec.province));
            const inArea = rec.province && w._selectionArea && rec.area === w._selectionArea;
            const important = pinned || rec.province && (rec.province === w._selection || rec.province === w._hoverName || w._moveNames.has(rec.province))
                || rec.areaLabel && rec.area === w._selectionArea
                || w._highlight && (w._highlight.labels || []).includes(rec);
            let lod = rec.seaLabel ? (rec.distant ? radius >= 3200 : radius < (w._layer === 'trade' ? 12500 : 10200))
                : rec.areaLabel ? (rec.distant ? radius < 13500 : radius < (w._schematic ? 8600 : 4800))
                : rec.capital ? radius < (w._lobby ? 7400 : 5600)
                : rec.major ? radius < (inArea ? 5800 : 4200) : radius < (inArea ? 4600 : 2300);
            if (!w._labelsOn || (!lod && !important) || (w._schematic && rec.province && !pinned)) continue;
            if (w._lobby) {
                if (!rec.province || !w._preview) continue;
                const row = w._ownerRows && w._ownerRows.get(rec.province);
                const p = w._map.provinceByName[rec.province];
                const owner = w._displayOwnerOf(rec.province, row ? EUPresentation.owner(row) : p && p.owner);
                if (!owner || owner === 'inactive' || !w._preview.realms.has(owner)) continue;
            }
            const i = rec.index % 512, col = i % 8, row = Math.floor(i / 8);
            const uv = [(col * 256 + rec.cellLeft) / 2048, 1 - (row + 1) / 64,
                (col * 256 + rec.cellLeft + rec.cellWidth) / 2048, 1 - row / 64];
            const height = rec.seaLabel ? (rec.distant ? 56 : 31)
                : rec.areaLabel ? (rec.distant ? 34 : 26) : rec.capital ? 21 : 18;
            const width = height * rec.cellWidth / 32;
            const z = rec.province ? rec.z - (w._cityRadii[rec.province] || 16) - height / 2 - 6 : rec.z;
            // The map is flat: land/Area tiles are at y=32, with an optional
            // HRE overlay at 34.1; the sea is at -5 (closed-sea hatch at 1.6).
            // Keep names and their heraldry just above the relevant surface.
            const surfaceY = rec.seaLabel ? (rec.closed ? 1.85 : -4.7) : (w._layer === 'hre' ? 34.45 : 32.55);
            const meta = rec.province ? { kind: 'province', name: rec.province } : rec.areaLabel ? { kind: 'area', name: rec.area } : null;
            addQuad((rec.seaLabel ? 'sea' : 'p') + Math.floor(rec.index / 512), this.page(rec.index).mat, rec, rec.x, z, width, height, surfaceY, uv, meta);
            if (rec.province) {
                const coats = [
                    { realm: rec.owner, role: null },
                    { realm: rec.status && rec.status.overlord, role: 6 },
                    { realm: rec.status && rec.status.ally, role: rec.status && rec.status.allyKind === 'marriage' ? 9 : 7 },
                ].filter(c => c.realm);
                coats.forEach(({ realm, role }, j) => {
                    const size = height * 1.12, cx = rec.x - width / 2 - size * (.52 + j * .85);
                    const coat = this.coatMaterial(realm), coatMeta = { kind: 'realm', id: realm };
                    addQuad('c' + coat.pageNo, coat.mat, rec, cx, z, size, size, surfaceY + .08, coat.uv, coatMeta);
                    if (role != null) addQuad('status', this.statusMat, rec, cx + size * .36, z - size * .34,
                        size * .5, size * .5, surfaceY + .16, [role / 16, 0, (role + 1) / 16, 1], coatMeta);
                });
                const st = rec.status || {};
                const icons = [st.war && 0, st.siege && 1, st.occupiedBy && 2,
                    (st.unrest || st.rebel) && (st.rebel ? 4 : 3), st.nprManpower && 5, rec.gold && 8].filter(v => v !== false && v != null);
                icons.forEach((icon, j) => {
                    const size = height * .9, cx = rec.x + width / 2 + size * (.55 + j);
                    addQuad('status', this.statusMat, rec, cx, z, size, size, surfaceY + .08,
                        [icon / 16, 0, (icon + 1) / 16, 1], meta);
                });
                if (st.seat && st.seat.name) {
                    const seatWidth = height * 3, cx = rec.x + width / 2 + height * (.9 * icons.length) + seatWidth / 2 + 3;
                    addQuad('seat:' + st.seat.name + ':' + !!st.seat.bot, this.seatMaterial(st.seat), rec,
                        cx, z, seatWidth, height * .8, surfaceY + .08, [0,0,1,1], meta);
                }
            }
        }
        for (const [key, g] of groups) {
            const mesh = new BABYLON.Mesh('boardLabels:' + key, w.scene), data = new BABYLON.VertexData();
            data.positions = g.positions; data.normals = g.normals; data.uvs = g.uvs; data.indices = g.indices;
            data.applyToMesh(mesh); mesh.material = g.mat;
            mesh.isPickable = !key.startsWith('sea');
            mesh.metadata = mesh.isPickable ? { kind: 'boardLabelBatch', faces: g.faces } : null;
            this.batches.push(mesh);
        }
    },
};
