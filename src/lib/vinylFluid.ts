import { DataTexture, LinearFilter, RepeatWrapping, RGFormat } from "three";
import { CONFIG } from "@/config/constants";

const { RADIUS, LIQUID } = CONFIG.workstation.VINYL;
const { RINGS, SECTORS, INNER, OUTER, STEP, RESPONSE, MOBILITY, TENSION, COHESION } = LIQUID;
const cells = RINGS * SECTORS;
const stepAngle = Math.PI * 2 / SECTORS;
const stepLog = Math.log(OUTER / INNER) / RINGS;
const follow = 1 - Math.exp(-STEP / RESPONSE);
const trail = 1 - Math.exp(-STEP / LIQUID.TRAIL);

function chamber() {
  const x = new Float32Array(cells);
  const y = new Float32Array(cells);
  const centrifugal = new Float32Array(cells);
  const area = new Float32Array(cells);
  const wetting = new Float32Array(cells);
  const left = new Uint16Array(cells);
  const right = new Uint16Array(cells);
  for (let i=0; i<cells; i++) {
    const radius = INNER * Math.exp(stepLog * (Math.floor(i / SECTORS) + .5));
    const sector = i % SECTORS;
    const theta = (sector + .5) * stepAngle - Math.PI;
    const u = x[i] = Math.cos(theta) * radius;
    const v = y[i] = Math.sin(theta) * radius;
    area[i] = radius * radius * stepAngle * stepLog;
    centrifugal[i] = .5 * radius * radius * RADIUS / 9.81;
    wetting[i] = .006*Math.cos(23*v + 7*u) + .014*Math.sin(11*u - v)*Math.sin(7*v + 1.2*u) + .002*Math.cos(27*u - 33*v);
    left[i] = sector ? i-1 : i+SECTORS-1;
    right[i] = sector < SECTORS-1 ? i+1 : i-SECTORS+1;
  }
  return { x, y, area, centrifugal, wetting, left, right };
}

let shared: ReturnType<typeof chamber> | undefined;

function pool(x: number, y: number, smoke: boolean) {
  const offset = smoke ? 7 : .2;
  const u = x + .087 * Math.cos(9*y + offset) + .032 * Math.sin(23*x - 17*y);
  const v = y + .091 * Math.sin(8*u - 5*y) + .047 * Math.cos(14*u + 19*y + offset);
  const patches = Math.sin(5.2*u - 3.1*v + offset) + .77*Math.cos(8*v + 5.2*u + offset)
    + .47*Math.sin(16*u - 12*v) + .16*Math.cos(31*u + 4*v);
  return Math.min(1, Math.max(0, .5 + 2.5 * (patches + .45 - .78*y)));
}

function cohesion(u: number, v: number, gradient: number) {
  return COHESION / MOBILITY * gradient * (gradient > 0 ? v*(1-u) : u*(1-v));
}

function slope(a: number, b: number, c: number) {
  const x = b-a, y = c-b;
  return x*y <= 0 ? 0 : (x*y)/(x+y);
}

export class VinylFluid {
  readonly grid = shared ??= chamber();
  readonly density = new Float32Array(cells);
  private readonly residue = new Float32Array(cells);
  private readonly stream = new Float32Array(cells + SECTORS);
  private readonly pressure = new Float32Array(cells);
  private readonly curl = new Float32Array(cells);
  private readonly smooth = new Float32Array(cells);
  private readonly delta = new Float32Array(cells);
  private readonly pixels = new Uint8Array(cells * 2);
  readonly texture = new DataTexture(this.pixels, SECTORS, RINGS, RGFormat);
  private readonly mobility: number;
  private remainder = 0;
  private omega = 0;
  private gravityX = 0;
  private gravityY = 0;
  private speed = 0;
  private rest = 0;
  private elapsed = 0;
  carried = false;

  constructor(smoke: boolean) {
    const { x, y } = this.grid;
    this.mobility = MOBILITY * (smoke ? .89 : 1);
    for (let i=0; i<cells; i++) this.residue[i] = this.density[i] = pool(x[i], y[i], smoke);
    this.texture.wrapS = RepeatWrapping;
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
    this.updateTexture();
  }

  get lag() { return this.omega * RESPONSE; }
  get moving() { return this.rest < LIQUID.REST_SECONDS && this.elapsed < LIQUID.IDLE_SECONDS; }

  private updateTexture() {
    for (let i=0; i<cells; i++) {
      this.pixels[2*i] = Math.round(this.density[i] * 255);
      this.pixels[2*i+1] = Math.round(this.residue[i] * 255);
    }
    this.texture.needsUpdate = true;
  }

