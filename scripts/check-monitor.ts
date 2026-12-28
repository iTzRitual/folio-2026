import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BufferGeometry, BufferAttribute, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { CONFIG } from '../src/config/constants';
import { createCRTGeometry } from '../src/lib/crtScreen';
import { focusDesktopMonitor } from '../src/lib/workstationFrame';
import { projectGlass } from '../src/components/Workstation/gamingGlass';
import { createMonitorControls, MONITOR_CONTROLS } from '../src/lib/monitorControls';
import { createMonitorState, MONITOR_DEFAULTS, toggleMonitorButton, setMonitorKnob, resetMonitorKnob, type MonitorKnob } from '../src/lib/monitorState';
import { createMonitorScreenRuntime, createMonitorUniforms, mapMonitorScreenUv } from '../src/lib/monitorScreen';

const file = readFileSync('public/glbs/crt-monitor.glb');
const jsonSize = file.readUInt32LE(12);
const gltf = JSON.parse(file.subarray(20, 20 + jsonSize).toString());
const binary = file.subarray(28 + jsonSize);
const model = new Group();
const arrayTypes = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function attribute(index: number) {
  const accessor = gltf.accessors[index];
  const view = gltf.bufferViews[accessor.bufferView];
  const Type = arrayTypes[accessor.componentType as keyof typeof arrayTypes];
  const size = sizes[accessor.type as keyof typeof sizes];
  assert(!view.byteStride);
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const bytes = binary.subarray(start, start + accessor.count * size * Type.BYTES_PER_ELEMENT);
  const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return new BufferAttribute(new Type(copy), size, accessor.normalized ?? false);
}
for (const node of gltf.nodes) {
  const primitive = gltf.meshes[node.mesh].primitives[0];
  const geometry = new BufferGeometry();
  for (const [semantic, index] of Object.entries(primitive.attributes)) {
    const names: Record<string, string> = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color' };
    if (names[semantic]) geometry.setAttribute(names[semantic], attribute(index as number));
  }
  if (primitive.indices !== undefined) geometry.setIndex(attribute(primitive.indices));
  const mesh = new Mesh(geometry, new MeshStandardMaterial());
  mesh.name = node.name;
  model.add(mesh);
}
const { surface, border, updateSurface } = createCRTGeometry(model, 4);
updateSurface(1);
const glass = new Mesh(surface, new MeshStandardMaterial());
glass.position.z = CONFIG.workstation.PLANE_Z;
glass.updateMatrixWorld();
for (const [width, height, zoom, signal] of [[1440, 900, .9, 1], [1366, 768, .76, .9], [1024, 768, .98, 1]]) {
  const camera = new PerspectiveCamera(CONFIG.scene.CAMERA_FOV, width / height, .1, 100);
  camera.position.z = 8;
  focusDesktopMonitor(camera, 4, 1, zoom);
  camera.updateMatrixWorld();
  const view = camera.matrixWorld.clone();
  const frame = projectGlass(glass, camera, width, height, new Vector2(signal, signal));
  assert(frame && frame.left > 0 && frame.top > 0 && frame.width < width && frame.height < height);
  assert(camera.matrixWorld.equals(view));
  const ray = new Raycaster();
  for (const [x, y] of [[0, 0], [.98, .01], [.005, .92], [.01, .5], [.5, .99], [.5, .5], [.082, .2], [.898, .82], [.99, .5], [1, 1]]) {
    const pointer = new Vector2((frame.left + x * frame.width) * 2 / width - 1, 1 - (frame.top + y * frame.height) * 2 / height);
    ray.setFromCamera(pointer, camera);
    const uv = ray.intersectObject(glass, false)[0]?.uv;
    const point = frame.mesh.map(x, y);
    if (!uv || Math.abs(uv.x - .5) > signal / 2 || Math.abs(uv.y - .5) > signal / 2) {
      assert.equal(point, null, 'The housing and blank raster margin ignore input');
    } else {
      const expected = new Vector2((uv.x - .5) / signal + .5, (.5 - uv.y) / signal + .5);
      assert(point && expected.distanceTo(new Vector2(point.x, point.y)) < 1e-5, 'Projected input agrees with the CRT raycast');
    }
  }
  const { vertices, indices } = frame.mesh;
  for (const fraction of [.001, .2, .5, .76, .86]) {
    const start = 3 * Math.floor(indices.length * fraction / 3);
    const triangle = Array.from(indices.subarray(start, start + 3));
    const sum = (offset: number) => triangle.reduce((total, index) => total + vertices[index * 5 + offset], 0);
    const point = frame.mesh.map(.5 + sum(0) / sum(2) / 2, .5 - sum(1) / sum(2) / 2);
    assert(point && Math.abs(point.x - sum(3) / 3) < 1e-5 && Math.abs(point.y - sum(4) / 3) < 1e-5,
      'Projected CRT triangle maps back to the same part of the game');
  }
}
surface.dispose();
border.dispose();
glass.material.dispose();
console.log('PASS: Use TV projection, perspective-correct pointer hits, glass boundaries and underscan.');

