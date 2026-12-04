import type { Game, Result } from '../arcade.ts';
import {
  glide,
  half,
  clamp,
  moveMallet,
  round,
  strike,
  substep,
  GLIDE,
  GOAL_PAUSE,
  LEAD_CAP,
  leadFor,
  MALLET_R,
  PUCK_R,
  RATE,
  SUBSTEPS,
  TABLE_H,
  TABLE_W,
  type Mallet,
  type Puck,
} from '../../pages/src/hockey-physics.ts';

/**
 * Neon Hockey, the district's game: an air hockey table for two. Seat 0 defends the left goal
 * and plays on the left half, seat 1 the right. Each window sends where its player's mouse is
 * over the table; the mallet goes there as fast as a hand could take it, and hits the puck with
 * whatever speed it had. The physics is shared with the windows (pages/src/hockey-physics.ts).
 *
 * Players on a long line see the puck where it is now, because their window runs it ahead, but
 * their mallet reaches the backend a little late. So when a mallet arrives where the puck was a
 * moment ago, as far back as half that player's line, the backend counts the hit then, and runs
 * the puck on from there. A moving mallet of theirs meets the puck only that way: where the
 * backend has it now is where their hand was a moment ago, and a hit there would be one they
 * never saw. A still one meets it as usual, since then and now it is in the same place. A goal
 * against them waits as long before it counts, in case they saved it. The look back is capped,
 * so a slow line cannot reach far into the other player's present.
 */

const TO_WIN = 7;
const TIME_CAP = 240;
const SERVE_SPEED = 0.35;
/** A puck left lying this long rolls back towards the middle, as on a table not quite level. */
const REST_LIMIT = 3;
/** The puck's last few steps, for looking back. */
const HISTORY = Math.ceil(LEAD_CAP * RATE) + 2;
/** A line shorter than this, there and back halved, needs no looking back. */
const LEAD_MIN = 0.02;
/** A mallet slower than this is still, for the purpose: then and now it is in the same place. */
const STILL = 0.3;

interface Past {
  px: number;
  py: number;
  pvx: number;
  pvy: number;
  /** The course number it was on: a hit, a goal or a serve starts a new one. */
  course: number;
}

interface Hockey extends Puck {
  mallets: [Mallet, Mallet];
  score: [number, number];
  /** Seconds played. */
  clock: number;
  /** Seconds left of the pause after a goal; the puck waits in the middle. */
  pause: number;
  /** The side the puck goes to when the pause ends: -1 left, 1 right. */
  serve: number;
  /** The last goal: who scored, and a number that changes with every goal. */
  goal: [number, number];
  /** Seconds the puck has lain still. */
  rest: number;
  /** How far back each seat's hits are looked for, in seconds: half their line, capped. */
  lead: [number, number];
  course: number;
  past: Past[];
  /** Hits counted by looking back, for the tests and the log. */
  lookedBack: number;
  /** A goal waiting to count: who scored, and the clock when it does. */
  pending: { scorer: number; at: number } | null;
}

function mallet(seat: number): Mallet {
  const x = seat === 0 ? 0.25 : TABLE_W - 0.25;
  return { x, y: TABLE_H / 2, vx: 0, vy: 0, tx: x, ty: TABLE_H / 2 };
}

function centre(s: Hockey): void {
  s.px = TABLE_W / 2;
  s.py = TABLE_H / 2;
  s.pvx = 0;
  s.pvy = 0;
  s.course++;
  s.past = [];
}

function verdict(s: Hockey): Result {
  const [a, b] = s.score;
  return { winner: a === b ? null : a > b ? 0 : 1, scores: [a, b] };
}

/** A goal for this seat. True if it wins the match. */
function scored(s: Hockey, scorer: number): boolean {
  s.score[scorer] += 1;
  s.goal = [scorer, s.goal[1] + 1];
  s.pause = GOAL_PAUSE;
  // The puck goes back to whoever let it in.
  s.serve = scorer === 0 ? 1 : -1;
  centre(s);
  return s.score[scorer] >= TO_WIN;
}

