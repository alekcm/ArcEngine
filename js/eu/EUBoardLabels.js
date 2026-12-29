// Map inscriptions are baked into shared texture atlases and laid flat on the
// board. Geometry is batched by atlas/material and map tile, not projected into
// DOM elements every frame. Batches are rebuilt only when their contents change.
const EUBoardLabels = {
    init(world) {
        for (const page of this.coatPages || []) page.active = false;
        this.world = world;
        // Render city plaques after the map and its line meshes. Clearing depth
        // for this group prevents transparent boundary lines from crossing them.
        world.scene.setRenderingAutoClearDepthStencil(1, true, true, false);
        this.labels = [];
        this.pages = [];
        this.batches = [];
        this.dirty = true;
        this.signature = '';
        this.coats = new Map();
        this.coatPages = [];
        this.medallions = new Map();
        this.statusMat = null;
        this.seats = new Map();
        this.areaGeometry = new Map();
        this.pickLabels = [];
        this.pickShields = [];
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
        const glyphs = ['⚔', null, '⚑', null, null, '+1', '♛', '★', '◆', '♥'];
        glyphs.forEach((glyph, i) => {
            if (i === 1) return; // Unused atlas slot.
            ctx.fillStyle = i === 3 || i === 4 ? '#9d3429' : '#dfcba0';
            ctx.fillRect(i * 64 + 3, 3, 58, 58);
            ctx.strokeStyle = i === 3 || i === 4 ? '#e6c797' : '#8f7448'; ctx.lineWidth = 3; ctx.strokeRect(i * 64 + 3, 3, 58, 58);
            ctx.fillStyle = i === 3 || i === 4 ? '#fff0cc' : '#443525'; ctx.font = 'bold 38px sans-serif';
            if (glyph === null) {
                // Use the same vector symbols as the city inspector, independent of installed fonts.
                ctx.save(); ctx.translate(i * 64 - 4, 4); ctx.scale(3, 3);
                ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.45; ctx.lineJoin = 'round';
                if (i === 4) { ctx.translate(2, 0); ctx.scale(.84, .84); }
                ctx.stroke(new Path2D(i === 4 ? EUPresentation.fistPath : EUPresentation.flamePath)); ctx.restore();
            } else {
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(glyph, i * 64 + 32, 34, 54);
            }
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
    // The vassal mark: a round medallion (pale rim, dark field, the vassal's
    // coat inside) laid flat on the city disc — the disc-token look of the
    // reference board, never a small rectangular shield on the pole.
    medallionMaterial(realm) {
        if (this.medallions.has(realm)) return this.medallions.get(realm);
        const tex = new BABYLON.DynamicTexture('cityVassalMedallion:' + realm, { width: 128, height: 128 }, this.world.scene, false);
        tex.hasAlpha = true;
        const mat = new BABYLON.StandardMaterial('cityVassalMedallionMat:' + realm, this.world.scene);
        mat.diffuseTexture = tex; mat.useAlphaFromDiffuseTexture = true;
        mat.disableLighting = true; mat.emissiveColor = new BABYLON.Color3(1, 1, 1);
        mat.backFaceCulling = false;
        const ctx = tex.getContext();
        ctx.clearRect(0, 0, 128, 128);
        ctx.fillStyle = '#e2d3a0';
        ctx.beginPath(); ctx.arc(64, 64, 62, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b2b2e';
        ctx.beginPath(); ctx.arc(64, 64, 54, 0, Math.PI * 2); ctx.fill();
        const schedule = () => {
            if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { try { tex.update(); } catch (e) { /* a disposed page */ } });
            else { try { tex.update(); } catch (e) {} }
        };
        schedule();
        if (typeof Image !== 'undefined') {
            const svg = EUPresentation.shield(realm).replace('<svg ', '<svg width="40" height="46" xmlns="http://www.w3.org/2000/svg" ');
            const img = new Image();
            img.onload = () => { ctx.drawImage(img, 34, 30, 60, 68); schedule(); };
            img.onerror = () => schedule();
            img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        }
        const result = { mat, uv: [0, 0, 1, 1] };
        this.medallions.set(realm, result);
        return result;
    },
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
            // Explicit width/height: a viewBox-only SVG has no intrinsic size
            // and some rasterizers paint it at 0x0 as an <img> — every coat
            // then stays a blank silhouette.
            const svg = EUPresentation.shield(realm).replace('<svg ', '<svg width="40" height="46" xmlns="http://www.w3.org/2000/svg" ');
            const paintSilhouette = () => {
                ctx.fillStyle = this.world.colorForRealm(realm);
                ctx.beginPath(); ctx.moveTo(x+18,y+8); ctx.lineTo(x+110,y+8); ctx.lineTo(x+110,y+70);
                ctx.lineTo(x+64,y+120); ctx.lineTo(x+18,y+70); ctx.closePath(); ctx.fill();
            };
            const img = new Image();
            img.onload = () => { if (!page.active) return; ctx.clearRect(x,y,128,128); ctx.drawImage(img,x+8,y+2,112,124); schedule(); };
            img.onerror = () => { if (!page.active) return; paintSilhouette(); schedule(); };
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
            // The texture covers the entire solid top: transparent margins used
            // to expose the brown side material and make the face look cut off.
            ctx.fillStyle = rec.capital ? '#293a32' : '#1c302d';
            ctx.fillRect(x + left, y, cellWidth, 32);
            ctx.strokeStyle = rec.capital ? '#cfb477' : '#928c6b';
            ctx.lineWidth = 1.4; ctx.strokeRect(x + left + 1, y + 1, cellWidth - 2, 30);
            ctx.fillStyle = 'rgba(255,251,231,.48)';
            ctx.fillRect(x + left + 4, y + 3, cellWidth - 8, 1);
            ctx.fillStyle = '#eee0ba';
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
            if (r.settlement) r.text = EUPresentation.area(r.area);
            else if (r.province) r.text = EUPresentation.city(r.province);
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
    /** Fit an Area inscription inside its outline, checking polygon edges,
     * concavities and holes. Calculated only on layout/text changes. */
    fitInArea(rec, x, z, width, height) {
        const w = this.world;
        const name = w._atlasAreaName ? (w._atlasAreaName(rec.area) || rec.area) : rec.area;
        const rings = w._atlas && w._atlas.areas && (w._atlas.areas[name] || w._atlas.areas[rec.area]);
        if (!rings || !rings.length) return { x, z, width, height, unchecked: true };
        let geom = this.areaGeometry.get(name);
        if (!geom) {
            const edges = [];
            for (const ring of rings) for (let i = 0; i < ring.length; i++) {
                const a = ring[i], b = ring[(i + 1) % ring.length];
                edges.push({ ax:a[0], az:a[1], bx:b[0], bz:b[1], minX:Math.min(a[0],b[0]), maxX:Math.max(a[0],b[0]), minZ:Math.min(a[1],b[1]), maxZ:Math.max(a[1],b[1]) });
            }
            geom = { edges }; this.areaGeometry.set(name, geom);
        }
        const fits = (cx, cz, rw, rh) => {
            const l = cx-rw/2-1, r = cx+rw/2+1, b = cz-rh/2-1, t = cz+rh/2+1;
            if (!w._insideArea(name, l,b) || !w._insideArea(name,r,b) || !w._insideArea(name,l,t) || !w._insideArea(name,r,t)) return false;
            for (const e of geom.edges) {
                if (e.maxX < l || e.minX > r || e.maxZ < b || e.minZ > t) continue;
                // Segment/rectangle intersection, including a hole wholly inside.
                let lo = 0, hi = 1;
                const dx = e.bx-e.ax, dz = e.bz-e.az;
                for (const [p,q] of [[-dx,e.ax-l],[dx,r-e.ax],[-dz,e.az-b],[dz,t-e.az]]) {
                    if (!p) { if (q < 0) { lo = 2; break; } continue; }
                    const v = q / p;
                    if (p < 0) lo = Math.max(lo,v); else hi = Math.min(hi,v);
                }
                if (lo <= hi) return false;
            }
            return true;
        };
        for (const scale of [1, .85, .7, .55, .4, .3, .2, .1]) {
            const rw = width*scale, rh = height*scale;
            if (fits(x,z,rw,rh)) return {x,z,width:rw,height:rh};
            for (const distance of [12, 24, 40, 60, 90, 130, 180]) {
                for (let i=0; i<16; i++) {
                    const angle = Math.PI * 2 * i / 16;
                    const cx = x + Math.cos(angle)*distance, cz = z + Math.sin(angle)*distance;
                    if (fits(cx,cz,rw,rh)) return {x:cx,z:cz,width:rw,height:rh};
                }
            }
        }
        // Some source-map town coordinates are outside their named Area
        // (notably Mali). Search the actual outline rather than letting the
        // caption escape the border or silently placing it in another Area.
        const areaAnchor = w._atlas.areaLabels && w._atlas.areaLabels[name];
        const candidates = [];
        if (areaAnchor) candidates.push([areaAnchor.x, areaAnchor.z]);
        for (const ring of rings) for (let i = 0; i < ring.length; i += Math.max(1, Math.floor(ring.length / 100))) {
            const [vx,vz] = ring[i];
            for (const distance of [8, 18, 36]) for (let j=0;j<12;j++) {
                const angle = 2*Math.PI*j/12;
                candidates.push([vx+Math.cos(angle)*distance,vz+Math.sin(angle)*distance]);
            }
        }
        candidates.sort((a,b) => (a[0]-x)**2+(a[1]-z)**2 - ((b[0]-x)**2+(b[1]-z)**2));
        for (const scale of [1,.7,.4,.2,.1]) for (const [cx,cz] of candidates) {
            if (fits(cx,cz,width*scale,height*scale)) return {x:cx,z:cz,width:width*scale,height:height*scale};
        }
        return null;
    },
    /** Resolve flat plaques and fixed shield geometry on pointer events. */
    pickCityPlaque(ray, maxDistance = Infinity) {
        if (!ray) return null;
        let best = null, distance = maxDistance;
        for (const p of ray.direction.y ? this.pickLabels : []) {
            const t = (p.y - ray.origin.y) / ray.direction.y;
            if (t < 0 || t >= distance) continue;
            const x = ray.origin.x + ray.direction.x*t;
            const z = ray.origin.z + ray.direction.z*t;
            if (Math.abs(x-p.x) <= p.width/2 && Math.abs(z-p.z) <= p.height/2) {
                distance = t; best = { meta: p.meta, distance: t };
            }
        }
        // Intersect the near face of each fixed shield prism. The small
        // vassal shield projects farther from the city than the main shield.
        for (const p of this.pickShields) {
            if (Math.abs(ray.direction.z) < 1e-8) continue;
            const faceZ = p.z + (ray.direction.z > 0 ? -p.depth : p.depth);
            const t = (faceZ - ray.origin.z) / ray.direction.z;
            if (t < 0 || t >= distance) continue;
            const x = (ray.origin.x + ray.direction.x*t - p.x) / p.size;
            const y = (ray.origin.y + ray.direction.y*t - p.y) / p.size;
            // Width follows the tapered shield rather than its transparent quad.
            const halfWidth = y >= -.06 ? .36 : y >= -.25 ? .36 - (-.06-y)*(.06/.19)
                : y >= -.39 ? .30 - (-.25-y)*(.12/.14) : .18 - (-.39-y)*1.8;
            if (y >= -.49 && y <= .44 && Math.abs(x) <= halfWidth) {
                distance=t; best={meta:p.meta,distance:t};
            }
        }
        return best;
    },
    // Each batch has its own bounding box, so Babylon can frustum-cull it.
    update() {
        const w = this.world, radius = w.camera.radius;
        const levels = [2300, 3200, 4200, 4600, 4800, 5600, 5800, 7400, 8600, 10200, 12500, 13500].map(v => radius < v ? 1 : 0).join('');
        // Distant overview cities shrink with zoom; label geometry follows the
        // step-quantized zoom level (see EUWorld3D._overviewZoomLevel), not the
        // continuous camera scale — a merged batch must never rebuild just
        // because the camera drifted.
        const ovLevel = typeof w._overviewZoomLevel === 'function' ? w._overviewZoomLevel() : 0;
        const distantScale = rec => rec.root && rec.root.scaling ? rec.root.scaling.x : 1;
        const sig = [levels, ovLevel, w._labelsOn, w._schematic, w._lobby, w._layer, w._selection, w._selectionArea,
            w._hoverName, [...w._moveNames].join('|'), w._highlight && w._highlight.id].join(':');
        if (!this.dirty && this.signature === sig) return;
        // Zooming crosses radius bands several times a second; rebuilding every
        // batch per crossing hitches the camera. Coalesce band-only changes to
        // at most one rebuild per 120ms (dirty content, e.g. an ownership
        // change, still rebuilds immediately).
        if (!this.dirty) {
            const now = Date.now();
            if (this._lastBuildAt && now - this._lastBuildAt < 120) return;
            this._lastBuildAt = now;
        }
        this.signature = sig; this.dirty = false;
        for (const m of this.batches) m.dispose();
        this.batches = [];
        this.pickLabels = [];
        this.pickShields = [];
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
        const addPlaqueSides = (rec, x, z, width, height, bottom, top, meta) => {
            const key = 'plaqueSides:' + Math.floor(x / 6000) + ':' + Math.floor(z / 6000);
            let g = groups.get(key);
            if (!g) groups.set(key, g = { mat: w._mat('cityPlaqueEdge', '#182723'), positions: [], normals: [], uvs: [], indices: [], faces: [] });
            const l=x-width/2, r=x+width/2, b=z-height/2, t=z+height/2;
            for (const [ax,az,bx,bz,nx,nz] of [[l,b,r,b,0,-1],[r,b,r,t,1,0],[r,t,l,t,0,1],[l,t,l,b,-1,0]]) {
                const n = g.positions.length/3;
                g.positions.push(ax,bottom,az,bx,bottom,bz,bx,top,bz,ax,top,az);
                for(let i=0;i<4;i++) { g.normals.push(nx,0,nz); }
                g.uvs.push(0,0,1,0,1,1,0,1);
                g.indices.push(n,n+1,n+2,n,n+2,n+3); g.faces.push(meta,meta);
            }
        };
        // Fixed upright shield prisms, batched by material and map tile.
        const addCityShield = (rec, realm, size, centerY, depth, meta, offsetX = 0) => {
            const coat = this.coatMaterial(realm), x=rec.x+offsetX, z=rec.z;
            this.pickShields.push({x,z,y:centerY,size,depth:depth/2+.12,meta});
            const tile = ':' + Math.floor(x/6000) + ':' + Math.floor(z/6000);
            const group = (key, mat) => {
                key += tile;
                let g=groups.get(key);
                if (!g) groups.set(key,g={mat,positions:[],normals:[],uvs:[],indices:[],faces:[],shield:true});
                return g;
            };
            const body=group('cityShieldBody',w._mat('cityShieldEdge','#82663d'));
            const outline=[[-.36,.44],[.36,.44],[.36,-.06],[.30,-.25],[.18,-.39],[0,-.49],[-.18,-.39],[-.30,-.25],[-.36,-.06]];
            const vertex=(g,px,py,pz,nx,ny,nz,u=0,v=0) => {
                g.positions.push(px,py,pz); g.normals.push(nx,ny,nz); g.uvs.push(u,v);
            };
            // Babylon front faces wind opposite to their outward normals.
            for (const side of [-1,1]) {
                const zz=z+side*depth/2, base=body.positions.length/3;
                for (const [px,py] of outline) vertex(body,x+px*size,centerY+py*size,zz,0,0,side);
                for(let i=1;i<outline.length-1;i++){
                    body.indices.push(base,base+(side>0?i:i+1),base+(side>0?i+1:i)); body.faces.push(meta);
                }
            }
            for(let i=0;i<outline.length;i++){
                const a=outline[i], b=outline[(i+1)%outline.length], n=body.positions.length/3;
                const dx=b[0]-a[0], dy=b[1]-a[1], len=Math.hypot(dx,dy) || 1;
                for(const [p,zz] of [[a,-depth/2],[b,-depth/2],[b,depth/2],[a,depth/2]])
                    vertex(body,x+p[0]*size,centerY+p[1]*size,z+zz,-dy/len,dx/len,0);
                body.indices.push(n,n+1,n+2,n,n+2,n+3); body.faces.push(meta,meta);
            }
            const face=group('cityShieldCoat'+coat.pageNo,coat.mat), uv=coat.uv;
            for(const side of [-1,1]){
                const n=face.positions.length/3, zz=z+side*(depth/2+.12);
                vertex(face,x-size/2,centerY-size/2,zz,0,0,side,uv[0],uv[1]);
                vertex(face,x+size/2,centerY-size/2,zz,0,0,side,uv[2],uv[1]);
                vertex(face,x+size/2,centerY+size/2,zz,0,0,side,uv[2],uv[3]);
                vertex(face,x-size/2,centerY+size/2,zz,0,0,side,uv[0],uv[3]);
                if(side>0) face.indices.push(n,n+2,n+1,n,n+3,n+2);
                else face.indices.push(n,n+1,n+2,n,n+2,n+3);
                face.faces.push(meta,meta);
            }
        };
        // Reserve city discs, tokens and fixed city captions so Area labels
        // can avoid them without moving the city captions themselves.
        const cells = new Map(), cellSize = 128, occupied = [];
        const cellKeys = box => {
            const keys=[];
            for(let x=Math.floor(box.l/cellSize);x<=Math.floor(box.r/cellSize);x++)
                for(let z=Math.floor(box.b/cellSize);z<=Math.floor(box.t/cellSize);z++) keys.push(x+':'+z);
            return keys;
        };
        const reserve = box => { occupied.push(box); for(const k of cellKeys(box)) { if(!cells.has(k)) cells.set(k,[]); cells.get(k).push(box); } };
        const isFree = box => {
            for(const k of cellKeys(box)) for(const other of cells.get(k) || [])
                if(box.l < other.r && box.r > other.l && box.b < other.t && box.t > other.b) return false;
            return true;
        };
        for (const rec of this.labels) if (rec.province) {
            const ovRec=w._distantOverviewCities && w._distantOverviewCities[rec.province];
            const overview=ovRec && ovRec.visible ? ovRec : null;
            const visible=w._schematic ? !!overview : (overview ? true : !!(w._tiles[rec.province] && w._tiles[rec.province].isVisible));
            if (!visible) continue;
            const r=(overview ? overview.radius * distantScale(overview) : (w._cityRadii[rec.province] || 16)) + 1;
            reserve({l:rec.x-r,r:rec.x+r,b:rec.z-r,t:rec.z+r,kind:'city',id:rec.province});
            const port=w._portTokens && w._portTokens[rec.province];
            if(port) { const pr=r*.48; reserve({l:port.position.x-pr,r:port.position.x+pr,b:port.position.z-pr,t:port.position.z+pr,kind:'port',id:rec.province}); }
        }
        if(w._layer==='political') for(const token of w._areaTokenObstacles || []) {
            const r=token.r+4;
            reserve({l:token.x-r,r:token.x+r,b:token.z-r,t:token.z+r,kind:'token',id:token.area});
        }
        const entries = [];
        for (const rec of this.labels) {
            if (rec.settlement && !w._distantOverviewCities[rec.province]?.visible) continue;
            const pinned = !!(w._lobby && w._preview && rec.province && w._preview.capitals && w._preview.capitals.has(rec.province));
            const inArea = rec.province && w._selectionArea && rec.area === w._selectionArea;
            const important = pinned || rec.province && (rec.province === w._selection || rec.province === w._hoverName || w._moveNames.has(rec.province))
                || rec.areaLabel && rec.area === w._selectionArea
                || w._highlight && (w._highlight.labels || []).includes(rec);
            const cityProv = rec.province && w._map && w._map.provinceByName[rec.province];
            const distantCity = rec.settlement || !!(cityProv && cityProv.board && cityProv.board !== 'europe');
            const lod = distantCity ? true : rec.seaLabel ? (rec.distant ? radius >= 3200 : radius < (w._layer === 'trade' ? 12500 : 10200))
                : rec.areaLabel ? (rec.distant ? radius < 13500 : radius < (w._schematic ? 8600 : 4800))
                : rec.capital ? radius < (w._lobby ? 7400 : 5600)
                : rec.major ? radius < (inArea ? 5800 : 4200) : radius < (inArea ? 4600 : 2300);
            let showLabel = w._labelsOn && (lod || important) && !(w._schematic && rec.province && !pinned && !distantCity);
            if (w._lobby) {
                if (!rec.province || !w._preview) showLabel = false;
                else {
                    const row=w._ownerRows && w._ownerRows.get(rec.province), p=w._map.provinceByName[rec.province];
                    const owner=w._displayOwnerOf(rec.province,row ? EUPresentation.owner(row) : p && p.owner);
                    if (!owner || owner === 'inactive' || !w._preview.realms.has(owner)) showLabel=false;
                }
            }
            const ovRecL = distantCity && w._distantOverviewCities && w._distantOverviewCities[rec.province];
            const ovR = ovRecL ? ovRecL.radius * distantScale(ovRecL) : 0;
            let height = rec.seaLabel ? (rec.distant ? 56 : 31)
                : rec.areaLabel ? (rec.distant ? 34 : 26) : distantCity ? Math.max(34, Math.round(ovR * .5)) : rec.capital ? 21 : 18;
            let width=height*rec.cellWidth/32;
            // A capital pinned in the lobby is named above any zoom level:
            // keep its plaque a readable size on screen instead of letting
            // the fixed world height shrink to a few pixels at lobby zoom.
            if (pinned && rec.province) {
                height = Math.max(height, Math.min(420, radius * .0105));
                width = height * rec.cellWidth / 32;
            }
            const southR = ovR || (w._cityRadii[rec.province] || 16);
            let x=rec.x, z=rec.province ? rec.z-southR-height/2-2 : rec.z;
            if (rec.areaLabel && showLabel) {
                const key=[rec.text,x,z,width,height].join(':');
                if(rec.layoutKey!==key) { rec.layoutKey=key; rec.layout=this.fitInArea(rec,x,z,width,height); }
                if(!rec.layout) showLabel=false; else ({x,z,width,height}=rec.layout);
            }
            const st=rec.status || {};
            const icons=[st.war,st.occupiedBy,st.unrest || st.rebel].filter(Boolean).length;
            const extra=rec.province ? height*.9*icons : 0;
            entries.push({rec,x,z,width,height,extra,showLabel,important});
        }
        const layoutBoxes=[];
        // City names always remain immediately south of their own city, even
        // when a border, another label or a token overlaps that position.
        for(const e of entries) if(e.showLabel && e.rec.province) {
            const box={l:e.x-e.width/2-4,r:e.x+e.width/2+e.extra+4,b:e.z-e.height/2-4,t:e.z+e.height/2+4,
                kind:'cityLabel',id:e.rec.province};
            reserve(box); layoutBoxes.push(box);
        }
        const ordered=entries.filter(e=>e.showLabel && e.rec.areaLabel)
            .sort((a,b)=>Number(!!b.important)-Number(!!a.important) || a.rec.index-b.rec.index);
        const offsets=[[0,0]];
        for(let d=8;d<=600;d+=8) for(let i=0;i<16;i++) {
            const a=2*Math.PI*i/16;
            offsets.push([Math.cos(a)*d,Math.sin(a)*d]);
        }
        for(const e of ordered) {
            const baseX=e.x, baseZ=e.z;
            let placed=false;
            // Prefer the Area itself; if overcrowded, use nearby free board
            // space instead of covering a token or dropping its name.
            for(const withinArea of e.rec.areaLabel ? [true,false] : [false]) {
                for(const [dx,dz] of offsets) {
                    const x=baseX+dx,z=baseZ+dz;
                    const box={l:x-e.width/2-4,r:x+e.width/2+e.extra+4,b:z-e.height/2-4,t:z+e.height/2+4,
                        kind:e.rec.province ? 'cityLabel' : 'areaLabel',id:e.rec.province || e.rec.area};
                    if(!isFree(box)) continue;
                    if(withinArea && ![[box.l,box.b],[box.r,box.b],[box.l,box.t],[box.r,box.t]].every(p=>w._insideArea(e.rec.area,p[0],p[1]))) continue;
                    e.x=x;e.z=z;reserve(box);layoutBoxes.push(box);placed=true;break;
                }
                if(placed) break;
            }
            if(!placed) e.showLabel=false;
        }
        this.layoutObstacles=occupied;
        this.layoutBoxes=layoutBoxes;
        for (const entry of entries) {
            const {rec,showLabel}=entry;
            let {x,z,width,height}=entry;
            const i=rec.index%512, col=i%8, row=Math.floor(i/8);
            const uv=[(col*256+rec.cellLeft)/2048,1-(row+1)/64,(col*256+rec.cellLeft+rec.cellWidth)/2048,1-row/64];
            const surfaceY = rec.seaLabel ? (rec.closed ? 1.85 : -4.7) : (w._layer === 'hre' ? 34.45 : 32.55);
            const meta = rec.settlement ? {kind:'area', name:rec.area} : rec.province ? { kind: 'province', name: rec.province } : rec.areaLabel ? { kind: 'area', name: rec.area } : null;
            if (showLabel) {
                if (rec.province) {
                    addPlaqueSides(rec, x, z, width, height, surfaceY, surfaceY + 2.6, meta);
                    this.pickLabels.push({ x, z, width, height, y: surfaceY + 2.63, meta });
                }
                const page = this.page(rec.index), pageNo = Math.floor(rec.index / 512);
                addQuad((rec.province ? 'city' : rec.seaLabel ? 'sea' : 'p') + pageNo,
                    page.mat, rec, x, z, width, height, surfaceY + (rec.province ? 2.63 : 0), uv, meta);
            }
                // A vassal town can carry no displayed owner of its own (a
                // Realm's closed land sends no owner row): the overlord pair
                // on its status must still draw, exactly as on owned towns.
                const statusPair = rec.status && (rec.status.overlord || rec.status.vassalRealm) ? rec.status : null;
                if (rec.province && (rec.owner || statusPair)) {
                    const ovRec = w._distantOverviewCities && w._distantOverviewCities[rec.province];
                    const overview = ovRec && ovRec.visible ? ovRec : null;
                    const visible = w._schematic ? !!overview : (overview ? true : !!(w._tiles[rec.province] && w._tiles[rec.province].isVisible));
                    if (visible) {
                        const radius = overview ? overview.radius * distantScale(overview) : (w._cityRadii[rec.province] || 16);
                        const size = radius * (rec.capital ? .7 : rec.major || overview?.territory?.size ? .67 : .62);
                        const roof = (overview ? 46 : 37) + size * 2.1;
                        // A vassal town flies the suzerain's big coat; the
                        // vassal's own mark is the round disc medallion drawn
                        // with the disc tokens below (never a small
                        // rectangular shield under the banner).
                        const pairOwner = rec.owner || (statusPair && (statusPair.overlord || statusPair.vassalRealm)) || null;
                        const pair = typeof EUPresentation.shieldPair === 'function'
                            ? EUPresentation.shieldPair(pairOwner, rec.status)
                            : { big: pairOwner, small: null };
                    const shieldSize = radius * 1.45;
                    // The main shield is mounted over the city itself, not on a flagpole.
                    const centerY = roof + shieldSize * .12;
                    addCityShield(rec, pair.big, shieldSize, centerY, radius*.16,
                        {kind:'realm',id:pair.big});
                    // A vassal town: the vassal's own half-size shield hangs at
                    // the suzerain's shield's bottom-right corner, beside it —
                    // the disc medallion below stays the pedestal mark.
                    if (pair.small) {
                        const smallSize = shieldSize * .5;
                        addCityShield(rec, pair.small, smallSize, centerY - shieldSize * .30, radius*.08,
                            {kind:'realm',id:pair.small}, shieldSize * .56);
                    }

                }
            }
            { const ovRec2 = w._distantOverviewCities && w._distantOverviewCities[rec.province];
              const ov2 = ovRec2 && ovRec2.visible ? ovRec2 : null;
              const ovS2 = ov2 ? distantScale(ov2) : 0;
            if (rec.province && (!w._schematic || ov2) && w._tiles[rec.province] && w._tiles[rec.province].isVisible) {
                for (const slot of w._cityDiscLayout(rec) || []) {
                    if (!slot.realm) continue;
                    const role = slot.kind === 'overlord' ? 6 : slot.kind === 'ally' ? 7 : slot.kind === 'marriage' ? 9 : null;
                    const coatMeta = { kind: 'realm', id: slot.realm };
                    // The vassal mark is a round medallion; every other disc
                    // token shows the realm coat as printed.
                    const round = slot.kind === 'vassal';
                    const coat = round ? this.medallionMaterial(slot.realm) : this.coatMaterial(slot.realm);
                    addQuad(round ? 'vassalMedallion' : 'c' + coat.pageNo, coat.mat, rec, slot.x, slot.z, slot.diameter, slot.diameter, ov2 ? 39 + 7.4 * ovS2 : 37.18, coat.uv, coatMeta);
                    if (role != null) addQuad('status', this.statusMat, rec, slot.x + slot.diameter * .34, slot.z - slot.diameter * .34,
                        slot.diameter * .42, slot.diameter * .42, ov2 ? 39 + 7.48 * ovS2 : 37.26, [role / 16, 0, (role + 1) / 16, 1], coatMeta);
                }
                const st = rec.status || {};
                // Gold and manpower are physical tokens on the city disc, not
                // duplicated as floating badges next to its name.
                const icons = [st.war && 0, st.occupiedBy && 2,
                    (st.unrest || st.rebel) && (st.rebel ? 4 : 3)].filter(v => v !== /** @type {any} */ (false) && v != null);
                if (showLabel) icons.forEach((icon, j) => {
                    const size = height * .9, cx = x + width / 2 + size * (.55 + j);
                    // Each badge quad carries its own hover meta: a 1 s dwell on
                    // the mark explains the mark, not the whole city.
                    const badge = icon === 0 ? 'war' : icon === 2 ? 'occupation' : icon === 4 ? 'rebel' : 'unrest';
                    addQuad('cityStatus', this.statusMat, rec, cx, z, size, size, surfaceY + 2.7,
                        [icon / 16, 0, (icon + 1) / 16, 1], { ...meta, cityBadge: badge, badgeRealm: icon === 2 ? st.occupiedBy : null });
                });

            }
            }
        }
        for (const [key, g] of groups) {
            const mesh = new BABYLON.Mesh('boardLabels:' + key, w.scene), data = new BABYLON.VertexData();
            data.positions = g.positions; data.normals = g.normals; data.uvs = g.uvs; data.indices = g.indices;
            data.applyToMesh(mesh);
            mesh.material = g.mat;
            if (/^city(?:\d|Status:|Seat:)/.test(key) || key.startsWith('plaqueSides:')) mesh.renderingGroupId = 1;
            mesh.isPickable = !g.shield && !key.startsWith('sea');
            mesh.metadata = mesh.isPickable ? { kind: 'boardLabelBatch', faces: g.faces } : null;
            this.batches.push(mesh);
        }
    },
};
