# Monster Juiced Mango Loco 500 ml

The workstation can measures 66 mm across and 168 mm tall. These are nominal modeling dimensions for a 500 ml can. Blender uses Z up. The glTF export uses Y up, with the label facing +Z and the base at Y=0.

The three meshes total 2,784 triangles. The printed body, domed base and rolled rim retain their silhouettes. A recessed disk carries the lid detail on 48 triangles. `bake_lid.py` models the stamped recess, double score, flat pull tab and rivet as a height field using the supplied top view as a reference. It bakes two 256 × 256 textures, a tangent-space normal map and a packed map with occlusion in red, roughness in green and metalness in blue. The workstation supplies the reflections at runtime.

Each row of `body_profile` gives the radius and height in meters, the vertical coordinate from the top of the artwork and the horizontal UV adjustment. The adjustment widens the claw near the front while keeping the rear seam closed.

## Artwork provenance

- Official reference: https://www.monsterenergy.com/sk-sk/energy-drinks/juiced-monster/mango-loco/
- Downloaded front packshot: https://web-assests.monsterenergy.com/mnst/b0338fe0-f091-4fb5-939f-753435b7b9ed.png
- `official-packshot.png` retains the reference unmodified.
- `label.png` is a 1536 × 1024 reconstructed wrap made with the built-in image generation tool from that reference. It is not an official flattened production label. The rear artwork is decorative reconstruction, without invented nutrition or ingredient text. Branding and original artwork belong to their respective owners.
- `texture-prompt.txt` preserves the generation prompt.

## Files and rebuilding

`monster-mango-loco.blend` contains the packed textures and studio lights. The adjacent GLB contains the full-resolution artwork and the baked lid. The runtime GLB in `public/glbs/` uses a 768 × 512 JPEG for the label and preserves both lid maps losslessly. `asset-report.json` describes the source export and `import-validation.json` describes the optimized model.

Run from the repository root with Blender and Python with Pillow installed.

```sh
blender -b --python assets/monster-mango-loco/build_can.py
python3 assets/optimize_workstation_textures.py
blender -b --python assets/monster-mango-loco/verify_import.py
```
