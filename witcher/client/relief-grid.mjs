// Globally aligned terrain samples preserve shared edges between adjacent relief patches.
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
