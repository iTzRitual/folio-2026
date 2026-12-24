# Hands C

The two GLBs in `public/glbs/hands-c` contain a continuous skin mesh and a separate ribbed sleeve. The nails are shallow, tinted regions of the fingertip surface. The geometry is authored in millimetres. The paper factory converts to metres once and uses the thumb pad as the pivot. The phone factory keeps the device coordinate system.

## Rebuild

The checked-in assets were generated with Python 3.12, NumPy 2.5.5, SciPy 1.18.1, scikit-image 0.26.0 and fast-simplification 0.2.0. Install the project's Node dependencies and run the following from the repository root.

```sh
python3 -B assets/hands-c/build.py
node scripts/check-monitor.mjs assets/hands-c/check.ts
```

The generator builds the two poses independently. `shape.py` defines the landmarks and contours, `detail.py` shapes the joints and nails, and `knit.py` creates the cuff and sleeve. `rig.py` bakes the joint rotations and surface relaxation into relative position and normal targets. `glb.py` passes the meshes to `assets/pack-grip.mjs` for compression. Vertex RGB stores linear colour with baked occlusion. Alpha distinguishes cloth from skin and softens reflections on the nail beds in `src/components/Hands/c/material.ts`.

The geometry check loads the exported files with Three.js, samples the cabinet edge at finer intervals, sweeps the paper forward and back, and checks the phone body, buttons and projected display. The paper test approximates the curved surface near the grip using the scene's flex state. Reported distances are in millimetres.