/**
 * A mallet now where the puck was a moment ago, as long ago as its player's window saw it:
 * the hit happened, as far as that player could tell. The puck is struck as it was then and
 * run on to now among the mallets as they are. Returns the scoring seat, -1 if nobody scored,
 * or null if there was no such hit.
 */
function lookBack(s: Hockey, seat: number, dt: number): number | null {
  const lead = s.lead[seat];
  const steps = Math.round(lead / dt);
  // The newest entry is the end of the step before this one: one step ago.
  if (steps < 1 || steps > s.past.length) return null;
  const then = s.past[s.past.length - steps];
  // Something has changed the puck's course since: what the player saw then is gone.
  if (then.course !== s.course) return null;
  const m = s.mallets[seat];
  if (Math.hypot(then.px - m.x, then.py - m.y) >= PUCK_R + MALLET_R) return null;
  // Still touching now as well, for a mallet that meets the puck as usual: that hit has it.
  if (!lagging(s, seat) && Math.hypot(s.px - m.x, s.py - m.y) < PUCK_R + MALLET_R) return null;
  const puck: Puck = { px: then.px, py: then.py, pvx: then.pvx, pvy: then.pvy, hit: s.hit, wall: s.wall, hitCooldown: [0, 0] };
  if (!strike(puck, m, seat)) return null;
  const sub = dt / SUBSTEPS;
  // The mallets stand where they are now while the puck catches up: neither gives way.
  const still = s.mallets.map((x) => ({ ...x }));
  let scorer = -1;
  // The puck's new course becomes its history, so a second touch soon after can be found too.
  const course = s.course + 1;
  const past: Past[] = [];
  replay: for (let i = 0; i < steps; i++) {
    glide(puck, dt);
    for (let j = 0; j < SUBSTEPS; j++) {
      scorer = substep(puck, still, sub, false).scorer;
      if (scorer >= 0) break replay;
    }
    if (i < steps - 1) past.push({ px: puck.px, py: puck.py, pvx: puck.pvx, pvy: puck.pvy, course });
  }
  s.px = puck.px;
  s.py = puck.py;
  s.pvx = puck.pvx;
  s.pvy = puck.pvy;
  s.hit = puck.hit;
  s.wall = puck.wall;
  s.hitCooldown[seat] = 0.08;
  s.course = course;
  s.past = scorer >= 0 ? [] : past;
  s.lookedBack++;
  // A goal that was waiting did not happen after all: the player got to it first.
  s.pending = null;
  return scorer;
}

/** A player on a long line whose mallet is on the move: it meets the puck only looking back. */
function lagging(s: Hockey, seat: number): boolean {
  const m = s.mallets[seat];
  return s.lead[seat] >= LEAD_MIN && Math.hypot(m.vx, m.vy) > STILL;
}

/**
 * The puck went in. Against a player on a long line it waits there for as long as their line,
 * in case looking back finds they saved it. True if the match is won.
 */
function inGoal(s: Hockey, scorer: number): boolean {
  const keeper = 1 - scorer;
  if (s.lead[keeper] >= LEAD_MIN) {
    s.pending = { scorer, at: s.clock + s.lead[keeper] };
    s.pvx = 0;
    s.pvy = 0;
    return false;
  }
  return scored(s, scorer);
}

/** The puck's place this step, for looking back to. */
function remember(s: Hockey): void {
  s.past.push({ px: s.px, py: s.py, pvx: s.pvx, pvy: s.pvy, course: s.course });
  if (s.past.length > HISTORY) s.past.shift();
}

