// Limit the fill rate on large displays without upscaling smaller canvases.
export function boardScaling(width, height, pixelBudget = 1920 * 1080) {
    return Math.max(1, Math.sqrt(Math.max(0, width) * Math.max(0, height) / pixelBudget));
}
