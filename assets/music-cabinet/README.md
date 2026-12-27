# Music cabinet

The walnut shell measures 0.882 × 0.945 × 0.530 m, including the recessed base. Its origin is the center of the top surface, with X to the right, Y up and Z toward the viewer. The turntable uses this surface for support.

The portfolio owner supplied the three reference photographs. The build traces 23 individual spines in the 1024 × 2048 collection atlas. Each entry in `albums` gives the left and right pixel coordinates and the row at the top and bottom, followed by thickness and front placement in millimeters and lean in degrees. The corresponding `inks` entry tints the paper. These are visual estimates from the reference.

The jackets have rounded bindings, folded shoulders and bowed sides. Wider gatefolds use a double fold. A 300 mm disc protrudes from the open Invaders Must Die jacket. The separate record that leans against the cabinet belongs to the workstation scene.

## Rebuild

Run from the project root using Blender 4.2 and Python with Pillow and NumPy.

1. Run `python assets/music-cabinet/prepare_textures.py` only if a reference photograph has changed.
2. Run `blender --background --factory-startup --python-exit-code 1 --python assets/music-cabinet/build_cabinet.py` to write the packed Blender file, GLB and overview render.
3. Run `python -c 'from assets.optimize_workstation_textures import COLOR_MAPS, MODELS, optimize; optimize(MODELS / "music-cabinet.glb", COLOR_MAPS["music-cabinet"])'` to limit the embedded walnut and spine textures to 1024 pixels.
4. Run `node scripts/check-workstation.mjs` to check the shelf clearances, exposed disc and turntable support.

The runtime GLB batches the cabinet into five meshes by material. The wood repeats every 0.42 × 0.84 m. The paper and record use vertex colors, and all three JPEG textures are embedded.
