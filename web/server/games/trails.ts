import type { Game, Net, Result } from '../arcade.ts';

/**
 * Orbit Trails, the station's game: two to four crafts on a grid, each leaving a solid trail of
 * light behind it. Touch a trail, yours or anyone's, or the edge, and the craft is gone. The
 * last one flying takes the round; three rounds take the match.
 *
 * Crafts move one cell per step. A player says which way to go and at which cell: the window
 * runs its own craft ahead of the pictures, so the cell is the one its player saw the craft
 * reach. A turn that arrives after its craft has passed that cell is made where it was meant,
 * the craft's last few cells traced again, as long as that is fair to everyone else:
 *
 * - it reaches back no more than a few steps, fewer for a player on a quick line (`reach`);
 * - the new cells are all free now, and the edge is not in the way;
 * - nobody else went down in that time at a cell the change touches: one the craft no longer
 *   passes through, one it now does, or where it went down itself.
 *
 * Otherwise the turn is made at once. A craft that goes down can be saved the same way, by a
 * turn its player made in time: for as many steps as its player's turns may reach back, the
 * crash is pending, the craft stopped where it hit, and the round is not called. A craft that
 * would have gone down a cell or two further on, had the turn come in time, goes down there.
 */

export const COLS = 80;
export const ROWS = 45;
/** Cells per second, and so steps per second. */
const SPEED = 13;
const STEP_MS = 1000 / SPEED;
const WINS = 3;
/** Past this many rounds the leader takes the match, or nobody does. */
const MAX_ROUNDS = 9;
/** Steps between rounds: the end of the last one stays up for the first half, then the crafts line up. */
const PAUSE = Math.round(SPEED * 2.4);
/** The furthest back a turn is made where it was meant: 4 steps, about 300 ms. */
const MAX_REACH = 4;
/** The furthest ahead a turn waits for its cell: a window whose clock runs fast. */
const MAX_AHEAD = 4;

/** Up, right, down, left. */
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

/** Where each craft starts and which way it faces, by the number of players: symmetric, so no seat is luckier. */
const SPAWNS: Record<number, [number, number, number][]> = {
  2: [[14, 22, 1], [65, 22, 3]],
  3: [[12, 30, 1], [67, 30, 3], [40, 5, 2]],
  4: [[12, 11, 1], [67, 33, 3], [67, 11, 2], [12, 33, 0]],
};

interface Turn {
  d: number;
  /** The move count at which to turn: the craft turns standing on the cell it reached after that many moves. */
  at: number;
}

interface Craft {
  x: number;
  y: number;
  d: number;
  /** Turns waiting for their cell, in order. */
  queue: Turn[];
  alive: boolean;
  /** Moves made this round. */
  moves: number;
  /** Every cell it has been on this round, in order: cells[m] after m moves. */
  cells: number[];
  /** The trail as the points where it turned, x and y in turn, from where it started. */
  path: number[];
  /** The move count at each of those points: 0 for the start. */
  turnAt: number[];
  /** The round step it went down at, and the cell it went for: -1 for the edge. */
  downAt: number;
  downCell: number;
}

interface Trails {
  players: number;
  grid: Uint8Array;
  crafts: Craft[];
  /** Seats whose player has left: no craft for them in later rounds. */
  gone: boolean[];
  wins: number[];
  round: number;
  /** Steps made in this round. */
  rs: number;
  /** Steps left in the pause between rounds, or 0 while a round runs. */
  pause: number;
  /** Who took the round just over: a seat, -1 for nobody, -2 before the first. */
  roundWinner: number;
  tick: number;
  /** How far back each seat's turns may reach, as its line last said: the most until it has. */
  reach: number[];
}

/** The match as pages draw it. */
export interface TrailsView {
  /** Step count, for smoothing between pictures. */
  k: number;
  /** Round number, from 1. */
  r: number;
  /** Steps made in this round: a flying craft's move count. */
  s: number;
  /** Rounds won, by seat. */
  w: number[];
  /** Steps left between rounds; 0 while flying. */
  p: number;
  /** Who took the last round: a seat, -1 nobody, -2 none yet. */
  rw: number;
  /**
   * Each craft as [x, y, direction, alive 1/0, gone 1/0, pending 1/0]: pending is a crash that
   * a late turn may still undo, so not one to make much of yet.
   */
  c: number[][];
  /** Each craft's trail as turn points, flat x,y pairs; the head closes it. */
  t: number[][];
}

function newRound(s: Trails): void {
  s.grid.fill(0);
  s.rs = 0;
  const spawns = SPAWNS[s.players] ?? SPAWNS[4];
  s.crafts = spawns.slice(0, s.players).map(([x, y, d], seat) => {
    const alive = !s.gone[seat];
    if (alive) s.grid[y * COLS + x] = seat + 1;
    return { x, y, d, queue: [], alive, moves: 0, cells: [y * COLS + x], path: [x, y], turnAt: [0], downAt: -1, downCell: -1 };
  });
}

