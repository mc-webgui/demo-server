/**
 * Neon Drift's circuit and its cars, shared by the backend that runs a race and the pages that
 * draw it (and race their own cars while nobody plays). Plain numbers only: no page, no Node.
 *
 * The world is 160 by 90 units, the shape of the big screen; y grows downwards like a canvas.
 */

export const WORLD_W = 160;
export const WORLD_H = 90;
/** Tarmac from kerb to kerb. */
export const ROAD = 11;
/** Past the kerb, the pavement: drivable, but slow. Past that, a barrier. */
export const VERGE = 4;
export const LAPS = 3;
/** Gates a car has to go through in order; gate 0 is the start and finish line. */
export const GATES = 10;
export const CAR_LENGTH = 4.2;
export const CAR_WIDTH = 2.2;
export const CAR_RADIUS = 1.5;

/** The circuit's shape: long bottom straight, a sweeper up the right, a hairpin dropping into the middle, a tight left side. */
const CONTROL: [number, number][] = [
  [60, 79], [100, 79], [128, 77], [146, 66], [150, 46], [143, 26], [126, 14], [104, 15], [93, 27], [100, 41],
  [94, 54], [76, 57], [62, 47], [64, 31], [52, 15], [30, 13], [15, 25], [12, 46], [16, 65], [32, 77],
];

export interface Point {
  x: number;
  y: number;
}

export interface Sample extends Point {
  /** Distance along the centre line from the start line. */
  s: number;
  /** Unit direction of travel. */
  tx: number;
  ty: number;
}

/** The centre line, a point about every unit, starting on the start line. */
export const LINE: Sample[] = buildLine();
export const LENGTH = LINE[LINE.length - 1].s + Math.hypot(LINE[0].x - LINE[LINE.length - 1].x, LINE[0].y - LINE[LINE.length - 1].y);

function buildLine(): Sample[] {
  const n = CONTROL.length;
  const raw: Point[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      const t2 = t * t;
      const t3 = t2 * t;
      // Catmull-Rom: through every control point, smooth between them.
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      raw.push({ x: f(p0[0], p1[0], p2[0], p3[0]), y: f(p0[1], p1[1], p2[1], p3[1]) });
    }
  }
  // Even spacing, so a sample's index says how far along it is.
  const out: Sample[] = [];
  let s = 0;
  let carry = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    let at = carry;
    while (at < d) {
      const k = at / d;
      out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, s: s + at, tx: (b.x - a.x) / d, ty: (b.y - a.y) / d });
      at += 1;
    }
    carry = at - d;
    s += d;
  }
  // Smooth the directions a little: corners between the raw points would otherwise kink.
  return out.map((p, i) => {
    let tx = 0;
    let ty = 0;
    for (let k = -2; k <= 2; k++) {
      const q = out[(i + k + out.length) % out.length];
      tx += q.tx;
      ty += q.ty;
    }
    const m = Math.hypot(tx, ty) || 1;
    return { ...p, tx: tx / m, ty: ty / m };
  });
}

export interface Gate extends Point {
  tx: number;
  ty: number;
  s: number;
}

export const GATE_LIST: Gate[] = Array.from({ length: GATES }, (_, i) => {
  const p = LINE[Math.floor((i / GATES) * LINE.length)];
  return { x: p.x, y: p.y, tx: p.tx, ty: p.ty, s: p.s };
});

/** Strips on the straights that throw a car forward. */
export const PADS: Gate[] = [0.09, 0.42, 0.7].map((f) => {
  const p = LINE[Math.floor(f * LINE.length)];
  return { x: p.x, y: p.y, tx: p.tx, ty: p.ty, s: p.s };
});
export const PAD_LENGTH = 4;

/** Where the cars line up: two by two behind the line, staggered. */
export function gridSpot(seat: number): { x: number; y: number; a: number } {
  const row = Math.floor(seat / 2);
  const side = seat % 2 === 0 ? -1 : 1;
  const back = 4 + row * 6 + (seat % 2) * 3;
  const p = LINE[(LINE.length - Math.round(back)) % LINE.length];
  const nx = -p.ty;
  const ny = p.tx;
  return { x: p.x + nx * side * 2.6, y: p.y + ny * side * 2.6, a: Math.atan2(p.ty, p.tx) };
}

