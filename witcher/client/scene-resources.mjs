// Dynamic figures, tokens, ships and island tiles own their materials and textures. Dispose the
// whole tree, including those resources; Babylon keeps shared internal textures reference-counted.
export function disposeOwned(node) {
    if (node) node.dispose(false, true);
}
