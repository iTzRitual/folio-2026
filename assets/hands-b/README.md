# Hands B

The left and right hands use separate skeletons. Each finger has three joints. The thumb has a separate opposition joint and two phalanges. The hand, nail plates and cuff share a skin. Vertex colours store shading and material masks.

## Rebuild

Run from the repository root with Python 3, NumPy, SciPy and the project's Node dependencies installed.

```sh
python3 -B assets/hands-b/build.py
node scripts/check-monitor.mjs assets/hands-b/verify.ts
```

The generator works in millimetres. `anatomy.py` shapes the fingers, palm, nail plates and skin weights. `surface.py` builds the topology and writes the glTF skin and bind matrices. `build.py` adds the fabric and exports the left and right grips to `public/glbs/hands-b`.

Runtime joint angles and the thumb contact curve live in `src/components/Hands/b/index.ts`. The geometry test reads the exported skeletons and checks the joints, paper, cabinet, phone body, buttons and screen. The shared test in `scripts/check-hands.ts` also checks the camera and grip at multiple aspect ratios.