export interface Nearest {
  /** Index into LINE. */
  i: number;
  /** Signed distance from the centre line, positive to the right of travel. */
  side: number;
}

/** The centre line's nearest point, searched from a hint near the last one, or everywhere. */
export function nearest(x: number, y: number, hint = -1): Nearest {
  const n = LINE.length;
  let best = -1;
  let bestD = Infinity;
  const look = (i: number) => {
    const p = LINE[i];
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hint >= 0) {
    for (let k = -40; k <= 40; k++) look((hint + k + n) % n);
    // A car far from where it was (a respawn) looks everywhere.
    if (bestD > 30 * 30) for (let i = 0; i < n; i++) look(i);
  } else {
    for (let i = 0; i < n; i++) look(i);
  }
  const p = LINE[best];
  const side = (x - p.x) * -p.ty + (y - p.y) * p.tx;
  return { i: best, side };
}

// --- Cars --------------------------------------------------------------------------------------

export interface Car {
  x: number;
  y: number;
  /** Heading, radians. */
  a: number;
  vx: number;
  vy: number;
  /** Turning speed now, eased towards what the wheel asks for. */
  spin: number;
  /** 0 to 1, filled by drifting and spent by boosting. */
  charge: number;
  /** Seconds left of a boost pad's push. */
  pad: number;
  drifting: boolean;
  boosting: boolean;
  off: boolean;
  /** Index into LINE last time, to keep the search for the nearest point short. */
  hint: number;
}

export interface Controls {
  /** -1 brake or reverse, 0 coast, 1 throttle. */
  t: number;
  /** -1 left, 0 straight, 1 right. */
  s: number;
  /** Spend the boost. */
  b: number;
}

export function newCar(x: number, y: number, a: number): Car {
  return { x, y, a, vx: 0, vy: 0, spin: 0, charge: 0, pad: 0, drifting: false, boosting: false, off: false, hint: -1 };
}

const TOP = 30;
const TOP_BOOST = 45;
const TOP_OFF = 13;
const ACCEL = 26;
const ACCEL_BOOST = 44;
const BRAKE = 55;
const REVERSE = 14;
const TURN = 2.9;
const GRIP = 10;
const SLIDE = 2.2;

/**
 * One step of a car: engine, brakes, steering, grip and the slide that comes when it lets go,
 * the boost, the pavement and the barriers. The same function runs the race on the backend and
 * the cars that lap the screen between races.
 */
