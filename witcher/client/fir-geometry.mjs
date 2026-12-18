// Crossed triangular planes: a tiny, low-poly evergreen silhouette with only four triangles.
export function crossedFirGeometry(width = 0.075, height = 0.16) {
    const half = width / 2;
    const a = [-half, 0, 0], b = [half, 0, 0], tip = [0, height, 0];
    const c = [0, 0, -half], d = [0, 0, half];
    const tri = (p, q, r) => [...p, ...q, ...r];
    return {
        positions: [
            ...tri(a, b, tip), ...tri(tip, b, a),
            ...tri(c, d, tip), ...tri(tip, d, c),
        ],
        // Duplicate reversed vertices preserve correct normals on the back of each plane.
        indices: Array.from({ length: 12 }, (_, i) => i),
    };
}
