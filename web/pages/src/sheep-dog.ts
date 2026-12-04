/**
 * Sheepdog Trials' dogs, shared: the backend runs every dog with this, and a player's window
 * runs its own dog with it too, ahead of the backend, so the dog answers the mouse at once and
 * goes where the backend will take it.
 *
 * The field is measured in blocks, 32 by 18, so it fills a 16:9 screen.
 */

export const W = 32;
export const H = 18;
export const DOG_SPEED = 7;
export const DOG_RADIUS = 0.6;

/** A pen: its inside, the side it opens on (1 east, -1 west) and the opening's span along y. */
export interface Pen {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  side: 1 | -1;
  g0: number;
  g1: number;
}

export interface Dog {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  left: boolean;
}

export function inside(pen: Pen, x: number, y: number, margin = 0): boolean {
  return x > pen.x0 - margin && x < pen.x1 + margin && y > pen.y0 - margin && y < pen.y1 + margin;
}

/** Keeps something round out of a pen it may not enter, by the shortest way out. */
export function pushOut(pen: Pen, body: { x: number; y: number; vx: number; vy: number }, r: number, throughGap: boolean): void {
  if (!inside(pen, body.x, body.y, r)) return;
  // A loose sheep lined up with the opening may walk in: that is the whole point.
  if (throughGap && body.y > pen.g0 + r * 0.6 && body.y < pen.g1 - r * 0.6) {
    const entering = pen.side === 1 ? body.x > pen.x1 - 1.5 : body.x < pen.x0 + 1.5;
    if (entering) return;
  }
  const dl = body.x - (pen.x0 - r);
  const dr = pen.x1 + r - body.x;
  const dt = body.y - (pen.y0 - r);
  const db = pen.y1 + r - body.y;
  const least = Math.min(dl, dr, dt, db);
  if (least === dl) {
    body.x = pen.x0 - r;
    body.vx = Math.min(body.vx, 0);
  } else if (least === dr) {
    body.x = pen.x1 + r;
    body.vx = Math.max(body.vx, 0);
  } else if (least === dt) {
    body.y = pen.y0 - r;
    body.vy = Math.min(body.vy, 0);
  } else {
    body.y = pen.y1 + r;
    body.vy = Math.max(body.vy, 0);
  }
}

export function clampField(body: { x: number; y: number; vx: number; vy: number }, r: number): void {
  if (body.x < r) [body.x, body.vx] = [r, Math.max(0, body.vx)];
  if (body.x > W - r) [body.x, body.vx] = [W - r, Math.min(0, body.vx)];
  if (body.y < r) [body.y, body.vy] = [r, Math.max(0, body.vy)];
  if (body.y > H - r) [body.y, body.vy] = [H - r, Math.min(0, body.vy)];
}

export function stepDog(dog: Dog, pens: Pen[], dt: number): void {
  const dx = dog.tx - dog.x;
  const dy = dog.ty - dog.y;
  const dist = Math.hypot(dx, dy);
  // Full pelt when far, easing in to stop on the spot rather than circling it.
  const speed = Math.min(DOG_SPEED, dist * 6);
  const wantX = dist > 0.01 ? (dx / dist) * speed : 0;
  const wantY = dist > 0.01 ? (dy / dist) * speed : 0;
  const k = Math.min(1, dt * 12);
  dog.vx += (wantX - dog.vx) * k;
  dog.vy += (wantY - dog.vy) * k;
  dog.x += dog.vx * dt;
  dog.y += dog.vy * dt;
  if (Math.abs(dog.vx) > 0.4) dog.left = dog.vx < 0;
  clampField(dog, DOG_RADIUS);
  for (const pen of pens) pushOut(pen, dog, DOG_RADIUS, false);
}
