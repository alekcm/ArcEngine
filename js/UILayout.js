// UILayout.js — the game's UI layout: every HUD element, placed and styled in the editor (UI tab).
// The editor rewrites the whole file (POST /api/save-ui) — keep the format. Drawn by js/UI.js;
// game code takes an element by id: UI.get('score').setText('10') — and never positions HUD itself.
//   kind — 'text' | 'panel' | 'bar' | 'button'; anchor — one of 9 screen points ('top-left' …
//   'bottom-right'): x, y go from it to the same point of the element (inward from an edge,
//   signed from the center); w, h — px; numbers are px of a screen UI_REF_HEIGHT tall;
//   parent (optional) — id of the element this one sits in: anchor, x, y then count from the
//   parent's box, the parent clips it and hides it together with itself;
//   stretch (optional) — 'h' | 'v' | 'both': fills the container on that axis, x (y) — the inset
//   from both edges, w (h) is ignored;
//   colors — '#rrggbb', '' — none; visible: 0 — hidden until the game calls show().
//   Records go in drawing order: later — on top.
const UI_LAYOUT = [
    { id: 'title', kind: 'text', anchor: 'top-right', x: 12, y: 8, text: "ARCENGINE", fontSize: 16, color: '#ffffff', shadow: '#0b1a24', alpha: 0.6, visible: 1 },
    { id: 'fps', kind: 'text', anchor: 'top-right', x: 12, y: 30, text: "60 fps", fontSize: 12, color: '#ffffff', shadow: '#0b1a24', alpha: 0.5, visible: 1 },
    { id: 'ctrlPanel', kind: 'panel', anchor: 'bottom-left', x: 16, y: 16, w: 252, h: 88, fill: '#10202c', border: '#1e3a4a', radius: 12, alpha: 0.75, visible: 1 },
    { id: 'energyLabel', kind: 'text', anchor: 'top-left', parent: 'ctrlPanel', x: 12, y: 10, text: "ENERGY", fontSize: 12, color: '#8fd7e8', shadow: '#0b1a24', alpha: 1, visible: 1 },
    { id: 'energy', kind: 'bar', anchor: 'top-left', parent: 'ctrlPanel', x: 12, y: 30, w: 228, h: 14, value: 1, color: '#5ad05a', fill: '#0b1a24', border: '', radius: 7, alpha: 1, visible: 1 },
    { id: 'run', kind: 'button', anchor: 'bottom-right', parent: 'ctrlPanel', x: 12, y: 12, w: 92, h: 26, text: "Run", fontSize: 14, color: '#ffffff', fill: '#2a6fb0', border: '#4f9fe0', radius: 7, alpha: 1, visible: 1 },
    { id: 'hintPanel', kind: 'panel', anchor: 'bottom-center', x: 2, y: 26, w: 470, h: 26, fill: '#10202c', border: '#1e3a4a', radius: 13, alpha: 0.7, visible: 1 },
    { id: 'hint', kind: 'text', anchor: 'middle-center', parent: 'hintPanel', x: 0, y: 0, text: "WASD fly  ·  Q / E down / up  ·  RMB look  ·  wheel zoom  ·  R reset", fontSize: 11, color: '#d7e9f5', shadow: '', alpha: 1, visible: 1 },
];
