/**
 * The lock on the space elevator's gate: a grid of circuit tiles to turn until a signal runs
 * from the port on the left to the one on the right. The backend makes the puzzle and checks
 * the answer, so a page cannot simply claim it got through.
 *
 * A tile is a bit mask of the sides it connects: 1 north, 2 east, 4 south, 8 west.
 */
export interface Puzzle {
  width: number;
  height: number;
  /** The tiles as the player first sees them, row by row. */
  tiles: number[];
  /** The rows of the ports on the left and right edges. */
  entry: number;
  exit: number;
  createdAt: number;
}

const N = 1;
const E = 2;
const S = 4;
const W = 8;
const DIRS = [
  { bit: N, dx: 0, dy: -1, back: S },
  { bit: E, dx: 1, dy: 0, back: W },
  { bit: S, dx: 0, dy: 1, back: N },
  { bit: W, dx: -1, dy: 0, back: E },
];

/** A tile turned a quarter clockwise `times` times. */
export function turn(mask: number, times: number): number {
  let m = mask;
  for (let i = 0; i < ((times % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15;
  return m;
}

export function makePuzzle(width = 6, height = 4, random: () => number = Math.random): Puzzle {
  const entry = Math.floor(random() * height);
  const exit = Math.floor(random() * height);
  const tiles = new Array<number>(width * height).fill(0);
  // A winding path from the entry to the exit, found by a random walk that never crosses itself.
  const path = walk(width, height, entry, exit, random);
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[i];
    let mask = 0;
    const prev = i === 0 ? [-1, entry] : path[i - 1];
    const next = i === path.length - 1 ? [width, exit] : path[i + 1];
    for (const [ox, oy] of [prev, next]) {
      const d = DIRS.find((d) => d.dx === ox - x && d.dy === oy - y)!;
      mask |= d.bit;
    }
    tiles[y * width + x] = mask;
  }
  // Every other tile is a decoy of the same shapes, so the path does not stand out.
  const decoys = [N | S, E | W, N | E, E | S, S | W, W | N, N | E | S, E | S | W];
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === 0) tiles[i] = decoys[Math.floor(random() * decoys.length)];
  }
  // Scrambled, but never left solved.
  let scrambled: number[];
  do {
    scrambled = tiles.map((t) => turn(t, Math.floor(random() * 4)));
  } while (connected({ width, height, tiles: scrambled, entry, exit, createdAt: 0 }, scrambled.map(() => 0)));
  return { width, height, tiles: scrambled, entry, exit, createdAt: Date.now() };
}

function walk(width: number, height: number, entry: number, exit: number, random: () => number): [number, number][] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const path: [number, number][] = [[0, entry]];
    const seen = new Set([`0,${entry}`]);
    let ok = false;
    for (let guard = 0; guard < width * height * 4; guard++) {
      const [x, y] = path[path.length - 1];
      if (x === width - 1 && y === exit && path.length >= width + 2) {
        ok = true;
        break;
      }
      const options = DIRS.filter((d) => {
        const nx = x + d.dx;
        const ny = y + d.dy;
        return nx >= 0 && nx < width && ny >= 0 && ny < height && !seen.has(`${nx},${ny}`);
      });
      if (options.length === 0) break;
      // Lean to the right so the walk gets somewhere, but wander.
      const weighted = options.flatMap((d) => (d.dx === 1 ? [d, d] : [d]));
      const d = weighted[Math.floor(random() * weighted.length)];
      path.push([x + d.dx, y + d.dy]);
      seen.add(`${x + d.dx},${y + d.dy}`);
    }
    if (ok) return path;
  }
  // A straight line, should the walks all fail.
  const path: [number, number][] = [];
  for (let x = 0; x < width; x++) path.push([x, entry]);
  for (let y = entry; y !== exit; y += exit > entry ? 1 : -1) path.push([width - 1, y + (exit > entry ? 1 : -1)]);
  return path;
}

/** Whether, with each tile turned as the player turned it, the signal gets from port to port. */
export function connected(puzzle: Puzzle, turns: number[]): boolean {
  const { width, height, entry, exit } = puzzle;
  if (turns.length !== width * height) return false;
  const tiles = puzzle.tiles.map((t, i) => turn(t, Number(turns[i]) || 0));
  if (!(tiles[entry * width] & W)) return false;
  const seen = new Set<number>([entry * width]);
  const queue = [entry * width];
  while (queue.length) {
    const i = queue.shift()!;
    const x = i % width;
    const y = Math.floor(i / width);
    if (x === width - 1 && y === exit && tiles[i] & E) return true;
    for (const d of DIRS) {
      if (!(tiles[i] & d.bit)) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
      const j = ny * width + nx;
      if (seen.has(j) || !(tiles[j] & d.back)) continue;
      seen.add(j);
      queue.push(j);
    }
  }
  return false;
}