  advance(seconds: number, x: number, y: number, radians: number) {
    if (Math.abs(x-this.gravityX) + Math.abs(y-this.gravityY) + Math.abs(radians-this.speed) > .003) {
      this.gravityX = x;
      this.gravityY = y;
      this.speed = radians;
      this.rest = this.elapsed = 0;
    }
    if (!this.moving) return;
    this.remainder += Math.min(seconds, .12);
    if (this.remainder < STEP - 1e-8) return;
    while (this.remainder >= STEP - 1e-8) {
      this.remainder -= STEP;
      this.elapsed += STEP;
      this.omega += (radians - this.omega) * follow;
      if (x*x+y*y < .000001 && Math.abs(this.omega) < .001) {
        this.omega = 0;
        this.rest = LIQUID.REST_SECONDS;
        break;
      }
      const c = Math.cos(this.lag), s = Math.sin(this.lag);
      this.project(x*c - y*s, y*c + x*s);
      const change = this.advect();
      this.rest = change < LIQUID.REST_THRESHOLD ? this.rest + STEP : 0;
    }
    this.updateTexture();
  }

  private project(gx: number, gy: number) {
    const { density, pressure, curl, stream, smooth } = this;
    const { x, y, left, right, centrifugal, wetting } = this.grid;
    const horizontal = Math.max(0, 1-gx*gx-gy*gy);
    const spin = this.omega * this.omega * (1 + (LIQUID.RADIAL_GAIN-1) * horizontal);
    for (let i=0; i<cells; i++) {
      const inside = i >= SECTORS ? i-SECTORS : i;
      const outside = i < cells-SECTORS ? i+SECTORS : i;
      const laplace = density[left[i]] + density[right[i]] + density[inside] + density[outside] - 4*density[i];
      smooth[i] = density[i] + .19*laplace;
      pressure[i] = gx*x[i] + gy*y[i] + spin*centrifugal[i] + wetting[i] + TENSION*laplace;
    }
    let circulation = 0;
    for (let i=0; i<cells; i++) {
      const l = left[i];
      circulation += (density[l] + density[i]) * (pressure[i] - pressure[l]);
      if (i < SECTORS) continue;
      const b = i-SECTORS, bl = l-SECTORS;
      curl[i] = .5*((density[bl]-density[i])*(pressure[b]-pressure[l]) - (density[b]-density[l])*(pressure[bl]-pressure[i]));
    }
    stream.fill(.5*circulation/SECTORS, cells);
    for (let pass=0; pass<LIQUID.PASSES; pass++) {
      for (let i=SECTORS; i<cells; i++) {
        const sample = stream[left[i]] + stream[right[i]] + stream[i-SECTORS] + stream[i+SECTORS];
        stream[i] += .4 * (sample + curl[i] - 4*stream[i]);
      }
    }
  }

  private advect() {
    const { density, stream, delta, smooth, residue } = this;
    const { area, left, right } = this.grid;
    let dt = STEP * this.mobility;
    delta.fill(0);
    for (let i=0; i<cells; i++) {
      const l = left[i], r = right[i];
      const along = stream[i+SECTORS]-stream[i];
      const outward = stream[i]-stream[r];
      const incoming = Math.max(0, along) + Math.max(0, outward)
        + Math.max(0, stream[r]-stream[r+SECTORS]) + Math.max(0, stream[r+SECTORS]-stream[i+SECTORS]);
      if (dt * incoming > area[i]*LIQUID.MAX_COURANT) dt = area[i]*LIQUID.MAX_COURANT/incoming;
      const angularFlux = along * (along > 0
        ? density[l] + slope(density[left[l]], density[l], density[i])
        : density[i] - slope(density[l], density[i], density[r]))
        + area[i] * cohesion(density[i], density[l], smooth[i]-smooth[l]);
      delta[l] -= angularFlux;
      delta[i] += angularFlux;
      if (i >= SECTORS) {
        const b = i-SECTORS;
        const radialFlux = outward * (outward > 0
          ? density[b] + slope(density[b >= SECTORS ? b-SECTORS : b], density[b], density[i])
          : density[i] - slope(density[b], density[i], density[i < cells-SECTORS ? i+SECTORS : i]))
          + area[b] * cohesion(density[i], density[b], smooth[i]-smooth[b]);
        delta[b] -= radialFlux;
        delta[i] += radialFlux;
      }
    }
    let change = 0;
    for (let i=0; i<cells; i++) {
      const movement = dt * delta[i] / area[i];
      density[i] += movement;
      const film = (density[i] - residue[i]) * trail;
      residue[i] += film;
      change += Math.abs(movement) + Math.abs(film);
    }
    return change / cells;
  }
}