export function stepCar(car: Car, c: Controls, dt: number): void {
  const fx = Math.cos(car.a);
  const fy = Math.sin(car.a);
  let along = car.vx * fx + car.vy * fy;
  let across = car.vx * -fy + car.vy * fx;

  const near = nearest(car.x, car.y, car.hint);
  car.hint = near.i;
  const out = Math.abs(near.side) - ROAD / 2;
  car.off = out > 0.3;

  // Boost: from the meter while the button is held, or from a pad.
  car.pad = Math.max(0, car.pad - dt);
  for (const p of PADS) {
    const dx = car.x - p.x;
    const dy = car.y - p.y;
    if (Math.abs(dx * p.tx + dy * p.ty) < PAD_LENGTH / 2 && Math.abs(dx * -p.ty + dy * p.tx) < ROAD / 2) car.pad = 0.9;
  }
  const fromMeter = c.b > 0 && car.charge > 0.02 && c.t >= 0;
  if (fromMeter) car.charge = Math.max(0, car.charge - dt * 0.55);
  car.boosting = (fromMeter || car.pad > 0) && !car.off;

  const top = car.off ? TOP_OFF : car.boosting ? TOP_BOOST : TOP;
  if (c.t > 0 || car.boosting) {
    const push = car.boosting ? ACCEL_BOOST : ACCEL;
    if (along < top) along = Math.min(top, along + push * dt);
  } else if (c.t < 0) {
    along = along > 0 ? Math.max(0, along - BRAKE * dt) : Math.max(-REVERSE, along - ACCEL * 0.6 * dt);
  }
  // Rolling resistance and air, more of both on the pavement.
  along -= along * (car.off ? 2.4 : 0.35) * dt;
  if (along > top) along -= (along - top) * 3 * dt;

  // Steering bites with speed, and turns the other way going backwards.
  const bite = Math.min(1, Math.abs(along) / 9) * Math.sign(along || 1);
  const wanted = c.s * TURN * bite * (1 - Math.min(0.35, Math.abs(along) / 140));
  car.spin += (wanted - car.spin) * Math.min(1, dt * 12);
  car.a += car.spin * dt;

  // Grip holds the car on its line; at speed with the wheel hard over, or braking into a turn,
  // the rear lets go and it slides.
  const sliding = Math.abs(c.s) > 0 && along > 20 && (Math.abs(car.spin) > TURN * 0.6 || c.t < 0);
  const grip = car.off ? GRIP * 0.7 : sliding ? SLIDE : GRIP;
  across -= across * Math.min(1, grip * dt);
  car.drifting = Math.abs(across) > 3.2 && !car.off;
  if (car.drifting) car.charge = Math.min(1, car.charge + dt * 0.32);

  // Back to the world's axes, with the new heading.
  const nx = Math.cos(car.a);
  const ny = Math.sin(car.a);
  car.vx = nx * along - ny * across;
  car.vy = ny * along + nx * across;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // The barrier at the pavement's edge: back inside, with the speed into it mostly lost.
  const after = nearest(car.x, car.y, car.hint);
  const limit = ROAD / 2 + VERGE;
  if (Math.abs(after.side) > limit) {
    const p = LINE[after.i];
    const sx = -p.ty * Math.sign(after.side);
    const sy = p.tx * Math.sign(after.side);
    const over = Math.abs(after.side) - limit;
    car.x -= sx * over;
    car.y -= sy * over;
    const into = car.vx * sx + car.vy * sy;
    if (into > 0) {
      car.vx -= sx * into * 1.5;
      car.vy -= sy * into * 1.5;
      car.vx *= 0.8;
      car.vy *= 0.8;
    }
  }
  // Nor out of the world.
  car.x = Math.max(1, Math.min(WORLD_W - 1, car.x));
  car.y = Math.max(1, Math.min(WORLD_H - 1, car.y));
}

/** Two cars that touch push each other apart and trade some of their speed. */
export function bump(a: Car, b: Car): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d >= CAR_RADIUS * 2 || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const push = (CAR_RADIUS * 2 - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const j = rel * 0.85;
    a.vx += nx * j;
    a.vy += ny * j;
    b.vx -= nx * j;
    b.vy -= ny * j;
  }
}

/** Whether a car moving from (x0, y0) to (x1, y1) went forwards through a gate. */
export function crossed(g: Gate, x0: number, y0: number, x1: number, y1: number): boolean {
  const before = (x0 - g.x) * g.tx + (y0 - g.y) * g.ty;
  const after = (x1 - g.x) * g.tx + (y1 - g.y) * g.ty;
  if (!(before < 0 && after >= 0)) return false;
  const k = before / (before - after);
  const lx = x0 + (x1 - x0) * k - g.x;
  const ly = y0 + (y1 - y0) * k - g.y;
  return Math.abs(lx * -g.ty + ly * g.tx) <= ROAD / 2 + VERGE + 0.5;
}

/**
 * A driver for the cars nobody drives: aims at a point down the centre line, further at
 * speed, brakes for what is coming, and boosts on the straights.
 */
export function autopilot(car: Car, skill = 1): Controls {
  const n = LINE.length;
  const near = nearest(car.x, car.y, car.hint);
  const speed = Math.hypot(car.vx, car.vy);
  const ahead = LINE[(near.i + Math.round(6 + speed * 0.35)) % n];
  const far = LINE[(near.i + 22) % n];
  const want = Math.atan2(ahead.y - car.y, ahead.x - car.x);
  let diff = want - car.a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  // How sharp the road turns a little way on: slow down for it.
  const here = LINE[near.i];
  const bend = Math.abs(Math.atan2(here.tx * far.ty - here.ty * far.tx, here.tx * far.tx + here.ty * far.ty));
  const safe = Math.max(11, TOP - bend * 13) * skill;
  const s = Math.abs(diff) < 0.05 ? 0 : Math.sign(diff);
  const t = speed > safe + 3 ? -1 : 1;
  const b = bend < 0.25 && car.charge > 0.3 ? 1 : 0;
  return { t, s, b };
}
