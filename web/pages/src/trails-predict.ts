import type { ArcadeLink } from './arcade';
import { COLS, ROWS, type TrailsView } from './trails-draw';

/**
 * The player's own craft in their window, run ahead of the pictures: on a slow line the newest
 * picture is already old when it comes, and a craft drawn from it would turn a cell or three
 * after its player pressed. So the window works out where the backend has the craft now, turns
 * it the moment a key goes down, and tells the backend at which cell it turned; the backend makes
 * the turn there if it fairly can (server/games/trails.ts).
 *
 * The craft is drawn a step behind where the backend has it, so that a turn always lands on the
 * cell it is about to reach rather than one it has passed. Each new picture is the truth: the
 * craft is traced again from it, with the turns the backend has not shown yet, and if that puts
 * it somewhere else (a turn refused, or made later) it slides over rather than jumps.
 */

const SPEED = 13;
const STEP_MS = 1000 / SPEED;
/** As the backend has it: how far back a turn can still be made where it was meant. */
const MAX_REACH = 4;
/** The furthest the craft runs on past the newest picture, should pictures stop coming. */
const MAX_LEAD = 12;
/** A correction this big or less slides over this long; anything bigger is a jump. */
const SLIDE_MS = 140;

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

interface LocalTurn {
  d: number;
  at: number;
  r: number;
  /** The input's number, to tell from the pictures whether the backend has seen it. */
  n: number;
}

/** The own craft as it should be drawn now. */
export interface OwnCraft {
  r: number;
  /** The head, in cells, fractional while it slides from one cell to the next. */
  x: number;
  y: number;
  d: number;
  /** Turn points, flat x,y pairs, from the start; the head closes the line. */
  path: number[];
  alive: boolean;
  /** Down, but a turn now could still undo it: drawn stopped, not burst. */
  held: boolean;
}

/** One craft's cells this round, as a picture has them, and where it turned. */
interface Traced {
  cells: [number, number][];
  /** Direction after each turn, by the move count it was made at. */
  turns: Map<number, number>;
  /** The turn points with their move counts, start included. */
  points: { x: number; y: number; at: number }[];
}

function trace(path: number[], head: number[], d: number): Traced {
  const cells: [number, number][] = [];
  const points: { x: number; y: number; at: number }[] = [];
  const turns = new Map<number, number>();
  const corners: [number, number][] = [];
  for (let i = 0; i + 1 < path.length; i += 2) corners.push([path[i], path[i + 1]]);
  if (!corners.length) corners.push([head[0], head[1]]);
  let [x, y] = corners[0];
  cells.push([x, y]);
  points.push({ x, y, at: 0 });
  const stops = [...corners.slice(1), [head[0], head[1]] as [number, number]];
  stops.forEach(([tx, ty], i) => {
    const isTurn = i < stops.length - 1;
    while (x !== tx || y !== ty) {
      x += Math.sign(tx - x);
      y += Math.sign(ty - y);
      cells.push([x, y]);
    }
    if (isTurn) {
      const at = cells.length - 1;
      points.push({ x, y, at });
      const [nx, ny] = stops[i + 1];
      const dir = nx === x && ny === y ? d : ny < y ? 0 : nx > x ? 1 : ny > y ? 2 : 3;
      turns.set(at, dir);
    }
  });
  return { cells, turns, points };
}

export class Predictor {
  private readonly link: ArcadeLink<TrailsView>;
  private turns: LocalTurn[] = [];
  /** Where the craft was drawn last, and how far off the newest tracing it is being slid from. */
  private drawn: { x: number; y: number; shownX: number; shownY: number; at: number; r: number } | null = null;
  private slide: { dx: number; dy: number; until: number } | null = null;
  /** What happened, for anyone checking: turns sent, corrections seen. */
  readonly stats = { turns: 0, corrections: 0, jumps: 0, dropped: 0 };

  constructor(link: ArcadeLink<TrailsView>) {
    this.link = link;
  }

  /** The craft's move count as drawn now: a step behind where the backend has it. */
  private drawnMoves(view: TrailsView, frameAt: number): number {
    const ahead = (this.link.trueNow() - frameAt) / STEP_MS;
    return Math.max(0, view.s + Math.min(MAX_LEAD, Math.max(0, ahead)) - 1);
  }

