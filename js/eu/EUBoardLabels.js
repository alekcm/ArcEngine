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
        this.areaGeometry = new Map();
        this.rotatingMaterials = new Map();
        this.pickLabels = [];
        this.pickShields = [];
        if (this.rotationObserver) world.scene.onBeforeCameraRenderObservable.remove(this.rotationObserver);
        this.rotationObserver = world.scene.onBeforeCameraRenderObservable.add(() => this.updateRotation());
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
            // The texture covers the entire solid top: transparent margins used
            // to expose the brown side material and make the face look cut off.
            ctx.fillStyle = rec.capital ? '#f5e1b1' : '#ebe0bf';
            ctx.fillRect(x + left, y, cellWidth, 32);
            ctx.strokeStyle = rec.capital ? '#8f6c39' : '#9a8760';
            ctx.lineWidth = 1.4; ctx.strokeRect(x + left + 1, y + 1, cellWidth - 2, 30);
            ctx.fillStyle = 'rgba(255,251,231,.48)';
            ctx.fillRect(x + left + 4, y + 3, cellWidth - 8, 1);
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
    /** Fit the complete cartouche inside its Area outline, not just its
     * anchor. Check every polygon edge so concave borders and holes cannot cut
     * through an apparently valid rectangle. Calculated only on layout/text changes. */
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
    /** Fit a plaque's rotating bounding circle inside its Area and outside all
     * city discs, without re-running layout when the camera moves. */
    fitOrbit(rec, layout) {
        const w = this.world, name = w._atlasAreaName ? (w._atlasAreaName(rec.area) || rec.area) : rec.area;
        const geom = this.areaGeometry.get(name);
        if (!geom || !layout || layout.unchecked) return layout && { ...layout, anchorX: rec.x, anchorZ: rec.z };
        const clearance = (x,z) => {
            if (!w._insideArea(name,x,z)) return 0;
            let best = Infinity;
            for (const e of geom.edges) {
                const dx=e.bx-e.ax, dz=e.bz-e.az, length=dx*dx+dz*dz;
                const t=length ? Math.max(0,Math.min(1,((x-e.ax)*dx+(z-e.az)*dz)/length)) : 0;
                const ex=x-(e.ax+t*dx), ez=z-(e.az+t*dz);
                best=Math.min(best,ex*ex+ez*ez);
            }
            return Math.sqrt(best);
        };
        const cityRadius = w._cityRadii[rec.province] || 16;
        const desiredX=rec.x, desiredZ=rec.z-cityRadius-layout.height/2-6;
        // Rotate about the plaque centre. Its bounding circle then remains clear
        // of every city disc and the Area boundary at every camera angle.
        const candidates=[[desiredX,desiredZ]];
        for (const d of [10,20,35,55,80,120,180,260]) for(let i=0;i<16;i++) {
            const a=2*Math.PI*i/16;
            candidates.push([desiredX+Math.cos(a)*d,desiredZ+Math.sin(a)*d]);
        }
        candidates.push([layout.x,layout.z]);
        const cities=this.labels.filter(other=>other.province);
        for (const scale of [1,.85,.7,.55,.4,.3,.2,.1]) {
            const width=layout.width*scale, height=layout.height*scale;
            const extent=Math.hypot(width/2,height/2)+1.5;
            for (const [x,z] of candidates) {
                if (clearance(x,z)<extent) continue;
                if (cities.some(city => Math.hypot(city.x-x,city.z-z) < extent+(w._cityRadii[city.province] || 16)+2)) continue;
                return {x,z,width,height,anchorX:x,anchorZ:z};
            }
        }
        return null;
    },
    // A single camera angle is sent to each shared material. The GPU rotates
    // all batched vertices about their own city anchor; no mesh or matrix is
    // updated per town as the camera orbits.
    rotatingMaterial(key, texture, color = [1, 1, 1, 1]) {
        if (this.rotatingMaterials.has(key)) return this.rotatingMaterials.get(key);
        BABYLON.Effect.ShadersStore.boardPlaqueVertexShader = `
            precision highp float;
            attribute vec3 position; attribute vec2 uv; attribute vec2 cityAnchor;
            uniform mat4 worldViewProjection; uniform vec2 cameraRotation;
            varying vec2 vUV;
            void main(void) {
                vec2 d = position.xz - cityAnchor;
                vec2 p = vec2(d.x * cameraRotation.x + d.y * cameraRotation.y,
                              -d.x * cameraRotation.y + d.y * cameraRotation.x) + cityAnchor;
                gl_Position = worldViewProjection * vec4(p.x, position.y, p.y, 1.0);
                vUV = uv;
            }`;
        BABYLON.Effect.ShadersStore.boardPlaqueFragmentShader = `
            precision highp float;
            varying vec2 vUV; uniform sampler2D diffuseSampler;
            uniform float useTexture; uniform vec4 tint;
            void main(void) {
                vec4 c = useTexture > 0.5 ? texture2D(diffuseSampler, vUV) * tint : tint;
                if (c.a < 0.02) discard;
                gl_FragColor = c;
            }`;
        const mat = new BABYLON.ShaderMaterial('rotatingPlaque:' + key, this.world.scene,
            { vertex: 'boardPlaque', fragment: 'boardPlaque' },
            { attributes: ['position','uv','cityAnchor'], uniforms: ['worldViewProjection','cameraRotation','useTexture','tint'],
                samplers: ['diffuseSampler'], needAlphaBlending: !!texture });
        mat.backFaceCulling = false;
        if (texture) mat.setTexture('diffuseSampler', texture);
        mat.setFloat('useTexture', texture ? 1 : 0);
        mat.setColor4('tint', new BABYLON.Color4(...color));
        this.rotatingMaterials.set(key, mat);
        this.updateRotation();
        return mat;
    },
    updateRotation() {
        if (!this.world || !this.world.camera) return;
        const angle = -this.world.camera.alpha - Math.PI / 2;
        if (this._rotationAngle === angle && this._rotationCount === this.rotatingMaterials.size) return;
        this._rotationAngle = angle; this._rotationCount = this.rotatingMaterials.size;
        const rotation = new BABYLON.Vector2(Math.cos(angle), Math.sin(angle));
        for (const mat of this.rotatingMaterials.values()) mat.setVector2('cameraRotation', rotation);
    },
    /** CPU picking is needed only on pointer events: Babylon's CPU mesh does
     * not see vertex-shader displacement. Use the inverse of the same angle. */
    pickCityPlaque(ray, maxDistance = Infinity) {
        if (!ray) return null;
        const angle = -this.world.camera.alpha - Math.PI / 2;
        const c = Math.cos(angle), s = Math.sin(angle);
        let best = null, distance = maxDistance;
        for (const p of ray.direction.y ? this.pickLabels : []) {
            const t = (p.y - ray.origin.y) / ray.direction.y;
            if (t < 0 || t >= distance) continue;
            const dx = ray.origin.x + ray.direction.x*t - p.anchorX;
            const dz = ray.origin.z + ray.direction.z*t - p.anchorZ;
            const x = p.anchorX + dx*c - dz*s, z = p.anchorZ + dx*s + dz*c;
            if (Math.abs(x-p.x) <= p.width/2 && Math.abs(z-p.z) <= p.height/2) {
                distance = t; best = { meta: p.meta, distance: t };
            }
        }
        // Shield batches rotate on the GPU too; intersect the corresponding
        // upright planes in unrotated city coordinates on pointer events.
        for (const p of this.pickShields) {
            const ox=ray.origin.x-p.x, oz=ray.origin.z-p.z;
            const localZ=ox*s+oz*c, dirZ=ray.direction.x*s+ray.direction.z*c;
            if (Math.abs(dirZ)<1e-8) continue;
            const t=(p.depth-localZ)/dirZ;
            if (t<0 || t>=distance) continue;
            const lx=(ox+ray.direction.x*t)*c-(oz+ray.direction.z*t)*s;
            const ly=ray.origin.y+ray.direction.y*t-p.y;
            if (Math.abs(lx)<=p.size*.36 && ly>=-p.size*.49 && ly<=p.size*.44) {
                distance=t; best={meta:p.meta,distance:t};
            }
        }
        return best;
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
        this.pickLabels = [];
        this.pickShields = [];
        const groups = new Map();
        const addQuad = (key, mat, rec, x, z, width, height, y, uv, meta, rotating = false) => {
            // Moderate-sized geographical chunks avoid rendering the entire world at once.
            key += ':' + Math.floor(x / 6000) + ':' + Math.floor(z / 6000);
            let g = groups.get(key);
            if (!g) groups.set(key, g = { mat, positions: [], normals: [], uvs: [], indices: [], faces: [], anchors: [], rotating });
            const n = g.positions.length / 3, l = x - width / 2, r = x + width / 2, b = z - height / 2, t = z + height / 2;
            g.positions.push(l,y,b, r,y,b, r,y,t, l,y,t);
            for (let j=0;j<4;j++) { g.normals.push(0,1,0); if (rotating) g.anchors.push(rec._anchorX, rec._anchorZ); }
            g.uvs.push(uv[0],uv[1], uv[2],uv[1], uv[2],uv[3], uv[0],uv[3]);
            g.indices.push(n,n+2,n+1, n,n+3,n+2);
            g.faces.push(meta, meta);
        };
        const addPlaqueSides = (rec, x, z, width, height, bottom, top, meta) => {
            const key = 'plaqueSides:' + Math.floor(x / 6000) + ':' + Math.floor(z / 6000);
            let g = groups.get(key);
            if (!g) groups.set(key, g = { mat: this.rotatingMaterial('edge', null, [.55,.44,.28,1]), positions: [], normals: [], uvs: [], indices: [], faces: [], anchors: [], rotating: true });
            const l=x-width/2, r=x+width/2, b=z-height/2, t=z+height/2;
            for (const [ax,az,bx,bz,nx,nz] of [[l,b,r,b,0,-1],[r,b,r,t,1,0],[r,t,l,t,0,1],[l,t,l,b,-1,0]]) {
                const n = g.positions.length/3;
                g.positions.push(ax,bottom,az,bx,bottom,bz,bx,top,bz,ax,top,az);
                for(let i=0;i<4;i++) { g.normals.push(nx,0,nz); g.anchors.push(rec._anchorX,rec._anchorZ); }
                g.uvs.push(0,0,1,0,1,1,0,1);
                g.indices.push(n,n+2,n+1,n,n+3,n+2); g.faces.push(meta,meta);
            }
        };
        // Upright enamelled shield prisms, batched and turned toward the camera
        // with the same per-city GPU rotation as the nameplates.
        const addCityShield = (rec, realm, size, centerY, depth, meta) => {
            const coat = this.coatMaterial(realm), x=rec.x, z=rec.z;
            this.pickShields.push({x,z,y:centerY,size,depth:depth/2,meta});
            const tile = ':' + Math.floor(x/6000) + ':' + Math.floor(z/6000);
            const group = (key, mat) => {
                key += tile;
                let g=groups.get(key);
                if (!g) groups.set(key,g={mat,positions:[],normals:[],uvs:[],indices:[],faces:[],anchors:[],rotating:true});
                return g;
            };
            const body=group('cityShieldBody',this.rotatingMaterial('shieldEdge',null,[.51,.40,.24,1]));
            const outline=[[-.36,.44],[.36,.44],[.36,-.06],[.30,-.25],[.18,-.39],[0,-.49],[-.18,-.39],[-.30,-.25],[-.36,-.06]];
            const vertex=(g,px,py,pz,u,v) => {g.positions.push(px,py,pz);g.normals.push(0,0,1);g.uvs.push(u,v);g.anchors.push(x,z);};
            for (const side of [-1,1]) {
                const zz=z+side*depth/2, base=body.positions.length/3;
                for (const [px,py] of outline) vertex(body,x+px*size,centerY+py*size,zz,0,0);
                for(let i=1;i<outline.length-1;i++){body.indices.push(base,base+i,base+i+1);body.faces.push(meta);}
            }
            for(let i=0;i<outline.length;i++){
                const a=outline[i], b=outline[(i+1)%outline.length], n=body.positions.length/3;
                for(const [p,zz] of [[a,-depth/2],[b,-depth/2],[b,depth/2],[a,depth/2]]) vertex(body,x+p[0]*size,centerY+p[1]*size,z+zz,0,0);
                body.indices.push(n,n+1,n+2,n,n+2,n+3);body.faces.push(meta,meta);
            }
            const face=group('cityShieldCoat'+coat.pageNo,this.rotatingMaterial('cityCoat:'+coat.pageNo,coat.mat.diffuseTexture));
            const uv=coat.uv;
            for(const side of [-1,1]){
                const n=face.positions.length/3, zz=z+side*(depth/2+.12);
                vertex(face,x-size/2,centerY-size/2,zz,uv[0],uv[1]);
                vertex(face,x+size/2,centerY-size/2,zz,uv[2],uv[1]);
                vertex(face,x+size/2,centerY+size/2,zz,uv[2],uv[3]);
                vertex(face,x-size/2,centerY+size/2,zz,uv[0],uv[3]);
                face.indices.push(n,n+1,n+2,n,n+2,n+3);face.faces.push(meta,meta);
            }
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
            let showLabel = w._labelsOn && (lod || important) && !(w._schematic && rec.province && !pinned);
            if (w._lobby) {
                if (!rec.province || !w._preview) showLabel = false;
                else {
                    const row = w._ownerRows && w._ownerRows.get(rec.province);
                    const p = w._map.provinceByName[rec.province];
                    const owner = w._displayOwnerOf(rec.province, row ? EUPresentation.owner(row) : p && p.owner);
                    if (!owner || owner === 'inactive' || !w._preview.realms.has(owner)) showLabel = false;
                }
            }
            const i = rec.index % 512, col = i % 8, row = Math.floor(i / 8);
            const uv = [(col * 256 + rec.cellLeft) / 2048, 1 - (row + 1) / 64,
                (col * 256 + rec.cellLeft + rec.cellWidth) / 2048, 1 - row / 64];
            let height = rec.seaLabel ? (rec.distant ? 56 : 31)
                : rec.areaLabel ? (rec.distant ? 34 : 26) : rec.capital ? 21 : 18;
            let width = height * rec.cellWidth / 32;
            let x = rec.x, z = rec.province ? rec.z - (w._cityRadii[rec.province] || 16) - height / 2 - 6 : rec.z;
            if ((rec.province || rec.areaLabel) && showLabel) {
                const layoutKey = [rec.text, x, z, width, height].join(':');
                if (rec.layoutKey !== layoutKey) {
                    rec.layoutKey = layoutKey;
                    const layout = this.fitInArea(rec, x, z, width, height);
                    rec.layout = rec.province ? this.fitOrbit(rec, layout) : layout;
                }
                if (!rec.layout) showLabel = false;
                else {
                    ({ x, z, width, height } = rec.layout);
                    if (rec.province) { rec._anchorX = rec.layout.anchorX; rec._anchorZ = rec.layout.anchorZ; }
                }
            }
            const surfaceY = rec.seaLabel ? (rec.closed ? 1.85 : -4.7) : (w._layer === 'hre' ? 34.45 : 32.55);
            const meta = rec.province ? { kind: 'province', name: rec.province } : rec.areaLabel ? { kind: 'area', name: rec.area } : null;
            if (showLabel) {
                if (rec.province) {
                    addPlaqueSides(rec, x, z, width, height, surfaceY, surfaceY + 2.6, meta);
                    this.pickLabels.push({ x, z, width, height, y: surfaceY + 2.63, anchorX: rec._anchorX, anchorZ: rec._anchorZ, meta });
                }
                const page = this.page(rec.index), pageNo = Math.floor(rec.index / 512);
                addQuad((rec.province ? 'rot' : rec.seaLabel ? 'sea' : 'p') + pageNo,
                    rec.province ? this.rotatingMaterial('names:' + pageNo, page.tex) : page.mat,
                    rec, x, z, width, height, surfaceY + (rec.province ? 2.63 : 0), uv, meta, !!rec.province);
            }
            if (rec.province && rec.owner) {
                const overview = w._schematic && w._distantOverviewCities && w._distantOverviewCities[rec.province];
                const visible = w._schematic ? !!(overview && overview.visible) : !!(w._tiles[rec.province] && w._tiles[rec.province].isVisible);
                if (visible) {
                    const radius = overview ? overview.radius : (w._cityRadii[rec.province] || 16);
                    const size = radius * (rec.capital ? .7 : rec.major ? .67 : .62);
                    const roof = (overview ? 46 : 37) + size * 2.1;
                    const overlord = rec.status && rec.status.overlord;
                    const shieldSize = radius * 1.45;
                    // The main shield is mounted over the city itself, not on a flagpole.
                    const centerY = roof + shieldSize * .12;
                    addCityShield(rec, overlord || rec.owner, shieldSize, centerY, radius*.16,
                        {kind:'realm',id:overlord || rec.owner});
                    if (overlord) addCityShield(rec, rec.owner, shieldSize*.43,
                        centerY-shieldSize*.38, radius*.30, {kind:'realm',id:rec.owner});

                }
            }
            if (rec.province && !w._schematic && w._tiles[rec.province] && w._tiles[rec.province].isVisible) {
                for (const slot of w._cityDiscLayout(rec) || []) {
                    if (!slot.realm) continue;
                    const role = slot.kind === 'overlord' ? 6 : slot.kind === 'ally' ? 7 : slot.kind === 'marriage' ? 9 : null;
                    const coat = this.coatMaterial(slot.realm), coatMeta = { kind: 'realm', id: slot.realm };
                    addQuad('c' + coat.pageNo, coat.mat, rec, slot.x, slot.z, slot.diameter, slot.diameter, 37.18, coat.uv, coatMeta);
                    if (role != null) addQuad('status', this.statusMat, rec, slot.x + slot.diameter * .34, slot.z - slot.diameter * .34,
                        slot.diameter * .42, slot.diameter * .42, 37.26, [role / 16, 0, (role + 1) / 16, 1], coatMeta);
                }
                const st = rec.status || {};
                // Gold and manpower are physical tokens on the city disc, not
                // duplicated as floating badges next to its name.
                const icons = [st.war && 0, st.siege && 1, st.occupiedBy && 2,
                    (st.unrest || st.rebel) && (st.rebel ? 4 : 3)].filter(v => v !== false && v != null);
                if (showLabel) icons.forEach((icon, j) => {
                    const size = height * .9, cx = x + width / 2 + size * (.55 + j);
                    addQuad('rotStatus', this.rotatingMaterial('status', this.statusMat.diffuseTexture), rec, cx, z, size, size, surfaceY + 2.7,
                        [icon / 16, 0, (icon + 1) / 16, 1], meta, true);
                });
                if (showLabel && st.seat && st.seat.name) {
                    const seatWidth = height * 3, cx = x + width / 2 + height * (.9 * icons.length) + seatWidth / 2 + 3;
                    const seatMat = this.seatMaterial(st.seat);
                    addQuad('rotSeat:' + st.seat.name + ':' + !!st.seat.bot, this.rotatingMaterial('seat:' + st.seat.name + ':' + !!st.seat.bot, seatMat.diffuseTexture), rec,
                        cx, z, seatWidth, height * .8, surfaceY + 2.7, [0,0,1,1], meta, true);
                }
            }
        }
        for (const [key, g] of groups) {
            const mesh = new BABYLON.Mesh('boardLabels:' + key, w.scene), data = new BABYLON.VertexData();
            data.positions = g.positions; data.normals = g.normals; data.uvs = g.uvs; data.indices = g.indices;
            data.applyToMesh(mesh);
            if (g.rotating) {
                mesh.setVerticesData('cityAnchor', g.anchors, false, 2);
                const bounds = mesh.getBoundingInfo().boundingBox;
                const pad = new BABYLON.Vector3(500, 0, 500);
                mesh.setBoundingInfo(new BABYLON.BoundingInfo(bounds.minimum.subtract(pad), bounds.maximum.add(pad)));
            }
            mesh.material = g.mat;
            mesh.isPickable = !g.rotating && !key.startsWith('sea');
            mesh.metadata = mesh.isPickable ? { kind: 'boardLabelBatch', faces: g.faces } : null;
            this.batches.push(mesh);
        }
    },
};
