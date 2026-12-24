# Hands B

The left and right hands use separate skeletons. Each finger has three joints. The thumb has a separate opposition joint and two phalanges. The hand and cuff share a skin. Vertex RGB stores the base colour and ambient occlusion. Alpha controls how much of the moving thumb shadow reaches the surface.

## Rebuild

Run from the repository root with Python 3, NumPy, SciPy and the project's Node dependencies installed.

```sh
python3 -B assets/hands-b/build.py
node scripts/check-monitor.mjs assets/hands-b/verify.ts
```

The generator works in millimetres. `anatomy.py` shapes the fingers and palm, models fingertip compression and assigns skin weights. `surface.py` builds the topology and writes the glTF skin and bind matrices. `build.py` adds the fabric and exports the left and right grips to `public/glbs/hands-b`.

Runtime joint angles and the thumb contact curve live in `src/components/Hands/b/index.ts`. The geometry test reads the exported skeletons and checks the joints, grip silhouette, print clearance on all three pages, cabinet, phone body, buttons and screen. The shared test in `scripts/check-hands.ts` also checks the camera and grip at multiple aspect ratios.