  /** A key went down: turn now, and tell the backend where. */
  press(d: number): void {
    const frame = this.link.latestFrame();
    const seat = this.link.seat;
    const view = frame?.view;
    const room = this.link.room;
    // Outside a round there is nothing to turn: the backend would drop it anyway.
    if (!frame || !view || seat < 0 || room?.phase !== 'play' || view.p > 0 || !view.c[seat]) {
      this.link.input({ d });
      return;
    }
    const own = this.compute(view, frame.acks[seat] ?? 0, frame.at, seat);
    if (!own) return;
    const last = this.turns.filter((t) => t.r === view.r).at(-1);
    const dirNow = own.dirAtEnd;
    if (d === dirNow || d === (dirNow + 2) % 4) return;
    // Stopped short of a wall or a trail, the craft stands on its last cell: a turn now is a
    // turn there, and the backend makes it if it is not too late (see server/games/trails.ts).
    const reached = own.stoppedAt >= 0 ? Math.min(Math.ceil(own.moves - 1e-6), own.stoppedAt) : Math.ceil(own.moves - 1e-6);
    const at = Math.max(reached, last ? last.at + 1 : 0, own.lastTurn + 1);
    const n = this.link.input({ d, at, r: view.r });
    this.turns.push({ d, at, r: view.r, n });
    this.stats.turns++;
  }

  /** The own craft to draw now, or null to draw it from the pictures like any other. */
  own(): OwnCraft | null {
    const frame = this.link.latestFrame();
    const seat = this.link.seat;
    if (!frame || seat < 0 || this.link.room?.phase !== 'play') return null;
    const view = frame.view;
    if (view.p > 0 || !view.c[seat] || view.c[seat][4]) {
      this.drawn = null;
      return null;
    }
    const own = this.compute(view, frame.acks[seat] ?? 0, frame.at, seat);
    if (!own) return null;
    const now = performance.now();
    // A tracing that puts the head somewhere it could not have got to on its own is a correction.
    const prev = this.drawn;
    if (prev && prev.r === view.r && own.alive) {
      const dt = (now - prev.at) / STEP_MS;
      const off = Math.abs(own.x - prev.x) + Math.abs(own.y - prev.y);
      if (off > dt + 0.6) {
        this.stats.corrections++;
        // Slide from where it was on screen, wherever that was.
        const dx = prev.shownX - own.x;
        const dy = prev.shownY - own.y;
        if (Math.abs(dx) + Math.abs(dy) <= 3) this.slide = { dx, dy, until: now + SLIDE_MS };
        else {
          this.stats.jumps++;
          this.slide = null;
        }
      }
    }
    const offset = this.slideOffset(now);
    const x = own.x + offset.dx;
    const y = own.y + offset.dy;
    this.drawn = { x: own.x, y: own.y, shownX: x, shownY: y, at: now, r: view.r };
    return { r: view.r, x, y, d: own.d, path: own.path, alive: own.alive, held: own.held };
  }

  private slideOffset(now: number): { dx: number; dy: number } {
    const s = this.slide;
    if (!s || now >= s.until) return { dx: 0, dy: 0 };
    const k = (s.until - now) / SLIDE_MS;
    return { dx: s.dx * k, dy: s.dy * k };
  }

