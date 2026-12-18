// Sparse, globally aligned sample coordinates for the terrain grid. Keeping samples aligned to
// image pixels makes adjacent relief regions share their edge vertices even at a coarser LOD.
export function axisSamples(origin, size, step) {
    const last = origin + size - 1;
    const out = [0];
    let at = Math.floor(origin / step) * step + step;
    while (at < last) {
        const local = at - origin;
        if (local > 0) out.push(local);
        at += step;
    }
    if (out[out.length - 1] !== size - 1) out.push(size - 1);
    return out;
}
