import type { Game, Result } from '../arcade.ts';
import { clampField, H, inside, pushOut, stepDog, W, type Dog, type Pen } from '../../pages/src/sheep-dog.ts';

/**
 * Sheepdog Trials, the village's game: a meadow, a flock and a pen for each player. Every player
 * is a dog that runs where they point; sheep shy away from dogs, so a player herds by coming up
 * behind them, and a sheep that wanders into a pen stays there and counts for its owner.
 *
 * The field is measured in blocks, 32 by 18, so it fills a 16:9 screen. The dogs' part is shared
 * with the windows (pages/src/sheep-dog.ts).
 */

const MATCH_SECONDS = 90;

const SHEEP_RADIUS = 0.55;
const SHEEP_WALK = 0.9;
const SHEEP_RUN = 4.2;
/** How close a dog has to come before a sheep minds it. */
const FLEE_RANGE = 4.5;

interface Sheep {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The way it means to wander when nothing bothers it. */
  heading: number;
  /** Seconds left of grazing (standing, head down) or of walking, whichever it is doing. */
  timer: number;
  grazing: boolean;
  /** The seat whose pen it is in, or -1 while it is loose. */
  owner: number;
  scared: boolean;
  left: boolean;
}

interface Match {
  pens: Pen[];
  /** A dog per seat; null once its player has left. */
  dogs: (Dog | null)[];
  flock: Sheep[];
  /** Seconds left. */
  left: number;
  seed: number;
}

/** Pens sit in the corners, or at the middle of either end for two; each opens towards the middle. */
function layout(players: number): Pen[] {
  const pw = 6;
  const ph = 6;
  const gap = 3;
  const make = (x0: number, y0: number, side: 1 | -1): Pen => {
    const mid = y0 + ph / 2;
    return { x0, y0, x1: x0 + pw, y1: y0 + ph, side, g0: mid - gap / 2, g1: mid + gap / 2 };
  };
  const left = 0.6;
  const right = W - 0.6 - pw;
  const top = 0.6;
  const bottom = H - 0.6 - ph;
  if (players <= 2) {
    const y = (H - ph) / 2;
    return [make(left, y, 1), make(right, y, -1)];
  }
  // Seats go round so that the first two face each other across the field, as with two.
  const corners = [make(left, top, 1), make(right, bottom, -1), make(right, top, -1), make(left, bottom, 1)];
  return corners.slice(0, players);
}

function random(match: Match): number {
  // A small generator of its own, so a match does not share Math.random's sequence with anything.
  match.seed = (match.seed + 0x6d2b79f5) >>> 0;
  let t = match.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function stepSheep(s: Sheep, match: Match, dt: number): void {
  let fx = 0;
  let fy = 0;
  let fear = 0;
  if (s.owner < 0) {
    for (const dog of match.dogs) {
      if (!dog) continue;
      const dx = s.x - dog.x;
      const dy = s.y - dog.y;
      const d = Math.hypot(dx, dy);
      if (d < FLEE_RANGE && d > 0.001) {
        const push = 1 - d / FLEE_RANGE;
        fx += (dx / d) * push;
        fy += (dy / d) * push;
        fear = Math.max(fear, push);
      }
    }
  }
  s.scared = fear > 0.05;

  // The flock: keep near the others, but not on top of them.
  let cx = 0;
  let cy = 0;
  let near = 0;
  let sx = 0;
  let sy = 0;
  for (const o of match.flock) {
    if (o === s || o.owner !== s.owner) continue;
    const dx = o.x - s.x;
    const dy = o.y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 16) {
      cx += o.x;
      cy += o.y;
      near++;
    }
    if (d2 < 1.21 && d2 > 1e-6) {
      const d = Math.sqrt(d2);
      sx -= (dx / d) * (1.1 - d);
      sy -= (dy / d) * (1.1 - d);
    }
  }

  let wantX = 0;
  let wantY = 0;
  if (s.scared) {
    const len = Math.hypot(fx, fy) || 1;
    const speed = SHEEP_WALK + (SHEEP_RUN - SHEEP_WALK) * Math.min(1, fear * 1.6);
    wantX = (fx / len) * speed;
    wantY = (fy / len) * speed;
    s.grazing = false;
    s.timer = 0.5 + random(match);
    s.heading = Math.atan2(wantY, wantX);
  } else {
    s.timer -= dt;
    if (s.timer <= 0) {
      s.grazing = !s.grazing;
      s.timer = s.grazing ? 1.5 + random(match) * 3 : 1 + random(match) * 2;
      if (!s.grazing) s.heading += (random(match) - 0.5) * 2.2;
    }
    if (!s.grazing) {
      wantX = Math.cos(s.heading) * SHEEP_WALK;
      wantY = Math.sin(s.heading) * SHEEP_WALK;
    }
  }
  if (near > 0) {
    const pull = s.scared ? 0.35 : 0.25;
    wantX += (cx / near - s.x) * pull;
    wantY += (cy / near - s.y) * pull;
  }
  wantX += sx * 4;
  wantY += sy * 4;

  // Fences and the field's edge are felt a little before they are touched, so a frightened
  // sheep slides along them rather than pinning itself in a corner.
  if (s.owner < 0) {
    const edge = 1.2;
    if (s.x < edge) wantX += (edge - s.x) * 2.5;
    if (s.x > W - edge) wantX -= (s.x - (W - edge)) * 2.5;
    if (s.y < edge) wantY += (edge - s.y) * 2.5;
    if (s.y > H - edge) wantY -= (s.y - (H - edge)) * 2.5;
  }

  const k = Math.min(1, dt * (s.scared ? 7 : 3));
  s.vx += (wantX - s.vx) * k;
  s.vy += (wantY - s.vy) * k;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  if (Math.abs(s.vx) > 0.15) s.left = s.vx < 0;

  if (s.owner >= 0) {
    // Penned: free to amble about inside, never out again.
    const pen = match.pens[s.owner];
    const r = SHEEP_RADIUS;
    if (s.x < pen.x0 + r) [s.x, s.vx, s.heading] = [pen.x0 + r, Math.abs(s.vx), 0];
    if (s.x > pen.x1 - r) [s.x, s.vx, s.heading] = [pen.x1 - r, -Math.abs(s.vx), Math.PI];
    if (s.y < pen.y0 + r) [s.y, s.vy, s.heading] = [pen.y0 + r, Math.abs(s.vy), Math.PI / 2];
    if (s.y > pen.y1 - r) [s.y, s.vy, s.heading] = [pen.y1 - r, -Math.abs(s.vy), -Math.PI / 2];
    return;
  }
  clampField(s, SHEEP_RADIUS);
  match.pens.forEach((pen, seat) => {
    pushOut(pen, s, SHEEP_RADIUS, true);
    // Through the opening and a step inside: it is that pen's now.
    const past = pen.side === 1 ? s.x < pen.x1 - 0.9 : s.x > pen.x0 + 0.9;
    if (s.owner < 0 && inside(pen, s.x, s.y) && past) {
      s.owner = seat;
      s.scared = false;
      s.grazing = false;
      s.timer = 1;
      s.heading = pen.side === 1 ? Math.PI : 0;
    }
  });
}

