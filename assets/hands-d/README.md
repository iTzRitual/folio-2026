# Hands D

The four-digit gloves use a rounded thumb, three fingers, stitched cuffs and a ribbed sleeve. The paper glove has four morph targets for grip, rotation and fabric compression. The phone glove has one squeeze target.

## Rebuild

Install the project's Node dependencies and Python packages NumPy, SciPy, scikit-image and fast-simplification. Run from the repository root.

```sh
python3 -B assets/hands-d/build.py
node scripts/check-monitor.mjs assets/hands-d/verify.ts
```

The generator writes both meshes to `public/glbs/hands-d`. The checks sample the sheet, cabinet, phone case and projected display as the hands move.
