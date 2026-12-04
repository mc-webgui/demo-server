import type { Game, Result } from '../arcade.ts';
import {
  autopilot,
  bump,
  crossed,
  GATE_LIST,
  GATES,
  gridSpot,
  LAPS,
  LINE,
  newCar,
  stepCar,
  type Car,
  type Controls,
} from '../../pages/src/race-track.ts';

/**
 * Neon Drift, the district's second game: a race round the streets for two to four, seen from
 * above. Three laps, through every gate in order, so no corner can be cut. The first over the
 * line wins; the rest get a little while to finish before the race is called.
 *
 * Scores go out in a form the overlay can sort and spell out: higher is better, and each one
 * holds a finishing position and, for those who finished, their time.
 *   score = (4 - position) * 100000 + (finished ? 99999 - tenths of a second : 0)
 */

/** Seconds the others get to finish once someone has. */
const GRACE = 15;
/** No race goes on longer than this. */
const LIMIT = 240;

interface Racer {
  car: Car;
  input: Controls;
  /** Laps begun: 1 once over the line at the start. */
  lap: number;
  /** The gate it has to go through next. */
  next: number;
  /** Gates gone through so far, for the order of those still racing. */
  gates: number;
  /** Seconds into the race it finished, or 0. */
  fin: number;
  /** Place now, from 1. */
  pos: number;
}

interface RaceState {
  racers: (Racer | null)[];
  /** Seconds since the start. */
  t: number;
  /** When the race is called, once someone has finished; 0 until then. */
  end: number;
  /** Seats in the order they crossed the line for the last time. */
  order: number[];
}

/** How far a racer has got: whole gates, and the way to the next one as a fraction. */
function progress(r: Racer): number {
  const n = LINE.length;
  const sector = n / GATES;
  const prev = (r.next - 1 + GATES) % GATES;
  const from = Math.floor((prev / GATES) * n);
  let along = (r.car.hint - from + n) % n;
  // Before the start line the car is just behind gate 0: count that as a little below zero.
  if (r.gates === 0) along = along > n / 2 ? along - n : 0;
  return r.gates + Math.max(-1, Math.min(0.999, along / sector));
}

function rank(state: RaceState): number[] {
  const seats = state.racers.map((r, i) => (r ? i : -1)).filter((i) => i >= 0);
  seats.sort((a, b) => {
    const ra = state.racers[a]!;
    const rb = state.racers[b]!;
    if (ra.fin && rb.fin) return ra.fin - rb.fin;
    if (ra.fin || rb.fin) return ra.fin ? -1 : 1;
    return progress(rb) - progress(ra);
  });
  seats.forEach((seat, i) => (state.racers[seat]!.pos = i + 1));
  return seats;
}

function result(state: RaceState, winner?: number): Result {
  const order = rank(state);
  const scores = state.racers.map((r) => {
    if (!r) return 0;
    const time = r.fin ? 99999 - Math.min(99998, Math.round(r.fin * 10)) : 0;
    return (4 - r.pos) * 100000 + time;
  });
  return { winner: winner ?? order[0] ?? null, scores };
}

export const race: Game<RaceState> = {
  id: 'race',
  minPlayers: 2,
  maxPlayers: 4,
  rate: 60,
  sendRate: 25,

  /** The winner's time, as 0:46.1: the scores themselves are only for ordering. */
  feedScore(result) {
    const score = result.winner === null ? 0 : result.scores[result.winner] ?? 0;
    const rest = score % 100000;
    if (!rest) return '';
    const tenths = 99999 - rest;
    const seconds = Math.floor(tenths / 10);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.${tenths % 10}`;
  },

  create(players) {
    const racers = Array.from({ length: players }, (_, seat): Racer => {
      const spot = gridSpot(seat);
      return { car: newCar(spot.x, spot.y, spot.a), input: { t: 0, s: 0, b: 0 }, lap: 0, next: 0, gates: 0, fin: 0, pos: seat + 1 };
    });
    return { racers, t: 0, end: 0, order: [] };
  },

  away(state, seat) {
    // A car whose driver lost the line coasts to a stop rather than driving on into a wall.
    const r = state.racers[seat];
    if (r) r.input = { t: 0, s: 0, b: 0 };
  },

  input(state, seat, input) {
    const r = state.racers[seat];
    if (!r || typeof input !== 'object' || input === null) return;
    const clamp = (v: unknown) => (v === 1 || v === -1 ? v : 0);
    r.input = { t: clamp(input.t), s: clamp(input.s), b: input.b ? 1 : 0 };
  },

  step(state, dt) {
    state.t += dt;
    const live = state.racers.filter((r): r is Racer => r !== null);
    for (const [seat, r] of state.racers.entries()) {
      if (!r) continue;
      const x0 = r.car.x;
      const y0 = r.car.y;
      // Over the line for good: the car takes itself round, gently, out of the others' way.
      stepCar(r.car, r.fin ? autopilot(r.car, 0.6) : r.input, dt);
      if (r.fin) continue;
      if (crossed(GATE_LIST[r.next], x0, y0, r.car.x, r.car.y)) {
        if (r.next === 0) {
          if (r.lap === LAPS) {
            r.fin = Math.max(0.1, state.t);
            state.order.push(seat);
            if (!state.end) state.end = state.t + GRACE;
          } else {
            r.lap++;
          }
        }
        r.gates++;
        r.next = (r.next + 1) % GATES;
      }
    }
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) bump(live[i].car, live[j].car);
    }
    rank(state);
    const everyone = live.every((r) => r.fin);
    if (everyone || (state.end && state.t >= state.end) || state.t >= LIMIT) {
      return result(state, state.order[0]);
    }
    return null;
  },

  leave(state, seat) {
    state.racers[seat] = null;
    const left = state.racers.map((r, i) => (r ? i : -1)).filter((i) => i >= 0);
    if (left.length === 1) return result(state, state.order[0] ?? left[0]);
    if (left.length === 0) return { winner: null, scores: state.racers.map(() => 0) };
    return null;
  },

  view(state) {
    return {
      t: Math.round(state.t * 10),
      e: Math.round(state.end * 10),
      L: LAPS,
      // Each car finer than the rows draw it, and with what the rows leave out: a window runs
      // its own car ahead of the backend from this, and the rows alone would put it out.
      k: state.racers.map((r) => {
        if (!r) return null;
        const c = r.car;
        return [
          Math.round(c.x * 100),
          Math.round(c.y * 100),
          Math.round(c.a * 1000),
          Math.round(c.vx * 100),
          Math.round(c.vy * 100),
          Math.round(c.spin * 1000),
          Math.round(c.charge * 1000),
          Math.round(c.pad * 1000),
        ];
      }),
      c: state.racers.map((r) => {
        if (!r) return null;
        const c = r.car;
        const flags = (c.drifting ? 1 : 0) | (c.boosting ? 2 : 0) | (c.off ? 4 : 0) | (r.fin ? 8 : 0);
        return [
          Math.round(c.x * 10),
          Math.round(c.y * 10),
          Math.round(c.a * 100),
          Math.round(Math.hypot(c.vx, c.vy)),
          r.lap,
          r.next,
          Math.round(c.charge * 100),
          Math.round(r.fin * 10),
          flags,
          r.pos,
        ];
      }),
    };
  },
};
