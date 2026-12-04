import { t } from './i18n';
import './i18n-trails';
import type { OwnCraft } from './trails-predict';

/**
 * Draws Orbit Trails (server/games/trails.ts) for both the window a player plays in and the big
 * screen in the rec room: the arena as a holographic grid over the planet's limb, each trail a
 * line of light, crafts at their heads, and a burst where one goes down.
 *
 * The backend moves crafts a whole cell at a time, thirteen times a second. Drawn like that they
 * would hop; so pictures are played back a step behind the newest, sliding each head along
 * between the two pictures either side of the moment drawn.
 */

/** As the backend has them: the arena in cells, cells per second, steps between rounds. */
export const COLS = 80;
export const ROWS = 45;
const SPEED = 13;
const PAUSE = Math.round(SPEED * 2.4);
export const WINS = 3;
const STEP_MS = 1000 / SPEED;

export const COLOURS = ['#62e6ff', '#ffb347', '#ff5fd2', '#a6ff5f'];

export interface TrailsView {
  k: number;
  r: number;
  /** Steps made in this round. */
  s: number;
  w: number[];
  p: number;
  rw: number;
  c: number[][];
  t: number[][];
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  colour: string;
}

interface Ring {
  x: number;
  y: number;
  age: number;
  colour: string;
}

export interface RendererOptions {
  /** The seat to mark as the viewer's own, or -1. */
  me: () => number;
  /** Seat names, for the line between rounds. */
  names: () => string[];
  /** Thicker lines and bigger type, for a screen seen from across a room. */
  big?: boolean;
  /** The viewer's own craft as their window runs it ahead of the pictures, if it does. */
  own?: () => OwnCraft | null;
}