function aliveCount(s: Trails): number {
  return s.crafts.filter((c) => c.alive).length;
}

/** A crash that a turn from its player may still undo. */
function undecided(s: Trails, seat: number): boolean {
  const c = s.crafts[seat];
  return !c.alive && !s.gone[seat] && c.downAt >= 0 && s.rs - c.downAt < s.reach[seat];
}

function result(s: Trails, winner: number | null): Result {
  return { winner, scores: [...s.wins] };
}

/** The round is over: score it, and end the match or pause before the next. */
function endRound(s: Trails): Result | null {
  let survivor = s.crafts.findIndex((c) => c.alive);
  if (survivor < 0) {
    // Nobody left flying: the last one to go down was the last one flying, if only one did.
    const last = Math.max(...s.crafts.map((c) => (s.gone[s.crafts.indexOf(c)] ? -1 : c.downAt)));
    const lasts = s.crafts.flatMap((c, i) => (c.downAt === last && last >= 0 && !s.gone[i] ? [i] : []));
    survivor = lasts.length === 1 ? lasts[0] : -1;
  }
  s.roundWinner = survivor;
  if (survivor >= 0) {
    s.wins[survivor] += 1;
    if (s.wins[survivor] >= WINS) return result(s, survivor);
  }
  if (s.round >= MAX_ROUNDS) {
    const best = Math.max(...s.wins);
    const leaders = s.wins.flatMap((w, i) => (w === best ? [i] : []));
    return result(s, leaders.length === 1 ? leaders[0] : null);
  }
  s.pause = PAUSE;
  return null;
}

/** How far back a turn may reach for this player: the line's one-way time and a margin, in steps. */
function reach(net: Net | undefined): number {
  const rtt = net?.rtt ?? 0;
  return Math.max(2, Math.min(MAX_REACH, Math.ceil((rtt / 2 + 80) / STEP_MS)));
}

function cellAt(x: number, y: number): number {
  return x < 0 || y < 0 || x >= COLS || y >= ROWS ? -1 : y * COLS + x;
}

/**
 * Makes a turn at move count `at`, which the craft has already passed (or where it went down),
 * by tracing its cells from there again. False, and nothing changed, if that is not fair.
 */
function turnBack(s: Trails, seat: number, d: number, at: number): boolean {
  const c = s.crafts[seat];
  // Where it should be now: as far as it has gone, or for a craft that went down, as far as the
  // others have gone since.
  const target = c.alive ? c.moves : s.rs;
  const k = target - at;
  if (k <= 0) return false;
  const from = c.cells[at];
  let x = from % COLS;
  let y = Math.floor(from / COLS);
  const old = c.cells.slice(at + 1);
  const oldSet = new Set(old);
  const fresh: number[] = [];
  /** The cell the new way runs into, if it does, for a craft that went down anyway. */
  let wall = -2;
  for (let i = 0; i < k; i++) {
    const cell = cellAt(x + DX[d], y + DY[d]);
    // Its own old cells are about to be freed; anything else in the way and the turn stands as it was.
    if (cell < 0 || (s.grid[cell] !== 0 && !oldSet.has(cell)) || fresh.includes(cell)) {
      // A flying craft is not sent into it after the fact. One already down would have gone down
      // there instead, had the turn come in time: so it does, at that step.
      if (c.alive) return false;
      wall = cell;
      break;
    }
    x += DX[d];
    y += DY[d];
    fresh.push(cell);
  }
  // Nobody else's crash may hang on the cells this changes.
  const touched = new Set([...old, ...fresh]);
  if (!c.alive && c.downCell >= 0) touched.add(c.downCell);
  if (wall >= 0) touched.add(wall);
  for (let i = 0; i < s.crafts.length; i++) {
    const o = s.crafts[i];
    if (i === seat || o.alive || o.downAt < 0) continue;
    if (o.downAt > at && touched.has(o.downCell)) return false;
  }
  for (const cell of old) s.grid[cell] = 0;
  for (const cell of fresh) s.grid[cell] = seat + 1;
  c.cells.length = at + 1;
  c.cells.push(...fresh);
  // The trail's turn points after `at` go; there are none, as turns come in order.
  while (c.turnAt.length > 1 && c.turnAt[c.turnAt.length - 1] > at) {
    c.turnAt.pop();
    c.path.length -= 2;
  }
  c.path.push(from % COLS, Math.floor(from / COLS));
  c.turnAt.push(at);
  c.d = d;
  c.moves = at + fresh.length;
  c.x = x;
  c.y = y;
  if (wall !== -2) {
    // Down after all, a little later and somewhere else.
    c.downAt = c.moves + 1;
    c.downCell = wall;
  } else if (!c.alive) {
    c.alive = true;
    c.downAt = -1;
    c.downCell = -1;
  }
  return true;
}

