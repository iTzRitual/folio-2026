import { Box, MouseJoint, Polygon, Vec2, World, type Body } from "planck";
import { tiles } from "./tiles";

export const field = (compact: boolean) => compact ? { width: 564, height: 768 } : { width: 736, height: 576 };

const unit = 72;
const step = 1 / 120;

function shape(size: number) {
  const h = size / (2 * unit);
  const c = h * .79;
  return new Polygon([
    new Vec2(-c, -h), new Vec2(c, -h), new Vec2(h, -c), new Vec2(h, c),
    new Vec2(c, h), new Vec2(-c, h), new Vec2(-h, c), new Vec2(-h, -c),
  ]);
}

export function pile(compact: boolean) {
  const { width, height } = field(compact);
  const world = new World(new Vec2(0, 34));
  const bounds = world.createBody();
  const wall = (x: number, y: number, w: number, h: number) =>
    bounds.createFixture(new Box(w / unit / 2, h / unit / 2, new Vec2(x / unit, y / unit)), { friction: .61 });
  wall(width / 2, height + 12, width, 40);
  wall(-14, height / 2, 40, height + 400);
  wall(width + 14, height / 2, 40, height + 400);

  const bodies: Body[] = [];
  let tick = 0;
  let joint: MouseJoint | null = null;
  let sealed = false;
  const lanes = compact ? 5 : 6;
  const order = compact ? [2, 0, 4, 1, 3] : [2, 0, 4, 1, 5, 3];
  const spawn = (i: number) => {
    const lane = order[i % lanes];
    const x = width * (lane + .5) / lanes;
    const body = world.createDynamicBody({
      position: new Vec2(x / unit, -.98),
      angle: Math.sin(i * 48) * .32,
      angularVelocity: Math.sin(i * 2.8) * 1.3,
      linearVelocity: new Vec2(Math.cos(i * 5.2) * 1.1, 2),
      angularDamping: 4,
    });
    body.createFixture(shape(tiles[i].size), { density: 1, friction: .48, restitution: .37 });
    bodies.push(body);
  };
  function advance() {
    if (bodies.length < tiles.length && tick % 8 === 0) spawn(bodies.length);
    for (const body of bodies) {
      if (!body.isAwake() || joint?.getBodyB() === body) continue;
      const tilt = Math.atan2(Math.sin(body.getAngle()), Math.cos(body.getAngle()));
      const excess = Math.max(0, Math.abs(tilt) - .38);
      if (excess) body.applyTorque(-Math.sign(tilt) * body.getInertia() * Math.min(excess, 1) * 150, false);
    }
    world.step(step, 10, 5);
    tick++;
    if (!sealed && bodies.length === tiles.length && bodies.every(body => body.getPosition().y > 1)) {
      wall(width / 2, -20, width, 40);
      sealed = true;
    }
  }
  function release() {
    if (joint) world.destroyJoint(joint);
    joint = null;
  }
  return {
    bodies, advance, release, step,
    moving: () => !sealed || bodies.some(body => body.isAwake()),
    grab(i: number, x: number, y: number) {
      release();
      const body = bodies[i];
      if (!body) return;
      body.setAwake(true);
      joint = world.createJoint(new MouseJoint({
        bodyA: bounds, bodyB: body, target: new Vec2(x, y),
        maxForce: 245 * body.getMass(), frequencyHz: 7, dampingRatio: .8,
      }));
    },
    move(x: number, y: number) {
      joint?.setTarget(new Vec2(Math.max(.5, Math.min(width / unit - .5, x)), Math.max(.6, Math.min(height / unit - .6, y))));
    },
    bounce(i: number) {
      const body = bodies[i];
      if (!body) return;
      body.setAwake(true);
      body.setLinearVelocity(new Vec2((width / 2 / unit - body.getPosition().x) * .8, -12));
      body.setAngularVelocity(i % 2 ? 3 : -3);
    },
  };
}

export function animatePile(node: HTMLDivElement, compact: boolean, still: boolean) {
  const sim = pile(compact);
  const { width, height } = field(compact);
  const elements = Array.from(node.querySelectorAll("button"));
  let frame = 0;
  let last = 0;
  let elapsed = 0;
  function paint() {
    sim.bodies.forEach((body, i) => {
      const { x, y } = body.getPosition();
      const side = tiles[i].size;
      const style = elements[i].style;
      style.transform = `translate(${x * unit / side * 100 - 50}%,${y * unit / side * 100 - 50}%) rotate(${body.getAngle()}rad)`;
      style.visibility = "visible";
    });
  }
  function render(now: number) {
    elapsed += last ? Math.min((now - last) / 1000, .05) : sim.step;
    last = now;
    while (elapsed >= sim.step) {
      sim.advance();
      elapsed -= sim.step;
    }
    paint();
    frame = sim.moving() ? requestAnimationFrame(render) : 0;
  }
  function wake() {
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(render);
  }
  if (still) {
    for (let i = 0; i < 960 && sim.moving(); i++) sim.advance();
    paint();
  } else wake();

  function point(x: number, y: number): [number, number] {
    const box = node.getBoundingClientRect();
    return [(x - box.left) / box.width * width / unit, (y - box.top) / box.height * height / unit];
  }
  return {
    grab(i: number, x: number, y: number) {
      sim.grab(i, ...point(x, y));
      wake();
    },
    move(x: number, y: number) {
      sim.move(...point(x, y));
      wake();
    },
    release() {
      sim.release();
      wake();
    },
    bounce(i: number) {
      sim.bounce(i);
      wake();
    },
    dispose() { cancelAnimationFrame(frame); },
  };
}
