import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import type { SkateBoard, SkateEvent } from "./game";
import type { Park } from "./park";
import { soundBank } from "./soundBank";

const surfaces = {
  desk: [440, .58, .13],
  concrete: [545, .62, .18],
  keyboard: [775, .42, .079],
  cloth: [310, .24, .028],
  plastic: [645, .48, .105],
  wall: [345, .75, .21],
} as const;

function surface(board: SkateBoard, park: Park) {
  const { x, z, ground } = board;
  if (board.wallRide) return surfaces.wall;
  if (ground === 0) return surfaces.desk;
  if (ground === CONFIG.workstation.MOUSE_PAD_THICKNESS) return surfaces.cloth;
  if (ground === park.keyboardHeight(x, z)) return surfaces.keyboard;
  if (park.isRoof(x, z)) return surfaces.plastic;
  return surfaces.concrete;
}

export function skateAudio() {
  const ctx = new AudioContext({ latencyHint: "interactive" });
  try {
    void ctx.resume().catch(() => {});
    return createMixer(ctx);
  } catch (error) {
    void ctx.close().catch(() => {});
    throw error;
  }
}

function createMixer(ctx: AudioContext) {
  const samples = soundBank(ctx);
  const master = ctx.createGain();
  const pan = ctx.createStereoPanner();
  const limit = ctx.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) curve[i] = .85 * Math.tanh(2.15 * (i / 1024 - 1));
  limit.curve = curve;
  const volume = .72;
  master.gain.value = volume;
  pan.connect(master);
  master.connect(limit).connect(ctx.destination);

  const voices = new Set<AudioBufferSourceNode>();
  let muted = false, paused = false, closed = false;
  function play(sample: AudioBuffer, gain: number, rate = 1, delay = 0, bus: AudioNode = pan) {
    if (muted || paused || closed) return;
    const source = ctx.createBufferSource();
    const level = ctx.createGain();
    source.buffer = sample;
    source.playbackRate.value = rate;
    level.gain.value = gain;
    source.connect(level).connect(bus);
    voices.add(source);
    source.onended = () => voices.delete(source);
    source.start(ctx.currentTime + delay);
  }

  function texture(q: number) {
    const noise = ctx.createBufferSource();
    noise.buffer = samples.grit;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    const level = ctx.createGain();
    level.gain.value = 0;
    noise.connect(filter).connect(level).connect(pan);
    noise.start(0, Math.random());
    let lastGain = 0, lastHz = 0, lastSpeed = 0;
    return (gain: number, hz: number, speed: number) => {
      if (gain < .0002) gain = 0;
      if (gain === lastGain && (!gain || (hz === lastHz && speed === lastSpeed))) return;
      lastGain = gain;
      const now = ctx.currentTime;
      level.gain.setTargetAtTime(gain, now, gain ? .018 : .008);
      if (!gain) return;
      lastHz = hz;
      lastSpeed = speed;
      filter.frequency.setTargetAtTime(hz, now, .025);
      noise.playbackRate.setTargetAtTime(speed, now, .03);
    };
  }
  const wheels = texture(1.6), hiss = texture(.82), scrape = texture(2.5), wind = texture(.68);
  let keyX = 0, keyZ = 0, charge = 0, nextChirp = 0, panX = NaN;
  let boosting = false;
  let previousSurface: ReturnType<typeof surface> | null = null;
  let suspendTimer: ReturnType<typeof setTimeout> | undefined;

  function setVolume() {
    if (closed) return;
    clearTimeout(suspendTimer);
    const silent = muted || paused;
    master.gain.setTargetAtTime(silent ? 0 : volume, ctx.currentTime, .006);
    if (silent) {
      nextChirp = 0;
      for (const layer of [wheels, hiss, scrape, wind]) layer(0, 0, 0);
      for (const voice of voices) voice.stop(ctx.currentTime + .03);
      suspendTimer = setTimeout(() => { void ctx.suspend().catch(() => {}); }, 48);
    } else void ctx.resume().catch(() => {});
  }

  function ride(board: SkateBoard, park: Park) {
    if (muted || paused || closed) return;
    const { x, z, speed, mode, boost, heading } = board;
    const { left, right } = park.bounds;
    if (panX !== x) {
      panX = x;
      pan.pan.setTargetAtTime(((x - left) / (right - left) - .5) * 1.1, ctx.currentTime, .035);
    }
    const moving = Math.min(1, speed / SKATE.ride.turbo);
    const pressure = moving ** .68;
    const grinding = mode === "grind";
    const skid = board.sliding;
    const onGround = mode === "ride" || mode === "manual" || mode === "loop";
    const weight = mode === "manual" ? .68 : onGround ? 1 : 0;
    const floor = surface(board, park);
    const [pitch, rumble, grit] = floor;
    const slip = Math.abs(Math.sin(heading) * board.vx + Math.cos(heading) * board.vz);
    const drag = board.braking ? 1 : board.wallRide ? .42 : Math.max(0, Math.min(1, (slip - .075) * 4));
    const rate = .36 + 1.18 * moving;
    wheels(weight * rumble * pressure, pitch * (.62 + moving), rate);
    hiss((grinding ? .32 : skid ? .21 : weight * grit) * pressure, grinding ? 3430 : skid ? 2540 : 1210 + 1460 * moving, rate);
    scrape((grinding ? .53 : skid ? .48 : weight * drag * .41) * pressure, grinding ? 1710 : 930 + moving * 410, rate * .8);
    wind(boost * pressure * .35, 185 + boost * 420 + moving * 530, .85 + moving);
    if (!boosting && boost > .39 && speed > .1) {
      boosting = true;
      play(samples.boost, .11);
    }
    if (boost < .15) boosting = false;
    if (board.wallRide && previousSurface !== floor) play(samples.body, .34 * pressure, .75);
    if (onGround && floor === surfaces.keyboard) {
      if (previousSurface !== floor || Math.hypot(x - keyX, z - keyZ) > .018) {
        keyX = x;
        keyZ = z;
        play(samples.key, .23 * pressure, .75 + Math.random() * .38);
      }
    } else if (onGround && previousSurface && floor !== previousSurface) {
      play(samples.axle, .16 * pressure, .9);
    }
    charge = board.charge;
    previousSurface = onGround ? floor : null;
  }

  return {
    ride,
    mute(value: boolean) { muted = value; setVolume(); },
    pause(value: boolean) { paused = value; setVolume(); },
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(suspendTimer);
      voices.clear();
      void ctx.close().catch(() => {});
    },
    drop(i: number) {
      play(samples.body, .46, .68 + .061 * i);
      play(samples.axle, .32, .54 + .045 * i, .009);
    },
    bank(record: boolean) {
      play(samples.bank, .155, 1, 0, master);
      play(samples.key, .24, 1.17, .044, master);
      if (record) play(samples.record, .19, 1, .069, master);
    },
    event(event: SkateEvent, multiplier: number) {
      if (muted || paused || closed) return;
      const pitch = .945 + Math.random() * .11;
      switch (event.type) {
        case "pop":
          play(samples.wood, .68 + charge * .18, pitch);
          play(samples.body, .22 + charge * .11, 1.28);
          play(samples.axle, .26, pitch * 1.26, .024);
          break;
        case "land": {
          const force = Math.min(1, (event.impact ?? .58) / .95);
          play(samples.body, .19 + force * .47, pitch * (1.24 - .35 * force));
          play(samples.axle, .34 + force * .4, pitch);
          play(samples.axle, .19 + force * .31, pitch * 1.12, .023 - .011 * Math.min(event.speed, 1));
          break;
        }
        case "manual":
          play(samples.wood, .22, pitch * .86);
          break;
        case "grind":
          play(samples.metal, .63, pitch);
          play(samples.axle, .31, pitch, .012);
          break;
        case "trick": {
          if (/flip|shove/i.test(event.name)) play(samples.wood, .28, pitch * .78);
          if (/Late |Double |Triple |Nightmare|Daydream/.test(event.name))
            play(samples.axle, .21, pitch * 1.48, .026);
          const delay = Math.min(.09, Math.max(0, nextChirp - ctx.currentTime));
          nextChirp = ctx.currentTime + delay + .033;
          play(samples.score, .108, .88 + Math.log2(multiplier + 1) * .23, delay, master);
          break;
        }
        case "bail":
          if (event.offDesk) {
            play(samples.wood, .24, pitch * 1.18, SKATE.fall.start);
            play(samples.dust, .37, pitch, SKATE.fall.start);
            break;
          }
          play(samples.bail, .23, pitch, 0, master);
          play(samples.body, .68, pitch * .76);
          play(samples.wood, .61, pitch, .025);
          play(samples.axle, .43, pitch * .76, .12);
          play(samples.wood, .26, pitch * 1.22, .2);
      }
    },
  };
}

export type SkateAudio = ReturnType<typeof skateAudio>;
