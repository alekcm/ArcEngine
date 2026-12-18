// Minimal DOM + 2D canvas for running the board's Babylon code headlessly.
// Just enough of the 2D API that relief.js / board.js / toon.js use; no text shaping.

function makeCanvas(w = 300, h = 150) {
    const cv = {
        width: w, height: h, style: {},
        addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute() { return null; },
        getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: w, height: h, right: w, bottom: h }; },
        focus() {}, toDataURL() { return ''; }, clientWidth: w, clientHeight: h, ownerDocument: null,
        getContext(type) { if (type === '2d') return cv._ctx || (cv._ctx = make2d(cv)); return null; },
    };
    return cv;
}

function make2d(cv) {
    const img = () => { const d = new Uint8ClampedArray(cv.width * cv.height * 4); for (let i = 3; i < d.length; i += 4) d[i] = 255; return d; };
    const state = {
        cv, data: img(), fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', globalAlpha: 1,
        font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
        _path: [], _cur: null, w: cv.width, h: cv.height,
    };
    const parse = (c) => {
        if (typeof c === 'string') {
            let m = /^#([0-9a-f]{6})$/i.exec(c.trim());
            if (m) { const v = parseInt(m[1], 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255, 255]; }
            m = /^#([0-9a-f]{3})$/i.exec(c.trim());
            if (m) { const s = m[1]; return [parseInt(s[0] + s[0], 16), parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), 255]; }
            m = /^rgba?\(([^)]+)\)$/i.exec(c.trim());
            if (m) { const p = m[1].split(',').map(Number); return [p[0] | 0, p[1] | 0, p[2] | 0, p.length > 3 ? Math.round(p[3] * 255) : 255]; }
            m = /^hsla?\(([^)]+)\)$/i.exec(c.trim());
            if (m) {
                const part = m[1].split(','); const hh = parseFloat(part[0]) / 360, ss = parseFloat(part[1]) / 100, ll = parseFloat(part[2]) / 100;
                const a = part.length > 3 ? parseFloat(part[3]) : 1;
                const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss, p = 2 * ll - q;
                const f = (t) => { t = (t + 1) % 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
                return [Math.round(f(hh + 1 / 3) * 255), Math.round(f(hh) * 255), Math.round(f(hh - 1 / 3) * 255), Math.round(a * 255)];
            }
            return [128, 128, 128, 255];
        }
        return [128, 128, 128, 255];
    };
    // A real canvas keeps its backing store in step with width/height; Babylon sets the size after
    // the context exists, so every access goes through sync().
    const sync = () => {
        if (state.w === cv.width && state.h === cv.height) return;
        state.w = cv.width; state.h = cv.height;
        state.data = new Uint8ClampedArray(cv.width * cv.height * 4);
        for (let i = 3; i < state.data.length; i += 4) state.data[i] = 255;
    };
    const blend = (x, y, c) => {
        sync();
        x |= 0; y |= 0;
        if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) return;
        const i = (y * cv.width + x) * 4, a = (c[3] / 255) * state.globalAlpha, d = state.data;
        d[i] = d[i] + (c[0] - d[i]) * a; d[i + 1] = d[i + 1] + (c[1] - d[i + 1]) * a;
        d[i + 2] = d[i + 2] + (c[2] - d[i + 2]) * a; d[i + 3] = 255;
    };
    const rect = (x, y, w, h, c) => {
        for (let yy = Math.round(y); yy < Math.round(y + h); yy++) for (let xx = Math.round(x); xx < Math.round(x + w); xx++) blend(xx, yy, c);
    };
    const line = (x0, y0, x1, y1, c, w) => {
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)) * 2), r = Math.max(0.5, w / 2);
        for (let i = 0; i <= n; i++) {
            const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
            for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
                if (dx * dx + dy * dy <= r * r + 0.25) blend(x + dx, y + dy, c);
            }
        }
    };
    const poly = (pts, c) => {   // even-odd scanline fill
        if (pts.length < 3) return;
        let minY = Infinity, maxY = -Infinity;
        for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
        for (let y = Math.round(minY); y <= Math.round(maxY); y++) {
            const xs = [];
            for (let i = 0; i < pts.length; i++) {
                const a = pts[i], b = pts[(i + 1) % pts.length];
                if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
            }
            xs.sort((p, q) => p - q);
            for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x <= Math.round(xs[i + 1]); x++) blend(x, y, c);
        }
    };
    return {
        canvas: cv,
        set fillStyle(v) { state.fillStyle = v; }, get fillStyle() { return state.fillStyle; },
        set strokeStyle(v) { state.strokeStyle = v; }, get strokeStyle() { return state.strokeStyle; },
        set lineWidth(v) { state.lineWidth = v; }, get lineWidth() { return state.lineWidth; },
        set globalAlpha(v) { state.globalAlpha = v; }, get globalAlpha() { return state.globalAlpha; },
        set font(v) { state.font = v; }, get font() { return state.font; },
        set textAlign(v) { state.textAlign = v; }, get textAlign() { return state.textAlign; },
        set textBaseline(v) { state.textBaseline = v; }, get textBaseline() { return state.textBaseline; },
        set lineCap(v) { state.lineCap = v; }, get lineCap() { return state.lineCap; },
        set imageSmoothingEnabled(v) {}, get imageSmoothingEnabled() { return true; },
        save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, clip() {}, closePath() {},
        setTransform() {}, beginPath() { state._path = []; state._cur = null; },
        moveTo(x, y) { state._cur = [x, y]; state._path.push(state._cur); },
        lineTo(x, y) { if (!state._cur) this.moveTo(x, y); else { state._cur = [x, y]; state._path.push(state._cur); } },
        quadraticCurveTo(cx, cy, x, y) { this.lineTo(x, y); },
        bezierCurveTo(a, b, c, d, x, y) { this.lineTo(x, y); },
        arc(x, y, r, a0, a1) { for (let i = 0; i <= 16; i++) { const a = a0 + (a1 - a0) * i / 16; this.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } },
        ellipse(x, y, rx, ry) { for (let i = 0; i <= 16; i++) { const a = i / 16 * 6.283; this.lineTo(x + Math.cos(a) * rx, y + Math.sin(a) * ry); } },
        rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); },
        fillRect(x, y, w, h) { rect(x, y, w, h, parse(state.fillStyle)); },
        strokeRect(x, y, w, h) { const c = parse(state.strokeStyle), lw = state.lineWidth; line(x, y, x + w, y, c, lw); line(x + w, y, x + w, y + h, c, lw); line(x + w, y + h, x, y + h, c, lw); line(x, y + h, x, y, c, lw); },
        fill() { poly(state._path, parse(state.fillStyle)); },
        stroke() { const c = parse(state.strokeStyle); for (let i = 1; i < state._path.length; i++) line(state._path[i - 1][0], state._path[i - 1][1], state._path[i][0], state._path[i][1], c, state.lineWidth); },
        fillText(txt, x, y, maxW) {
            // crude glyph blocks: enough to see where a label sits and how big it is
            const size = parseFloat(/(\d+)px/.exec(state.font || '')?.[1] || 12);
            const s = String(txt), w = Math.min(maxW || Infinity, s.length * size * 0.55);
            const c = parse(state.fillStyle);
            let x0 = x;
            if (state.textAlign === 'center') x0 = x - w / 2; else if (state.textAlign === 'right') x0 = x - w;
            const y0 = state.textBaseline === 'middle' ? y - size * 0.35 : y - size * 0.8;
            rect(x0, y0, w, size * 0.72, c);
        },
        measureText(t) { const size = parseFloat(/(\d+)px/.exec(state.font || '')?.[1] || 12); return { width: String(t).length * size * 0.55 }; },
        createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
        getImageData(x, y, w, h) {
            sync();
            const out = new Uint8ClampedArray(w * h * 4);
            for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
                const sx = x + i, sy = y + j, si = (sy * cv.width + sx) * 4, di = (j * w + i) * 4;
                if (sx < 0 || sy < 0 || sx >= cv.width || sy >= cv.height) continue;
                out[di] = state.data[si]; out[di + 1] = state.data[si + 1]; out[di + 2] = state.data[si + 2]; out[di + 3] = state.data[si + 3];
            }
            return { width: w, height: h, data: out };
        },
        putImageData(image, dx, dy) {
            sync();
            for (let j = 0; j < image.height; j++) for (let i = 0; i < image.width; i++) {
                const si = (j * image.width + i) * 4, x = dx + i, y = dy + j;
                if (x < 0 || y < 0 || x >= cv.width || y >= cv.height) continue;
                const di = (y * cv.width + x) * 4, s = image.data;
                state.data[di] = s[si]; state.data[di + 1] = s[si + 1]; state.data[di + 2] = s[si + 2]; state.data[di + 3] = s[si + 3];
            }
        },
        drawImage() {},
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; },
        createPattern() { return null; },
        _pixels() { sync(); return state.data; },
    };
}

