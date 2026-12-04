/**
 * Neon Hockey's physics, shared: the backend runs the match with it, and a player's window runs
 * the puck ahead with it, so that what the window shows now is what the backend will have.
 *
 * The table is 2 units long and 1 wide, x from the left end and y from the top.
 */

export const TABLE_W = 2;
export const TABLE_H = 1;
export const PUCK_R = 0.035;
export const MALLET_R = 0.06;
/** Half the goal's mouth, about the middle of each end. */
export const GOAL_HALF = 0.16;
/** The table's corners are rounded, as a real one's are, so nothing gets stuck in them. */
export const CORNER = 0.14;

export const RATE = 120;
export const SUBSTEPS = 4;
export const MALLET_SPEED = 4.2;
export const PUCK_MAX = 3.4;
/** How much speed the puck keeps each second, sliding on the air. */
export const GLIDE = 0.78;
export const WALL_BOUNCE = 0.9;
export const HIT_BOUNCE = 0.92;
export const GOAL_PAUSE = 1.2;
/**
 * How far back the backend looks for a hit a player on a long line saw, in seconds: a 240 ms
 * line is made up for in full. A longer one gets this much, and its window shows the puck the
 * rest of the way ahead, so the two still agree.
 */
export const LEAD_CAP = 0.12;

/** The look back the backend gives an input that took this long to arrive, in milliseconds. */
export function leadFor(lateMs: number): number {
  return Math.min(LEAD_CAP, Math.max(0, lateMs / 1000));
}

export interface Mallet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where the player's mouse is, clamped to their half. */
  tx: number;
  ty: number;
}

/** The puck, and the marks it leaves for the pages: hits and bounces, numbered. */
export interface Puck {
  px: number;
  py: number;
  pvx: number;
  pvy: number;
  /** The last hit of a mallet: a number that changes with every hit, where, and how hard. */
  hit: [number, number, number, number];
  /** The last bounce off a rail, the same way. */
  wall: [number, number, number];
  hitCooldown: [number, number];
}

