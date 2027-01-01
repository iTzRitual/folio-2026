import { Box, MouseJoint, Polygon, Vec2, World, type Body } from "planck";
import { dockLabelMetrics, drawDockLabel } from "@/lib/dockLabel";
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
  let quiet = 0;
  let jumping: Body | null = null;
  let liftUntil = 0;
  const destination = new Vec2();
  world.on("pre-solve", contact => {
    const active = joint?.getBodyB() ?? jumping;
    if (active && (contact.getFixtureA().getBody() === active || contact.getFixtureB().getBody() === active)) {
      contact.setFriction(.025);
    } else contact.resetFriction();
  });
  const order = compact ? [2, 0, 4, 1, 3] : [2, 0, 4, 1, 5, 3];
  const spawn = (i: number) => {
    const lane = order[i % order.length];
    const x = width * (lane + .5) / order.length;
    const body = world.createDynamicBody({
      position: new Vec2(x / unit, -.98),
      angle: Math.sin(i * 48) * .32,
      angularVelocity: Math.sin(i * 2.8) * 1.3,
      linearVelocity: new Vec2(Math.cos(i * 5.2) * 1.1, 2),
      angularDamping: 8,
    });
    body.createFixture(shape(tiles[i].size), { density: 1, friction: .48, restitution: .37 });
    bodies.push(body);
  };
  function setDensity(body: Body, density: number) {
    body.getFixtureList()!.setDensity(density);
    body.resetMassData();
  }
  function advance() {
    if (bodies.length < tiles.length && tick % 8 === 0) spawn(bodies.length);
    if (jumping) {
      const velocity = jumping.getLinearVelocity();
      if (tick >= liftUntil || jumping.getPosition().y < 1) {
        setDensity(jumping, 1);
        jumping = null;
      } else if (velocity.y > -9) jumping.setLinearVelocity(new Vec2(velocity.x, -9));
    }
    if (joint) {
      const anchor = joint.getAnchorB();
      const delta = Vec2.sub(destination, anchor);
      delta.clamp(.85);
      joint.setTarget(Vec2.add(anchor, delta));
    }
    for (const body of bodies) {
      if (!body.isAwake() || joint?.getBodyB() === body) continue;
      const tilt = Math.atan2(Math.sin(body.getAngle()), Math.cos(body.getAngle()));
      const excess = Math.max(0, Math.abs(tilt) - .38);
      if (excess) body.applyTorque(-Math.sign(tilt) * body.getInertia() * Math.min(excess, 1) * 150, false);
    }
    world.step(step, 9, 3);
    tick++;
    if (!sealed && bodies.length === tiles.length && bodies.every(body => body.getPosition().y > 1)) {
      wall(width / 2, -20, width, 40);
      sealed = true;
    }
    if (sealed && !joint && !jumping) {
      const calm = bodies.every(body => body.getLinearVelocity().lengthSquared() < .015 && Math.abs(body.getAngularVelocity()) < .16);
      quiet = calm ? quiet + 1 : 0;
      if (quiet === 48) bodies.forEach(body => body.setAwake(false));
    } else quiet = 0;
  }
  function liftNeighbors(tile: Body) {
    const origin = tile.getPosition();
    for (const other of bodies) {
      if (other === tile) continue;
      const dx = other.getPosition().x - origin.x;
      const up = origin.y - other.getPosition().y;
      if (up < -.4 || up > 5 || Math.abs(dx) > 2) continue;
      const strength = (1 - Math.abs(dx) / 2) * (1 - Math.max(0, up - 2) / 3);
      const side = origin.x < 1 ? 1 : origin.x > width / unit - 1 ? -1 : Math.sign(dx || origin.x - width / (2 * unit));
      const mass = other.getMass();
      other.applyLinearImpulse(new Vec2(side * 5 * strength * mass, -8 * strength * mass), other.getWorldCenter(), true);
    }
  }
  function release() {
    if (jumping) setDensity(jumping, 1);
    jumping = null;
    if (joint) {
      setDensity(joint.getBodyB(), 1);
      world.destroyJoint(joint);
    }
    joint = null;
  }
  function activate(i: number) {
    release();
    const body = bodies[i];
    if (!body) return;
    body.setAwake(true);
    liftNeighbors(body);
    setDensity(body, 6);
    return body;
  }
  return {
    bodies, advance, release, step,
    moving: () => !sealed || bodies.some(body => body.isAwake()),
    grab(i: number, x: number, y: number) {
      const body = activate(i);
      if (!body) return;
      destination.set(x, y);
      joint = world.createJoint(new MouseJoint({
        bodyA: bounds, bodyB: body, target: new Vec2(x, y),
        maxForce: 1250 * body.getMass(), frequencyHz: 8, dampingRatio: .86,
      }));
    },
    move(x: number, y: number) {
      destination.set(Math.max(.5, Math.min(width / unit - .5, x)), Math.max(.6, Math.min(height / unit - .6, y)));
    },
    bounce(i: number) {
      const body = activate(i);
      if (!body) return;
      jumping = body;
      liftUntil = tick + 16;
      body.setLinearVelocity(new Vec2((width / 2 / unit - body.getPosition().x) * .8, -14));
      body.setAngularVelocity(i % 2 ? 3 : -3);
    },
  };
}

export function animatePile(node: HTMLDivElement, tip: HTMLCanvasElement, compact: boolean, still: boolean) {
  const sim = pile(compact);
  const { width, height } = field(compact);
  const elements = Array.from(node.querySelectorAll("button"));
  const ctx = tip.getContext("2d")!;
  const metrics = dockLabelMetrics(compact ? 22 : 19);
  const tipHeight = Math.ceil(metrics.height + metrics.arrowHeight + 4);
  tip.width = width * 2;
  tip.height = tipHeight * 2;
  ctx.scale(2, 2);
  let hover = -1;
  function paintTip() {
    const body = sim.bodies[hover];
    if (!body) return;
    const { x, y } = body.getPosition();
    const angle = body.getAngle();
    const extent = Math.abs(Math.cos(angle)) + Math.abs(Math.sin(angle));
    const top = y * unit - tiles[hover].size * (.4 * extent + .1);
    ctx.clearRect(0, 0, width, tipHeight);
    drawDockLabel(ctx, tiles[hover].label, x * unit, width, { ...metrics, tooltipY: 2 });
    tip.style.transform = "translateY(" + Math.max(0, (top - tipHeight - 7) / tipHeight * 100) + "%)";
  }
  let frame = 0;
  let last = 0;
  let elapsed = 0;
  const asleep = new Uint8Array(elements.length);
  let visible = 0;
  function paint() {
    sim.bodies.forEach((body, i) => {
      const sleeping = !body.isAwake();
      if (sleeping && asleep[i]) return;
      asleep[i] = Number(sleeping);
      const { x, y } = body.getPosition();
      const side = tiles[i].size;
      const style = elements[i].style;
      style.transform = `translate3d(${x * unit / side * 100 - 50}%,${y * unit / side * 100 - 50}%,0) rotate(${body.getAngle()}rad)`;
      if (i >= visible) style.visibility = "visible";
    });
    visible = sim.bodies.length;
    if (hover >= 0) paintTip();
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
    label(index: number) {
      if (hover === index) return;
      hover = index;
      tip.hidden = hover < 0;
      if (hover >= 0) paintTip();
    },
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