const originalVertices = new Map<string, number>();
for (const name of new Set(MONITOR_CONTROLS.flatMap(control => control.sources))) {
  const geometry = (model.getObjectByName(name) as Mesh).geometry;
  originalVertices.set(name, geometry.index?.count ?? geometry.getAttribute('position').count);
}
const controls = createMonitorControls(model);
assert.equal(controls.controls.length, 18);
for (const [name, count] of originalVertices) {
  const vertices = controls.controls.flatMap(control => control.group.children.filter(mesh => mesh.name === `${name}_${control.id}`)).reduce((sum, object) => sum + (object as Mesh).geometry.getAttribute('position').count, 0);
  assert.equal(vertices, count, `${name} preserves every triangle`);
}
const state = createMonitorState();
const screen = createMonitorScreenRuntime();
const uniforms = createMonitorUniforms();
screen.update(uniforms, state, 1 / 60, false);
assert.equal(uniforms.monitorPowerFlash.value, 0);
assert.deepEqual(uniforms.monitorPowerSize.value.toArray(), [1, 1]);
const mappedUv = new Vector2();
assert(mapMonitorScreenUv(new Vector2(0.2, 0.7), mappedUv, uniforms));
assert(mappedUv.distanceTo(new Vector2(0.2, 0.7)) < 1e-8);
uniforms.monitorUnderScan.value = 0.8;
assert(!mapMonitorScreenUv(new Vector2(0.09, 0.5), mappedUv, uniforms));
uniforms.monitorUnderScan.value = 1;
uniforms.monitorDelay.value = 1;
assert(!mapMonitorScreenUv(new Vector2(0.15, 0.6), mappedUv, uniforms));
assert(mapMonitorScreenUv(new Vector2(0.3, 0.6), mappedUv, uniforms));
assert(mappedUv.distanceTo(new Vector2(0.18, 0.1)) < 1e-8);
uniforms.monitorDelay.value = 0;
uniforms.monitorPowerLevel.value = 0;
assert(!mapMonitorScreenUv(new Vector2(0.5, 0.5), mappedUv, uniforms));
screen.update(uniforms, state, 0, false);
const knobs = controls.controls.filter(control => control.kind === 'knob');
assert.equal(knobs.length, 11);
for (const knob of knobs) {
  const key = knob.id as MonitorKnob;
  setMonitorKnob(state, key, 10);
  controls.syncPhysicalControlsFromState(state, 1, false);
  assert(Math.abs(knob.group.rotation.z + Math.PI * 0.75) < 0.00001);
  assert.equal(controls.resolve(knob.group.children[0]), knob);
  const before = { ...state };
  resetMonitorKnob(state, key);
  assert.deepEqual(state, { ...before, [key]: MONITOR_DEFAULTS[key] });
  setMonitorKnob(state, key, -1);
}
for (const control of controls.controls.filter(control => control.kind === 'button' && control.id !== 'power')) {
  toggleMonitorButton(state, control.id as Parameters<typeof toggleMonitorButton>[1]);
}
screen.update(uniforms, state, 1, false);
const selectedInput = {
  inputMode: state.inputMode,
  lineInput: state.lineInput,
  rgbMode: state.rgbMode,
};
toggleMonitorButton(state, 'power');
assert.deepEqual(state, { ...MONITOR_DEFAULTS, ...selectedInput, power: false });
for (const knob of knobs) setMonitorKnob(state, knob.id as MonitorKnob, 1);
toggleMonitorButton(state, 'blueOnly');
assert.deepEqual(state, { ...MONITOR_DEFAULTS, ...selectedInput, power: false });
screen.update(uniforms, state, 0.35, false);
assert.equal(uniforms.monitorPowerLevel.value, 0);
toggleMonitorButton(state, 'power');
assert.deepEqual(state, { ...MONITOR_DEFAULTS, ...selectedInput });
screen.update(uniforms, state, 0.48, false);
assert.equal(uniforms.monitorPowerLevel.value, 1);
toggleMonitorButton(state, 'inputMode');
toggleMonitorButton(state, 'inputSelect');
for (let i = 0; i < 100; i++) {
  toggleMonitorButton(state, 'blueOnly');
  controls.syncPhysicalControlsFromState(state, 1, false);
}
controls.syncPhysicalControlsFromState(state, 1, false);
for (const control of controls.controls) {
  assert(control.group.position.distanceTo(control.originalPosition) < 1e-8);
  assert(control.group.quaternion.angleTo(control.originalRotation) < 1e-8);
}
assert.equal(uniforms.monitorSync.value, 0);
assert.equal(uniforms.monitorUnderScan.value, 1);
assert(uniforms.monitorGain.value.equals(new Vector3(1, 1, 1)));
controls.dispose();
for (const name of originalVertices.keys()) assert(model.getObjectByName(name)?.visible);
console.log('PASS: 18 controls, 11 knobs, triangle preservation, bounds, raster mapping, isolated resets, off-state lockout, power cycle, neutral uniforms, drift, disposal.');