  /**
   * Traces the craft from the newest picture to now: the backend's cells up to the first turn it
   * has not shown, then on with the player's own turns, stopping short of anything in the way.
   */
  private compute(view: TrailsView, ack: number, frameAt: number, seat: number) {
    const craft = view.c[seat];
    const traced = trace(view.t[seat] ?? [], craft, craft[2]);
    const serverMoves = traced.cells.length - 1;
    // Keep the turns the backend may still make: not seen yet, or waiting for their cell, or
    // made where they were meant. One it has seen and not made there was refused or made later.
    this.turns = this.turns.filter((t) => {
      if (t.r !== view.r) return false;
      const made = traced.turns.get(t.at) === t.d;
      if (made) return t.at >= serverMoves - 8;
      if (t.n > ack || t.at >= serverMoves) {
        if (t.at < serverMoves - MAX_REACH - 2 && t.n <= ack) return false;
        return true;
      }
      this.stats.dropped++;
      return false;
    });
    const open = this.turns.filter((t) => traced.turns.get(t.at) !== t.d);
    const lastTurn = Math.max(-1, ...traced.turns.keys());
    const alive = craft[3] === 1 || open.length > 0;
    const held = !alive && craft[5] === 1;
    const moves = this.drawnMoves(view, frameAt);
    const whole = Math.floor(moves);
    const base = Math.min(serverMoves, ...open.map((t) => t.at));
    const dirAfter = (m: number): number => {
      if (m < serverMoves) {
        const [ax, ay] = traced.cells[m];
        const [bx, by] = traced.cells[m + 1];
        return by < ay ? 0 : bx > ax ? 1 : by > ay ? 2 : 3;
      }
      return craft[2];
    };

    // The craft as drawn is no further on than the backend has it: just its cells.
    if (whole <= base || (!alive && open.length === 0)) {
      const h = Math.min(whole, serverMoves);
      const [hx, hy] = traced.cells[h];
      let d = dirAfter(h);
      const turnHere = open.find((t) => t.at === h);
      if (turnHere) d = turnHere.d;
      const path: number[] = [];
      for (const p of traced.points) if (p.at <= h) path.push(p.x, p.y);
      if (turnHere && path[path.length - 2] !== hx) path.push(hx, hy);
      const frac = h === whole && craft[3] === 1 ? moves - whole : 0;
      const nx = hx + DX[d];
      const ny = hy + DY[d];
      const go = this.free(view, seat, nx, ny, traced, h);
      return {
        x: hx + (go ? DX[d] * frac : 0),
        y: hy + (go ? DY[d] * frac : 0),
        stoppedAt: !go && h === whole ? h : -1,
        d,
        path,
        alive: craft[3] === 1 || alive,
        held,
        moves,
        dirAtEnd: open.length ? open[open.length - 1].d : craft[2],
        lastTurn,
      };
    }

    // On from the backend's cells with the player's own turns.
    let [x, y] = traced.cells[base];
    let d = dirAfter(base);
    const path: number[] = [];
    for (const p of traced.points) if (p.at <= base) path.push(p.x, p.y);
    let m = base;
    let blocked = false;
    const turnAt = (k: number): number | undefined => open.find((t) => t.at === k)?.d;
    while (true) {
      const td = turnAt(m);
      if (td !== undefined && td !== d) {
        d = td;
        if (path[path.length - 2] !== x || path[path.length - 1] !== y) path.push(x, y);
      }
      if (m >= whole) break;
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!this.free(view, seat, nx, ny, traced, base)) {
        blocked = true;
        break;
      }
      x = nx;
      y = ny;
      m++;
    }
    const frac = blocked ? 0 : moves - whole;
    const ahead = !blocked && this.free(view, seat, x + DX[d], y + DY[d], traced, base);
    return {
      x: x + (ahead ? DX[d] * frac : 0),
      y: y + (ahead ? DY[d] * frac : 0),
      stoppedAt: ahead ? -1 : m,
      d,
      path,
      alive,
      held,
      moves,
      dirAtEnd: open.length ? open[open.length - 1].d : d,
      lastTurn,
    };
  }

  private gridKey: TrailsView | null = null;
  private grid = new Uint8Array(COLS * ROWS);
  private ownIndex = new Int32Array(COLS * ROWS);

  /** Whether a cell is clear, leaving out the craft's own cells after move `from`. */
  private free(view: TrailsView, seat: number, x: number, y: number, traced: Traced, from: number): boolean {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
    if (this.gridKey !== view) this.fill(view, seat, traced);
    const i = y * COLS + x;
    if (!this.grid[i]) return true;
    return this.grid[i] === seat + 1 && this.ownIndex[i] > from;
  }

  private fill(view: TrailsView, seat: number, traced: Traced): void {
    this.gridKey = view;
    this.grid.fill(0);
    view.c.forEach((craft, s) => {
      if (craft[4] && !craft[3] && (view.t[s]?.length ?? 0) <= 2) return;
      const cells = s === seat ? traced.cells : trace(view.t[s] ?? [], craft, craft[2]).cells;
      cells.forEach(([cx, cy], m) => {
        const i = cy * COLS + cx;
        this.grid[i] = s + 1;
        if (s === seat) this.ownIndex[i] = m;
      });
    });
  }
}