/** A seat's half of the table, as the box its mallet's centre may be in. */
export function half(seat: number): { x0: number; x1: number; y0: number; y1: number } {
  const mid = TABLE_W / 2;
  return seat === 0
    ? { x0: MALLET_R, x1: mid - MALLET_R * 0.5, y0: MALLET_R, y1: TABLE_H - MALLET_R }
    : { x0: mid + MALLET_R * 0.5, x1: TABLE_W - MALLET_R, y0: MALLET_R, y1: TABLE_H - MALLET_R };
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function round(v: number, places = 3): number {
  const k = 10 ** places;
  return Math.round(v * k) / k;
}

/**
 * Keeps a disc of radius r inside a rounded corner of the table. Returns the inward normal it
 * was pushed along, or null if it was not in a corner.
 */
export function inCorner(pos: { x: number; y: number }, r: number): [number, number] | null {
  const cx = pos.x < CORNER ? CORNER : pos.x > TABLE_W - CORNER ? TABLE_W - CORNER : null;
  const cy = pos.y < CORNER ? CORNER : pos.y > TABLE_H - CORNER ? TABLE_H - CORNER : null;
  if (cx === null || cy === null) return null;
  const dx = pos.x - cx;
  const dy = pos.y - cy;
  const d = Math.hypot(dx, dy);
  const room = CORNER - r;
  if (d <= room) return null;
  pos.x = cx + (dx / d) * room;
  pos.y = cy + (dy / d) * room;
  return [-dx / d, -dy / d];
}

function capSpeed(s: Puck): void {
  const speed = Math.hypot(s.pvx, s.pvy);
  if (speed > PUCK_MAX) {
    s.pvx *= PUCK_MAX / speed;
    s.pvy *= PUCK_MAX / speed;
  }
}

/** Moves a mallet towards its player's mouse, no faster than a hand. */
export function moveMallet(m: Mallet, dt: number): void {
  const dx = m.tx - m.x;
  const dy = m.ty - m.y;
  const d = Math.hypot(dx, dy);
  const reach = MALLET_SPEED * dt;
  const k = d > reach ? reach / d : 1;
  const at = { x: m.x + dx * k, y: m.y + dy * k };
  inCorner(at, MALLET_R);
  m.vx = (at.x - m.x) / dt;
  m.vy = (at.y - m.y) / dt;
  m.x = at.x;
  m.y = at.y;
}

/** A puck against a mallet, which is far heavier and does not give. True if it was hit. */
export function strike(s: Puck, m: Mallet, seat: number): boolean {
  const dx = s.px - m.x;
  const dy = s.py - m.y;
  const d = Math.hypot(dx, dy);
  const reach = PUCK_R + MALLET_R;
  if (d >= reach) return false;
  const nx = d > 1e-9 ? dx / d : seat === 0 ? 1 : -1;
  const ny = d > 1e-9 ? dy / d : 0;
  s.px = m.x + nx * reach;
  s.py = m.y + ny * reach;
  const rvx = s.pvx - m.vx;
  const rvy = s.pvy - m.vy;
  const along = rvx * nx + rvy * ny;
  if (along >= 0) return false;
  s.pvx -= (1 + HIT_BOUNCE) * along * nx;
  s.pvy -= (1 + HIT_BOUNCE) * along * ny;
  capSpeed(s);
  if (s.hitCooldown[seat] <= 0) {
    s.hit = [s.hit[0] + 1, round(s.px), round(s.py), round(Math.min(1, -along / PUCK_MAX), 2)];
    s.hitCooldown[seat] = 0.08;
  }
  return true;
}

/** A post at either side of a goal's mouth: a point the puck bounces off. */
function post(s: Puck, x: number, y: number): void {
  const dx = s.px - x;
  const dy = s.py - y;
  const d = Math.hypot(dx, dy);
  if (d >= PUCK_R || d < 1e-9) return;
  const nx = dx / d;
  const ny = dy / d;
  s.px = x + nx * PUCK_R;
  s.py = y + ny * PUCK_R;
  const along = s.pvx * nx + s.pvy * ny;
  if (along < 0) {
    s.pvx -= (1 + WALL_BOUNCE) * along * nx;
    s.pvy -= (1 + WALL_BOUNCE) * along * ny;
  }
}

function bounce(s: Puck, axis: 'x' | 'y'): void {
  const speed = Math.abs(axis === 'x' ? s.pvx : s.pvy);
  if (axis === 'x') s.pvx = -s.pvx * WALL_BOUNCE;
  else s.pvy = -s.pvy * WALL_BOUNCE;
  if (speed > 0.6) s.wall = [s.wall[0] + 1, round(s.px), round(s.py)];
}

/** The rails, and the goals in the ends. Returns the seat that scored, or -1. */
export function rails(s: Puck): number {
  const top = PUCK_R;
  const bottom = TABLE_H - PUCK_R;
  const g0 = TABLE_H / 2 - GOAL_HALF;
  const g1 = TABLE_H / 2 + GOAL_HALF;
  const inMouth = s.py > g0 && s.py < g1;
  if (s.py < top) {
    s.py = top;
    if (s.pvy < 0) bounce(s, 'y');
  } else if (s.py > bottom) {
    s.py = bottom;
    if (s.pvy > 0) bounce(s, 'y');
  }
  const at = { x: s.px, y: s.py };
  const n = inCorner(at, PUCK_R);
  if (n) {
    s.px = at.x;
    s.py = at.y;
    const along = s.pvx * n[0] + s.pvy * n[1];
    if (along < 0) {
      const speed = Math.abs(along);
      s.pvx -= (1 + WALL_BOUNCE) * along * n[0];
      s.pvy -= (1 + WALL_BOUNCE) * along * n[1];
      if (speed > 0.6) s.wall = [s.wall[0] + 1, round(s.px), round(s.py)];
    }
  }
  for (const end of [0, TABLE_W]) {
    const outward = end === 0 ? -1 : 1;
    const depth = (s.px - end) * outward;
    if (depth > -PUCK_R && inMouth) {
      post(s, end, g0);
      post(s, end, g1);
      // Inside the mouth the sides of the goal keep it in.
      if (depth > 0) s.py = clamp(s.py, g0 + PUCK_R, g1 - PUCK_R);
      if (depth > PUCK_R) return end === 0 ? 1 : 0;
    } else if (depth > -PUCK_R) {
      s.px = end - outward * PUCK_R;
      if (s.pvx * outward > 0) bounce(s, 'x');
    }
  }
  return -1;
}

/**
 * Pinned against a rail by a mallet: the mallet gives way rather than the puck pass through.
 * True if it had to.
 */
export function unpin(s: Puck, m: Mallet, seat: number): boolean {
  const d = Math.hypot(s.px - m.x, s.py - m.y);
  if (d >= PUCK_R + MALLET_R - 1e-6) return false;
  const nx = d > 1e-9 ? (m.x - s.px) / d : seat === 0 ? -1 : 1;
  const ny = d > 1e-9 ? (m.y - s.py) / d : 0;
  const box = half(seat);
  m.x = clamp(s.px + nx * (PUCK_R + MALLET_R), box.x0, box.x1);
  m.y = clamp(s.py + ny * (PUCK_R + MALLET_R), box.y0, box.y1);
  const at = { x: m.x, y: m.y };
  inCorner(at, MALLET_R);
  m.x = at.x;
  m.y = at.y;
  m.vx = 0;
  m.vy = 0;
  // Squeezed against the rail, the puck squirts out along it rather than rattle for ever.
  const towards = s.pvx * nx + s.pvy * ny;
  if (towards > 0) {
    s.pvx -= towards * nx;
    s.pvy -= towards * ny;
  }
  if (Math.hypot(s.pvx, s.pvy) < 0.5) {
    let tx = -ny;
    let ty = nx;
    if (tx * (TABLE_W / 2 - s.px) + ty * (TABLE_H / 2 - s.py) < 0) {
      tx = -tx;
      ty = -ty;
    }
    s.pvx = tx * 0.7;
    s.pvy = ty * 0.7;
  }
  return true;
}

/** The air slowing the puck over one step. */
export function glide(s: Puck, dt: number): void {
  const keep = Math.pow(GLIDE, dt);
  s.pvx *= keep;
  s.pvy *= keep;
}

/**
 * One substep of the puck among the mallets (a null mallet is not on the table): moves it,
 * hits, rails. Returns the seat that scored, or -1, and whether anything changed its course
 * other than the rails.
 */
export function substep(s: Puck, mallets: (Mallet | null)[], sub: number, giveWay: boolean): { scorer: number; touched: boolean } {
  let touched = false;
  s.px += s.pvx * sub;
  s.py += s.pvy * sub;
  mallets.forEach((m, seat) => {
    if (m && strike(s, m, seat)) touched = true;
  });
  const scorer = rails(s);
  if (scorer >= 0) return { scorer, touched };
  if (giveWay) {
    mallets.forEach((m, seat) => {
      if (m && unpin(s, m, seat)) touched = true;
    });
  }
  return { scorer: -1, touched };
}