export class TrailsRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly options: RendererOptions;
  private frames: TrailsView[] = [];
  private lastK = -1;
  private lastArrive = 0;
  private renderK = -1;
  private lastDraw = performance.now();
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  /** Crafts already seen going down, as round:seat, so each burst happens once. */
  private crashed = new Set<string>();
  private round = -1;
  private backdrop: HTMLCanvasElement | null = null;
  private backdropKey = '';
  private w = 0;
  private h = 0;
  private cs = 1;
  private ox = 0;
  private oy = 0;

  constructor(canvas: HTMLCanvasElement, options: RendererOptions) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
    this.options = options;
    const loop = (now: number) => {
      this.draw(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** A new picture of the match. */
  feed(view: TrailsView): void {
    if (view.k < this.lastK - 2) this.clear();
    if (view.k <= this.lastK) return;
    this.frames.push(view);
    if (this.frames.length > 40) this.frames.shift();
    this.lastK = view.k;
    this.lastArrive = performance.now();
  }

  /** Forgets every picture: a new match, or the attract mode giving way to one. */
  clear(): void {
    this.frames = [];
    this.lastK = -1;
    this.renderK = -1;
    this.crashed.clear();
  }

  /** The newest picture, for the scores. */
  latest(): TrailsView | null {
    return this.frames[this.frames.length - 1] ?? null;
  }

  private layout(): void {
    const ratio = Math.min(2, devicePixelRatio || 1);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width * ratio));
    const h = Math.max(1, Math.round(rect.height * ratio));
    if (w !== this.canvas.width || h !== this.canvas.height) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.w = w;
    this.h = h;
    // A margin round the arena for its frame, and cells as large as fit.
    const pad = Math.round(Math.min(w, h) * 0.03);
    this.cs = Math.min((w - pad * 2) / COLS, (h - pad * 2) / ROWS);
    this.ox = (w - this.cs * COLS) / 2;
    this.oy = (h - this.cs * ROWS) / 2;
  }

  private px(x: number): number {
    return this.ox + (x + 0.5) * this.cs;
  }

  private py(y: number): number {
    return this.oy + (y + 0.5) * this.cs;
  }

  /** Where in the pictures to draw: a step and a bit behind the newest, moving smoothly. */
  private pick(now: number): { a: TrailsView; b: TrailsView; f: number } | null {
    if (!this.frames.length) return null;
    const target = this.lastK + (now - this.lastArrive) / STEP_MS - 1.3;
    const dt = now - this.lastDraw;
    if (this.renderK < 0 || Math.abs(target - this.renderK) > 4) this.renderK = target;
    else this.renderK += dt / STEP_MS + (target - this.renderK) * 0.08;
    this.renderK = Math.min(this.renderK, this.lastK);
    const k = Math.floor(this.renderK);
    let i = this.frames.length - 1;
    while (i > 0 && this.frames[i].k > k) i--;
    const a = this.frames[i];
    const b = this.frames[i + 1] ?? a;
    const f = b === a ? 0 : Math.max(0, Math.min(1, (this.renderK - a.k) / (b.k - a.k)));
    return { a, b, f };
  }

  private draw(now: number): void {
    this.layout();
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.drawImage(this.background(), 0, 0);

    const pick = this.pick(now);
    if (pick) {
      const { a, b, f } = pick;
      // Across a change of round the two pictures have nothing in common: no sliding.
      const view = a.r !== b.r || (a.p > 0) !== (b.p > 0) ? (f < 0.5 ? a : b) : b;
      const prev = view === b ? a : view;
      const t = view === b && prev !== b ? f : 1;
      this.drawMatch(view, prev, t, now);
      this.drawBetween(view);
    }
    this.drawEffects((now - this.lastDraw) / 1000);
    this.lastDraw = now;
  }

  private drawMatch(view: TrailsView, prev: TrailsView, f: number, now: number): void {
    // A fresh round starts clean: no bursts left over from the last one.
    if (view.r !== this.round) {
      this.round = view.r;
      this.sparks = [];
      this.rings = [];
    }
    const g = this.g;
    const cs = this.cs;
    const me = this.options.me();
    const big = this.options.big ? 1.25 : 1;
    const ownCraft = me >= 0 && view.p === 0 ? this.options.own?.() ?? null : null;
    view.c.forEach((craft, seat) => {
      let [x, y, d, alive] = craft;
      const gone = craft[4];
      let path = view.t[seat] ?? [];
      // A seat whose player left before this round has no craft in it.
      if (gone && !alive && path.length <= 2) return;
      const colour = COLOURS[seat % COLOURS.length];
      const before = prev.c[seat];
      let hx = x;
      let hy = y;
      const own = seat === me && ownCraft && ownCraft.r === view.r ? ownCraft : null;
      if (own) {
        // The player's own craft, where their window has it now rather than where the picture had it.
        hx = x = own.x;
        hy = y = own.y;
        d = own.d;
        alive = own.alive ? 1 : 0;
        path = own.path;
      } else if (alive && before && before[3] && prev !== view) {
        hx = before[0] + (x - before[0]) * f;
        hy = before[1] + (y - before[1]) * f;
      }
      // A crash a late turn may still undo (server/games/trails.ts): the craft waits where it hit,
      // flickering, and goes up only once it is final, so a craft saved never bursts first.
      const held = !alive && (own ? own.held : craft[5] === 1);
      const key = `${view.r}:${seat}`;
      if (alive && this.crashed.has(key)) this.crashed.delete(key);
      if (!alive && !held) {
        if (!this.crashed.has(key)) {
          this.crashed.add(key);
          // A crash seen in the first picture of a round joined late is no news.
          if (this.frames.length > 1) this.burst(this.px(x + DX[d] * 0.5), this.py(y + DY[d] * 0.5), colour);
        }
      }
      const dim = alive || held ? 1 : 0.32;
      g.lineJoin = 'miter';
      g.lineCap = 'square';
      const passes: [number, number, string, GlobalCompositeOperation][] = [
        [cs * 1.7 * big, 0.16 * dim, colour, 'lighter'],
        [cs * 0.62 * big, 0.95 * dim, colour, 'source-over'],
        [cs * 0.2 * big, 0.6 * dim, '#ffffff', 'lighter'],
      ];
      for (const [width, alpha, stroke, op] of passes) {
        g.globalCompositeOperation = op;
        g.globalAlpha = alpha;
        g.strokeStyle = stroke;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(this.px(path[0] ?? x), this.py(path[1] ?? y));
        for (let i = 2; i < path.length; i += 2) g.lineTo(this.px(path[i]), this.py(path[i + 1]));
        g.lineTo(this.px(hx), this.py(hy));
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      if (alive || held) this.drawCraft(this.px(hx), this.py(hy), d, colour, seat === me, now, held ? 0.45 + 0.4 * Math.sin(now / 45) : 1);
    });
  }

  /** A craft: an arrowhead of light pointing the way it goes. */
  private drawCraft(x: number, y: number, d: number, colour: string, mine: boolean, now: number, light = 1): void {
    const g = this.g;
    const s = this.cs * (this.options.big ? 1.25 : 1.05);
    g.save();
    g.translate(x, y);
    if (mine) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 220);
      g.strokeStyle = colour;
      g.globalAlpha = (0.35 + 0.35 * pulse) * light;
      g.lineWidth = Math.max(1, s * 0.18);
      g.beginPath();
      g.arc(0, 0, s * (2 + pulse * 0.5), 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = (0.9) * light;
      g.fillStyle = colour;
      g.font = `600 ${Math.round(s * 1.25)}px 'JetBrains Mono', monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      g.fillText(t('trails.you'), 0, -s * 2.7);
    }
    // A pool of the seat's colour under the craft, so each player can find theirs at a glance.
    const pool = g.createRadialGradient(0, 0, 0, 0, 0, s * 2.2);
    pool.addColorStop(0, colour);
    pool.addColorStop(1, 'transparent');
    g.globalAlpha = (0.55) * light;
    g.fillStyle = pool;
    g.beginPath();
    g.arc(0, 0, s * 2.2, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = (1) * light;
    g.rotate((d * Math.PI) / 2);
    g.shadowColor = colour;
    g.shadowBlur = s * 1.6;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(0, -s * 1.1);
    g.lineTo(s * 0.75, s * 0.6);
    g.lineTo(0, s * 0.25);
    g.lineTo(-s * 0.75, s * 0.6);
    g.closePath();
    g.fill();
    g.restore();
  }

  /** Between rounds: who took it, then which round comes next. */
  private drawBetween(view: TrailsView): void {
    if (view.p <= 0) return;
    const g = this.g;
    const cx = this.w / 2;
    const cy = this.h / 2;
    const size = Math.min(this.w, this.h * 1.6);
    const ending = view.p > Math.floor(PAUSE / 2);
    const fade = ending ? Math.min(1, (PAUSE - view.p) / 3 + 0.2) : Math.min(1, (Math.floor(PAUSE / 2) - view.p) / 3 + 0.2);
    const band = size * 0.09;
    g.save();
    g.globalAlpha = 0.82 * fade;
    g.fillStyle = '#030a12';
    g.fillRect(this.ox, cy - band, this.cs * COLS, band * 2);
    g.globalAlpha = 0.5 * fade;
    g.fillStyle = '#62e6ff';
    g.fillRect(this.ox, cy - band, this.cs * COLS, 1);
    g.fillRect(this.ox, cy + band - 1, this.cs * COLS, 1);
    g.globalAlpha = fade;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (ending) {
      const seat = view.rw;
      const name = this.options.names()[seat] ?? '';
      const colour = seat >= 0 ? COLOURS[seat % COLOURS.length] : '#eaf7ff';
      g.fillStyle = colour;
      g.shadowColor = colour;
      g.shadowBlur = size * 0.02;
      g.font = `600 ${Math.round(size * 0.05)}px Manrope, sans-serif`;
      g.fillText(seat >= 0 ? t('trails.round-won', { name }) : t('trails.round-none'), cx, cy);
    } else {
      g.fillStyle = '#eaf7ff';
      g.shadowColor = 'rgba(98, 230, 255, .8)';
      g.shadowBlur = size * 0.02;
      g.font = `300 ${Math.round(size * 0.066)}px Manrope, sans-serif`;
      g.fillText(t('trails.round', { n: view.r }).toUpperCase(), cx, cy - size * 0.018);
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(234, 247, 255, .62)';
      g.font = `400 ${Math.round(size * 0.022)}px 'JetBrains Mono', monospace`;
      g.fillText(t('trails.first', { n: WINS }).toUpperCase(), cx, cy + size * 0.05);
    }
    g.restore();
  }

  private burst(x: number, y: number, colour: string): void {
    const speed = this.cs * 9;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random());
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6 + Math.random() * 0.5, colour: Math.random() < 0.3 ? '#ffffff' : colour });
    }
    this.rings.push({ x, y, age: 0, colour });
  }

  private drawEffects(dt: number): void {
    const g = this.g;
    dt = Math.min(dt, 0.1);
    g.globalCompositeOperation = 'lighter';
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age > 0.7) {
        this.rings.splice(i, 1);
        continue;
      }
      g.globalAlpha = 1 - r.age / 0.7;
      g.strokeStyle = r.colour;
      g.lineWidth = this.cs * 0.5;
      g.beginPath();
      g.arc(r.x, r.y, this.cs * (1 + r.age * 14), 0, Math.PI * 2);
      g.stroke();
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.94;
      s.vy *= 0.94;
      g.globalAlpha = Math.min(1, s.life * 1.6);
      g.fillStyle = s.colour;
      const size = this.cs * 0.45;
      g.fillRect(s.x - size / 2, s.y - size / 2, size, size);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /** The planet, the stars and the grid: drawn once per size and reused every frame. */
  private background(): HTMLCanvasElement {
    const key = `${this.w}x${this.h}`;
    if (this.backdrop && this.backdropKey === key) return this.backdrop;
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const g = c.getContext('2d')!;
    const { w, h, cs, ox, oy } = this;
    const sky = g.createRadialGradient(w * 0.3, h * 0.2, 0, w * 0.3, h * 0.2, Math.max(w, h));
    sky.addColorStop(0, '#0a1a2c');
    sky.addColorStop(1, '#03080f');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // Stars, the same every time.
    let seed = 99;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 140; i++) {
      g.globalAlpha = 0.15 + rand() * 0.5;
      g.fillStyle = '#eaf7ff';
      const s = rand() < 0.1 ? 2 : 1;
      g.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), s, s);
    }
    g.globalAlpha = 1;
    // The planet below, its limb lit by the sun behind the station.
    const pr = h * 1.5;
    const px = w * 0.72;
    const py = h + pr * 0.72;
    const body = g.createRadialGradient(px - pr * 0.3, py - pr * 0.4, pr * 0.2, px, py, pr);
    body.addColorStop(0, '#12355a');
    body.addColorStop(0.75, '#0a2140');
    body.addColorStop(1, '#06162b');
    g.fillStyle = body;
    g.beginPath();
    g.arc(px, py, pr, 0, Math.PI * 2);
    g.fill();
    const rim = g.createRadialGradient(px, py, pr * 0.97, px, py, pr * 1.06);
    rim.addColorStop(0, 'rgba(98, 230, 255, 0)');
    rim.addColorStop(0.45, 'rgba(98, 230, 255, .35)');
    rim.addColorStop(1, 'rgba(98, 230, 255, 0)');
    g.fillStyle = rim;
    g.beginPath();
    g.arc(px, py, pr * 1.06, 0, Math.PI * 2);
    g.fill();
    // The arena: a dark glass floor with a hairline grid, finer every cell, brighter every five.
    g.fillStyle = 'rgba(3, 10, 18, .55)';
    g.fillRect(ox, oy, cs * COLS, cs * ROWS);
    g.lineWidth = 1;
    for (let i = 0; i <= COLS; i++) {
      g.strokeStyle = i % 5 === 0 ? 'rgba(98, 230, 255, .09)' : 'rgba(98, 230, 255, .035)';
      g.beginPath();
      g.moveTo(Math.round(ox + i * cs) + 0.5, oy);
      g.lineTo(Math.round(ox + i * cs) + 0.5, oy + cs * ROWS);
      g.stroke();
    }
    for (let j = 0; j <= ROWS; j++) {
      g.strokeStyle = j % 5 === 0 ? 'rgba(98, 230, 255, .09)' : 'rgba(98, 230, 255, .035)';
      g.beginPath();
      g.moveTo(ox, Math.round(oy + j * cs) + 0.5);
      g.lineTo(ox + cs * COLS, Math.round(oy + j * cs) + 0.5);
      g.stroke();
    }
    // The edge, and brackets at the corners.
    g.strokeStyle = 'rgba(170, 225, 255, .4)';
    g.lineWidth = Math.max(1, cs * 0.18);
    g.strokeRect(ox, oy, cs * COLS, cs * ROWS);
    g.strokeStyle = '#62e6ff';
    g.lineWidth = Math.max(2, cs * 0.4);
    g.shadowColor = 'rgba(98, 230, 255, .8)';
    g.shadowBlur = cs;
    const arm = cs * 4;
    const corners: [number, number, number, number][] = [
      [ox, oy, 1, 1],
      [ox + cs * COLS, oy, -1, 1],
      [ox, oy + cs * ROWS, 1, -1],
      [ox + cs * COLS, oy + cs * ROWS, -1, -1],
    ];
    for (const [x, y, sx, sy] of corners) {
      g.beginPath();
      g.moveTo(x + sx * arm, y);
      g.lineTo(x, y);
      g.lineTo(x, y + sy * arm);
      g.stroke();
    }
    this.backdrop = c;
    this.backdropKey = key;
    return c;
  }
}

/**
 * Crafts that fly themselves, for the screen and the window while nobody is playing: the same
 * rules, three crafts that steer away from what is ahead, a new round when they are all down.
 */
export class Attract {
  private grid = new Uint8Array(COLS * ROWS);
  private crafts: { x: number; y: number; d: number; alive: boolean; path: number[] }[] = [];
  private k = 0;
  private r = 0;
  private pause = 0;
  private timer = 0;
  private readonly onView: (view: TrailsView) => void;

  constructor(onView: (view: TrailsView) => void) {
    this.onView = onView;
  }

  start(): void {
    if (this.timer) return;
    this.reset();
    this.timer = window.setInterval(() => this.step(), STEP_MS);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = 0;
  }

  get running(): boolean {
    return this.timer !== 0;
  }

  private reset(): void {
    this.grid.fill(0);
    this.r++;
    const spawns: [number, number, number][] = [[12, 30, 1], [67, 14, 3], [40, 5, 2]];
    this.crafts = spawns.map(([x, y, d], i) => {
      this.grid[y * COLS + x] = i + 1;
      return { x, y, d, alive: true, path: [x, y] };
    });
  }

  private free(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < COLS && y < ROWS && this.grid[y * COLS + x] === 0;
  }

  private room(x: number, y: number, d: number): number {
    let n = 0;
    while (n < 30 && this.free(x + DX[d] * (n + 1), y + DY[d] * (n + 1))) n++;
    return n;
  }

  private step(): void {
    this.k++;
    if (this.pause > 0) {
      if (--this.pause === 0) this.reset();
    } else {
      for (const c of this.crafts) {
        if (!c.alive) continue;
        const ahead = this.room(c.x, c.y, c.d);
        // Mostly straight on; a turn now and then for the look of it, and always before a wall.
        if (ahead < 3 || Math.random() < 0.05) {
          const turns = [(c.d + 1) % 4, (c.d + 3) % 4].map((d) => ({ d, n: this.room(c.x, c.y, d) }));
          turns.sort((a, b) => b.n - a.n || Math.random() - 0.5);
          if (turns[0].n > ahead || ahead < 3) {
            c.path.push(c.x, c.y);
            c.d = turns[0].d;
          }
        }
        const nx = c.x + DX[c.d];
        const ny = c.y + DY[c.d];
        if (!this.free(nx, ny)) {
          c.alive = false;
          continue;
        }
        c.x = nx;
        c.y = ny;
        this.grid[ny * COLS + nx] = 1;
      }
      if (this.crafts.every((c) => !c.alive)) this.pause = SPEED * 2;
    }
    this.onView({
      k: this.k,
      r: this.r,
      w: [0, 0, 0],
      p: 0,
      rw: -2,
      s: this.k,
      c: this.crafts.map((c) => [c.x, c.y, c.d, c.alive ? 1 : 0, 0]),
      t: this.crafts.map((c) => c.path.slice()),
    });
  }
}