export const hockey: Game<Hockey> = {
  id: 'hockey',
  minPlayers: 2,
  maxPlayers: 2,
  rate: RATE,
  sendRate: 30,
  // A duel against the clock: it waits for a player whose line dropped.
  pauseWhenAway: true,

  create() {
    const s: Hockey = {
      px: 0, py: 0, pvx: 0, pvy: 0,
      mallets: [mallet(0), mallet(1)],
      score: [0, 0],
      clock: 0,
      pause: 0.6,
      serve: Math.random() < 0.5 ? -1 : 1,
      goal: [-1, 0],
      hit: [0, 0, 0, 0],
      wall: [0, 0, 0],
      hitCooldown: [0, 0],
      rest: 0,
      lead: [0, 0],
      course: 0,
      past: [],
      lookedBack: 0,
      pending: null,
    };
    centre(s);
    return s;
  },

  input(s, seat, input, net) {
    if (!input || typeof input.x !== 'number' || typeof input.y !== 'number') return;
    if (!Number.isFinite(input.x) || !Number.isFinite(input.y)) return;
    const box = half(seat);
    const m = s.mallets[seat];
    m.tx = clamp(input.x, box.x0, box.x1);
    m.ty = clamp(input.y, box.y0, box.y1);
    // This input's own trip when the page stamped it, half the smoothed ping when it did not.
    s.lead[seat] = leadFor(net?.late ?? (net?.rtt ?? 0) / 2);
  },

  step(s, dt) {
    s.clock += dt;
    s.hitCooldown[0] -= dt;
    s.hitCooldown[1] -= dt;
    const sub = dt / SUBSTEPS;
    if (s.pause > 0) {
      s.pause -= dt;
      for (let i = 0; i < SUBSTEPS; i++) for (const m of s.mallets) moveMallet(m, sub);
      if (s.pause <= 0) {
        s.pause = 0;
        centre(s);
        s.pvx = SERVE_SPEED * s.serve;
        s.pvy = (Math.random() - 0.5) * 0.3;
      }
    } else if (s.pending) {
      // The puck lies in the goal while the goal waits to count; the mallets go on moving.
      for (let i = 0; i < SUBSTEPS; i++) for (const m of s.mallets) moveMallet(m, sub);
      const scorer = lookBack(s, 1 - s.pending.scorer, dt);
      if (scorer !== null) {
        if (scorer >= 0 && inGoal(s, scorer)) return verdict(s);
      } else if (s.clock >= s.pending.at) {
        const { scorer: who } = s.pending;
        s.pending = null;
        if (scored(s, who)) return verdict(s);
      }
      if (s.pause <= 0) remember(s);
    } else {
      glide(s, dt);
      // Nobody can reach a puck lying in an empty half but its owner: if they leave it, it comes out.
      s.rest = Math.hypot(s.pvx, s.pvy) < 0.2 ? s.rest + dt : 0;
      if (s.rest > REST_LIMIT) {
        s.rest = 0;
        const gap = TABLE_W / 2 - s.px;
        // Just enough to glide a little past the centre line.
        s.pvx += Math.sign(gap || 1) * (Math.abs(gap) + 0.15) * -Math.log(GLIDE);
        s.course++;
      }
      // Which mallets meet the puck now; the others only looking back.
      const here = s.mallets.map((m, seat) => (lagging(s, seat) ? null : m));
      let went = -1;
      for (let i = 0; i < SUBSTEPS; i++) {
        for (const m of s.mallets) moveMallet(m, sub);
        const { scorer, touched } = substep(s, here, sub, true);
        if (touched) s.course++;
        if (scorer >= 0) {
          went = scorer;
          break;
        }
      }
      if (went >= 0) {
        if (inGoal(s, went)) return verdict(s);
      } else {
        // The longer line first: it is the one that most needs looking back for.
        const order = s.lead[0] >= s.lead[1] ? [0, 1] : [1, 0];
        for (const seat of order) {
          const scorer = lookBack(s, seat, dt);
          if (scorer === null) continue;
          if (scorer >= 0 && inGoal(s, scorer)) return verdict(s);
          break;
        }
      }
      if (s.pause <= 0) remember(s);
    }
    if (s.clock >= TIME_CAP) return verdict(s);
    return null;
  },

  leave(s, seat) {
    const other = 1 - seat;
    return { winner: other, scores: [...s.score] };
  },

  view(s) {
    return {
      p: [round(s.px), round(s.py), round(s.pvx, 2), round(s.pvy, 2)],
      m: s.mallets.map((m) => [round(m.x), round(m.y)]),
      s: s.score,
      t: round(TIME_CAP - s.clock, 1),
      w: round(s.pause, 2),
      g: s.goal,
      h: s.hit,
      b: s.wall,
    };
  },
};
