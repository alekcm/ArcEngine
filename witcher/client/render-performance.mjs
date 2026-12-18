// Limit the fill rate on large displays without upscaling smaller canvases.
export function boardScaling(width, height, pixelBudget = 1920 * 1080) {
    return Math.max(1, Math.sqrt(Math.max(0, width) * Math.max(0, height) / pixelBudget));
}

// Preserve full relief on discrete GPUs; use a coarser, seam-aligned terrain mesh only when the
// browser actually selected an integrated/software adapter. The painted map texture stays full res.
export function reliefStepForAdapter(renderer = '') {
    return /intel|uhd graphics|iris|llvmpipe|swiftshader/i.test(renderer) ? 6 : 3;
}
