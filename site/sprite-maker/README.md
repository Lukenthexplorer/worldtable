# Sprite maker

The page at `#sprites`: drop in a picture of a character, get a sprite that walks on the maps.

## Connecting it
1. Copy this folder to `site/sprite-maker/`.
2. Apply `hooks.patch` from inside `site/` with `patch -p1 < sprite-maker/hooks.patch`. It is made against the site files of 22 December, 21:52 UTC, and changes `app.js` (9 small places), `maps.js` (1) and `index.html` (3). If those files have moved on, `apply-hooks.py <site folder>` does the same by matching text, and stops if a line has changed.
3. `cloud/build.js` copies all of `site/`, so the hosted version needs nothing else. The content rules must keep `'wasm-unsafe-eval'` and `img-src data: blob:`.

`tools-mktest.js` is the browser test (main, styles, phone). It uses `tools/shot.js` and needs a few test pictures.

## Files
- `sprite-hooks.js`: always loaded, small. Turns a saved sprite into a sprite-pack record, keyed `my:<id>` in `PACK.by`, and opens the page.
- Loaded only when the page opens: `sprite-core.js` and `sprite-people.js` (copies from the sprite pack's `source/`), `sprite-read.js` (cut-out, finding face, hair and clothes, guessing parts), `sprite-pixel.js` (sprite from the picture itself), `sprite-maker.js` (the page).
- `ai/`: loaded only after a picture is dropped, about 42 MB in all, then kept by the browser. If it can't load, plain backgrounds are still removed in a simpler way.

## Saved data
`sprites/<id>`: `{name, png}`, png being an 8 by 4 sheet with its own colour table, usually 15 to 40 KB. Frames are 96 px (anchor 48, 76), or 128 px (anchor 64, 102) for keim, ogres and trolls; the size is read from the PNG header. A character uses one with `sprite: "my:<id>"`. Saving with a character chosen writes the sprite and the character in one commit, so the server may get the character first.

Pictures are never uploaded.

## Licences of the files passed on
Licence texts are in `ai/LICENSES.txt`.
- `ai/cutout.bin`: U²-Net small model (u2netp) by Xuebin Qin and others, Apache 2.0. From npm `@rmbg/model-u2netp` 0.0.1, unchanged, renamed.
- `ai/ort.js`, `ai/ort-loader.js`, `ai/ort.wasm`: ONNX Runtime Web 1.20.1 by Microsoft, MIT. From npm `onnxruntime-web`, renamed.
- `ai/vision.js`, `ai/vision_wasm_internal.js`, `ai/vision_wasm_internal.wasm`: MediaPipe Tasks Vision 0.10.21 by Google, Apache 2.0. From npm `@mediapipe/tasks-vision`.
- `ai/parts.bin`: MediaPipe SelfieMulticlass (256x256) model by Google, Apache 2.0. From storage.googleapis.com/mediapipe-models, renamed.