export const trails: Game<Trails> = {
  id: 'trails',
  minPlayers: 2,
  maxPlayers: 4,
  rate: SPEED,
  sendRate: SPEED,

  create(players) {
    const s: Trails = {
      players,
      grid: new Uint8Array(COLS * ROWS),
      crafts: [],
      gone: Array(players).fill(false),
      wins: Array(players).fill(0),
      round: 1,
      rs: 0,
      pause: 0,
      roundWinner: -2,
      tick: 0,
      reach: Array(players).fill(MAX_REACH),
    };
    newRound(s);
    return s;
  },

  input(s, seat, input, net) {
    const i = input as { d?: unknown; at?: unknown; r?: unknown } | null;
    const d = i?.d;
    const c = s.crafts[seat];
    if (!c || s.gone[seat] || s.pause > 0 || !Number.isInteger(d) || (d as number) < 0 || (d as number) > 3) return;
    // A turn meant for a round already over.
    if (i?.r !== undefined && i.r !== s.round) return;
    const limit = reach(net);
    s.reach[seat] = limit;
    if (!c.alive && !undecided(s, seat)) return;
    const pending = c.queue[c.queue.length - 1];
    const last = pending ? pending.d : c.d;
    // The same way again changes nothing, and straight back would be into its own trail.
    if (d === last || d === (last + 2) % 4 || c.queue.length >= 3) return;
    // Turns follow one another, a cell apart at least, after the last one made or waiting.
    const lastAt = Math.max(c.turnAt.length > 1 ? c.turnAt[c.turnAt.length - 1] : -1, pending ? pending.at : -1);
    const asked = Number.isInteger(i?.at) ? (i!.at as number) : c.moves;
    let at = Math.max(asked, lastAt + 1);
    if (at < c.moves || (!c.alive && at <= c.moves)) {
      const now = c.alive ? c.moves : s.rs;
      if (now - at <= limit && turnBack(s, seat, d as number, at)) return;
      if (!c.alive) return;
      at = c.moves;
    }
    // A craft that went down can only be turned somewhere it reached.
    if (!c.alive) return;
    c.queue.push({ d: d as number, at: Math.min(at, c.moves + MAX_AHEAD) });
  },

  step(s) {
    s.tick++;
    if (s.pause > 0) {
      s.pause--;
      // Halfway through the pause the arena clears and the crafts line up for the next round.
      if (s.pause === Math.floor(PAUSE / 2)) {
        s.round++;
        newRound(s);
      }
      return null;
    }

    s.rs++;
    const moving = s.crafts.filter((c) => c.alive);
    const targets = new Map<Craft, number>();
    for (const c of moving) {
      if (c.queue.length && c.queue[0].at <= c.moves) {
        const turn = c.queue.shift()!;
        if (turn.d !== c.d) {
          c.path.push(c.x, c.y);
          c.turnAt.push(c.moves);
          c.d = turn.d;
        }
      }
      targets.set(c, cellAt(c.x + DX[c.d], c.y + DY[c.d]));
    }
    // Head on into the same cell: neither gets it.
    const claims = new Map<number, number>();
    for (const cell of targets.values()) if (cell >= 0) claims.set(cell, (claims.get(cell) ?? 0) + 1);
    for (const [c, cell] of targets) {
      if (cell < 0 || s.grid[cell] !== 0 || claims.get(cell)! > 1) {
        c.alive = false;
        c.queue = [];
        c.downAt = s.rs;
        c.downCell = cell;
        continue;
      }
      c.x = cell % COLS;
      c.y = Math.floor(cell / COLS);
      c.moves++;
      c.cells.push(cell);
    }
    for (const [c, cell] of targets) if (c.alive) s.grid[cell] = s.crafts.indexOf(c) + 1;

    // The round is called once at most one is flying and no crash can be undone.
    if (aliveCount(s) > 1) return null;
    return s.crafts.some((_, i) => undecided(s, i)) ? null : endRound(s);
  },

  leave(s, seat) {
    s.gone[seat] = true;
    const craft = s.crafts[seat];
    if (craft) {
      craft.alive = false;
      craft.queue = [];
    }
    const staying = s.gone.flatMap((g, i) => (g ? [] : [i]));
    return staying.length === 1 ? result(s, staying[0]) : null;
  },

  view(s): TrailsView {
    return {
      k: s.tick,
      r: s.round,
      s: s.rs,
      w: s.wins,
      p: s.pause,
      rw: s.roundWinner,
      c: s.crafts.map((c, i) => [c.x, c.y, c.d, c.alive ? 1 : 0, s.gone[i] ? 1 : 0, undecided(s, i) ? 1 : 0]),
      t: s.crafts.map((c) => c.path),
    };
  },
};
