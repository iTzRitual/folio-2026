# Hands A

The left hand pulls the sheet by its thumb pad. The fingers tuck behind the exposed edge, then fan out to support the sheet as the forearm turns. The right hand cups the phone, with clearance for the screen, the side buttons and the rounded frame. One mesh per hand includes the nail plates and the knit sleeve.

## Rebuild

Run from the repository root with the project's Node dependencies installed. The checked-in files were built with Python 3.12, NumPy 2.5.5, SciPy 1.18.1, scikit-image 0.26.0 and fast-simplification 0.2.0.

```sh
python3 -B assets/hands-a/build.py
node scripts/check-monitor.mjs scripts/check-hands.ts
```

All landmarks in `shape.py` are in millimetres. `poses.py` fits the fingertip contacts, diffuses joint weights over the mesh and relaxes the skin around the thumb base. The paper mesh stores a half-open grasp, an open grasp and a reading grip as three relative morph targets. The phone mesh stores one squeeze target. `assets/pack-grip.mjs` compresses the GLBs with meshoptimizer. Vertex RGB is linear colour. The alpha channel identifies the cuff, skin and nails for shading.