export function installDom() {
    const doc = {
        createElement(tag) {
            if (tag === 'canvas') return makeCanvas(1, 1);
            if (tag === 'img') return { width: 1, height: 1, addEventListener() {}, set src(v) {}, get src() { return ''; } };
            return { style: {}, appendChild() {}, addEventListener() {}, setAttribute() {}, classList: { add() {}, remove() {}, toggle() {} } };
        },
        createElementNS(ns, tag) { return doc.createElement(tag); },
        addEventListener() {}, removeEventListener() {}, body: { appendChild() {}, style: {} },
        documentElement: { style: {} }, querySelector() { return null; }, querySelectorAll() { return []; },
        getElementById() { return null; }, head: { appendChild() {} }, hidden: false,
    };
    const win = {
        devicePixelRatio: 1, innerWidth: 1600, innerHeight: 1000,
        addEventListener() {}, removeEventListener() {}, requestAnimationFrame(cb) { return setTimeout(() => cb(performance.now()), 16); },
        cancelAnimationFrame(id) { clearTimeout(id); }, setTimeout, clearTimeout, document: doc,
        navigator: { userAgent: 'node', platform: 'linux', languages: ['ru'], maxTouchPoints: 0, onLine: true },
        location: { href: 'http://localhost/', protocol: 'http:', search: '', host: 'localhost' },
        localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
        performance: globalThis.performance, matchMedia() { return { matches: false, addEventListener() {}, addListener() {} }; },
        FocusEvent: class {}, MouseEvent: class {}, WheelEvent: class {}, KeyboardEvent: class {}, Event: class {},
    };
    globalThis.window = win;
    globalThis.document = doc;
    try { Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true }); } catch (e) {}
    globalThis.self = win;
    globalThis.HTMLElement = class {};
    globalThis.HTMLCanvasElement = class {};
    globalThis.OffscreenCanvas = undefined;
    globalThis.Path2D = class { constructor() {} };
    globalThis.requestAnimationFrame = win.requestAnimationFrame;
    globalThis.Image = class { constructor() { this.width = 1; this.height = 1; } };
    globalThis.URL.createObjectURL = () => 'blob:x';
    globalThis.fetch = async () => ({ ok: false, json: async () => null, text: async () => '' });
    if (!globalThis.performance) globalThis.performance = { now: () => Date.now() };
    return { doc, win, makeCanvas };
}
