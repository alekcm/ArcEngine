// Placement is computed in the map's image pixels, independently of rendering or game rules.
// A figure is treated as a circular footprint; painted action plaques and 3D buildings are
// protected even when the active camera is rotated.
export function intersectsCircleRect(x, y, r, rect) {
    const dx = Math.max(rect.x0 - x, 0, x - rect.x1);
    const dy = Math.max(rect.y0 - y, 0, y - rect.y1);
    return dx * dx + dy * dy < r * r;
}

/** `preferDir`: +1 prefers spots right of the anchor, -1 left of it (0 = no preference).
 *  Wrong-side spots pay a per-pixel penalty — strong enough to keep the figure on the free
 *  side of a city banner, weak enough that collisions (10000 each) still dominate.
 *  `minDist` lets a caller hug a banner tail closely instead of standing well clear of it. */
export function chooseFigureSpot(anchor, radius, obstacles, bounds, preferDir = 0, minDist = 120) {
    let best = null;
    // Search nearby in all directions, preferring a clear spot on the landward side.  A weighted
    // fallback still returns a point in exceptionally crowded areas rather than hiding a model.
    for (let distance = minDist; distance <= 740 && (!best || distance <= best.score); distance += 20) for (let i = 0; i < 48; i++) {
        const a = i * Math.PI * 2 / 48;
        const x = anchor[0] + Math.cos(a) * distance, y = anchor[1] + Math.sin(a) * distance;
        if (x - radius < bounds.x0 || x + radius > bounds.x1 || y - radius < bounds.y0 || y + radius > bounds.y1) continue;
        let collisions = 0;
        for (const o of obstacles) {
            if (o.x0 != null ? intersectsCircleRect(x, y, radius, o) : Math.hypot(x - o.x, y - o.y) < radius + o.r) collisions++;
        }
        const wrongSide = preferDir ? Math.max(0, -(x - anchor[0]) * preferDir) : 0;
        const score = collisions * 10000 + distance + Math.abs(y - anchor[1]) * 0.08 + wrongSide * 2;
        if (!best || score < best.score) best = { x, y, score, collisions };
    }
    return best || { x: anchor[0], y: anchor[1], collisions: -1 };
}
