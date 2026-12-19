# Headless viewer

There is no browser in this environment, so the board is rendered by hand: the real scene graph is
built on a Babylon `NullEngine` (the same `Board` and `Relief` the game uses) and rasterized in
plain JavaScript. It exists to look at the 3D scene; the game never loads any of it.

```
node witcher/tools/headless/prep.mjs          # after every edit of witcher/client/*.js
node witcher/tools/headless/build.mjs         # all views -> .gen/out/*.png
node witcher/tools/headless/build.mjs low     # one view: home | top | low | mid | zoom
```

* `W=1600 H=1000` — image size (default 1280×820).
* `EMPTY=1` — the bare board, no miniatures, monsters or tokens.
* `SHADOW=0.6` / `NOSHADOW=1` — how dark the sun's shadows are.
* `HIDE=loc_,road SOLO=relief_terrain` — switch meshes off by name prefix.
* `PROBE=1` — print the pixel under each `opts.probe` entry.
* `DUMP=1` — also paint the procedural surface (the fallback palette of `relief.js`).

Files: `render.mjs` (scene walk + rasterizer), `dom.mjs` (the 2D canvas Babylon draws its dynamic
textures on), `dump2.mjs` (canvas → PNG), `vendor/jpeg.mjs` (the JPEG decoder, so the board scan can
be sampled; see `vendor/LICENSE-jpeg.txt`).

## What the rasterizer has to reproduce from Babylon

These were all wrong once and each of them lied about the scene — keep them:

* `NullEngine` reports no texture size, so `DynamicTexture` would resize the painted canvas to
  512²; `build.mjs` forces `width/height` on the internal texture.
* Mip level comes from the texture's own width (`sampler.width`), not a global.
* Two-sided materials (`backFaceCulling = false`) get the normal flipped towards the eye, as
  Babylon's `twoSidedLighting` does.
* Transparent decals (`alpha`/`opacityTexture`) cast no shadow.
* The 2D canvas keeps its backing store in step with `width`/`height` (`sync()` in `dom.mjs`).
* `CreatePlane` + `DOUBLESIDE` is two coincident quads: the game must not use it for a sign, the
  copies fight for depth.