function counts(match: Match): number[] {
  const out = match.pens.map(() => 0);
  for (const s of match.flock) if (s.owner >= 0) out[s.owner]++;
  return out;
}

function verdict(match: Match): Result {
  const scores = counts(match);
  const best = Math.max(...scores);
  const leaders = scores.map((n, i) => (n === best ? i : -1)).filter((i) => i >= 0);
  return { winner: leaders.length === 1 ? leaders[0] : null, scores };
}

const r1 = (n: number) => Math.round(n * 10);

export const sheep: Game<Match> = {
  id: 'sheep',
  minPlayers: 2,
  maxPlayers: 4,
  rate: 30,
  sendRate: 15,
  // A duel against the clock: it waits for a player whose line dropped.
  pauseWhenAway: true,

  create(players) {
    const pens = layout(players);
    const match: Match = { pens, dogs: [], flock: [], left: MATCH_SECONDS, seed: (Date.now() ^ 0x9e3779b9) >>> 0 };
    // Each dog starts outside its own pen's opening.
    match.dogs = pens.map((pen) => {
      const x = pen.side === 1 ? pen.x1 + 1.5 : pen.x0 - 1.5;
      const y = (pen.g0 + pen.g1) / 2;
      return { x, y, vx: 0, vy: 0, tx: x, ty: y, left: pen.side === -1 };
    });
    // An odd flock for two, so a full count cannot split evenly.
    const total = players <= 2 ? 13 : players === 3 ? 16 : 19;
    for (let i = 0; i < total; i++) {
      const a = random(match) * Math.PI * 2;
      const d = Math.sqrt(random(match)) * 4;
      match.flock.push({
        x: W / 2 + Math.cos(a) * d * 1.5,
        y: H / 2 + Math.sin(a) * d,
        vx: 0,
        vy: 0,
        heading: random(match) * Math.PI * 2,
        timer: random(match) * 3,
        grazing: random(match) < 0.5,
        owner: -1,
        scared: false,
        left: random(match) < 0.5,
      });
    }
    return match;
  },

  input(match, seat, input) {
    const dog = match.dogs[seat];
    if (!dog || typeof input !== 'object' || input === null) return;
    const { x, y } = input as { x: unknown; y: unknown };
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    dog.tx = Math.max(0, Math.min(W, x));
    dog.ty = Math.max(0, Math.min(H, y));
  },

  step(match, dt) {
    match.left = Math.max(0, match.left - dt);
    for (const dog of match.dogs) if (dog) stepDog(dog, match.pens, dt);
    for (const s of match.flock) stepSheep(s, match, dt);
    if (match.left <= 0 || match.flock.every((s) => s.owner >= 0)) return verdict(match);
    return null;
  },

  leave(match, seat) {
    match.dogs[seat] = null;
    const still = match.dogs.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
    if (still.length === 1) return { winner: still[0], scores: counts(match) };
    return null;
  },

  view(match) {
    return {
      w: W,
      h: H,
      t: Math.round(match.left * 10) / 10,
      pens: match.pens.map((p) => [p.x0, p.y0, p.x1, p.y1, p.side, p.g0, p.g1]),
      dogs: match.dogs.map((d) => (d ? [r1(d.x), r1(d.y), d.left ? 1 : 0] : null)),
      // x, y in tenths of a block, the owning seat (-1 loose) and flags: 1 scared, 2 facing left, 4 grazing.
      flock: match.flock.map((s) => [r1(s.x), r1(s.y), s.owner, (s.scared ? 1 : 0) | (s.left ? 2 : 0) | (s.grazing ? 4 : 0)]),
      counts: counts(match),
    };
  },
};
