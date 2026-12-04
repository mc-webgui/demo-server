/**
 * Draws Sheepdog Trials for both its window and its big screen: a meadow in the game's own
 * blocky look, the pens in their owners' wool colours, the flock and the dogs, and over that, in
 * crisp type, the clock, each pen's count and the dogs' names.
 *
 * The meadow is painted at 9 pixels a block and blown up without smoothing, like the game's own
 * textures; text is drawn afterwards at the screen's full resolution so it stays sharp.
 */

export const COLOURS = ['#d9443a', '#3c6fd9', '#e8c23a', '#5aa83a'];

/** The match as the backend sends it: see server/games/sheep.ts. */
export interface SheepView {
  w: number;
  h: number;
  /** Seconds left. */
  t: number;
  /** x0, y0, x1, y1, side (1 opens east, -1 west), and the opening's span along y. */
  pens: number[][];
  /** Per seat: x, y in tenths of a block, and 1 if facing left; null once a player has left. */
  dogs: (number[] | null)[];
  /** x, y in tenths, owning seat or -1, flags: 1 scared, 2 facing left, 4 grazing. */
  flock: number[][];
  counts: number[];
}

const PX = 9;
const W = 32;
const H = 18;
const FONT = 'Minecraft, "Courier New", monospace';

interface Pop {
  x: number;
  y: number;
  seat: number;
  born: number;
}

interface Spark {
  x: number;
  y: number;
  vy: number;
  born: number;
}

/** Sheep for the meadow between matches, wandering and grazing with nobody to bother them. */
interface IdleSheep {
  x: number;
  y: number;
  heading: number;
  timer: number;
  grazing: boolean;
}

export interface DrawOptions {
  /** Names in seat order. */
  names: string[];
  /** The viewer's seat, or -1. */
  me: number;
  /** Where the viewer's own dog is drawn instead of where the backend last had it. */
  myDog?: [number, number] | null;
  /** Which way the player's own dog faces and whether it runs, as the window has it. */
  myGait?: { left: boolean; moving: boolean } | null;
  /** The viewer's pointer on the field, drawn as a paw mark. */
  cursor?: [number, number] | null;
}

export class Field {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly buffer = document.createElement('canvas');
  private readonly b: CanvasRenderingContext2D;
  private readonly meadow: HTMLCanvasElement;
  private owners: number[] = [];
  private shown: number[] = [];
  private bumps: number[] = [0, 0, 0, 0];
  private pops: Pop[] = [];
  private sparks: Spark[] = [];
  private idle: IdleSheep[] = [];
  private lastIdle = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
    this.buffer.width = W * PX;
    this.buffer.height = H * PX;
    this.b = this.buffer.getContext('2d')!;
    this.meadow = paintMeadow();
    for (let i = 0; i < 10; i++) {
      this.idle.push({ x: 10 + Math.random() * 12, y: 5 + Math.random() * 8, heading: Math.random() * 7, timer: Math.random() * 3, grazing: Math.random() < 0.6 });
    }
  }

  /** Field coordinates under a point of the canvas element, or null outside it. */
  toField(clientX: number, clientY: number): [number, number] | null {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const x = ((clientX - r.left) / r.width) * W;
    const y = ((clientY - r.top) / r.height) * H;
    if (x < -2 || y < -2 || x > W + 2 || y > H + 2) return null;
    return [Math.max(0, Math.min(W, x)), Math.max(0, Math.min(H, y))];
  }

  /** Matches the canvas's pixels to its size on the page, so text is drawn at full resolution. */
  private fit(): void {
    const r = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * ratio));
    const h = Math.max(1, Math.round(r.height * ratio));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  /**
   * One frame. `sample` is the match between two pictures (see ArcadeLink.sample), or null
   * between matches, when the meadow shows a flock grazing on its own.
   */
  draw(sample: { a: SheepView; b: SheepView; t: number } | null, options: DrawOptions): void {
    this.fit();
    const now = performance.now();
    const b = this.b;
    b.imageSmoothingEnabled = false;
    b.drawImage(this.meadow, 0, 0);

    const view = sample?.b ?? null;
    const pens = view?.pens ?? idlePens();
    for (let i = 0; i < pens.length; i++) drawPen(b, pens[i], COLOURS[i % COLOURS.length]);

    // Everything that stands on the meadow, drawn from the back so nearer things cover farther.
    const sprites: { y: number; draw: () => void }[] = [];
    if (sample && view) {
      this.track(view, now);
      const { a, t } = sample;
      view.flock.forEach((s, i) => {
        const p = a.flock[i] ?? s;
        const x = mix(p[0], s[0], t) / 10;
        const y = mix(p[1], s[1], t) / 10;
        const moving = Math.hypot(s[0] - p[0], s[1] - p[1]) > 0.5;
        sprites.push({ y, draw: () => drawSheep(b, x, y, s[3], s[2] >= 0 ? COLOURS[s[2] % COLOURS.length] : null, moving, now, i) });
      });
      view.dogs.forEach((d, seat) => {
        if (!d) return;
        const p = a.dogs[seat] ?? d;
        let x = mix(p[0], d[0], t) / 10;
        let y = mix(p[1], d[1], t) / 10;
        let left = d[2] === 1;
        let moving = Math.hypot(d[0] - p[0], d[1] - p[1]) > 0.8;
        if (seat === options.me && options.myDog) {
          [x, y] = options.myDog;
          if (options.myGait) ({ left, moving } = options.myGait);
        }
        sprites.push({ y, draw: () => drawDog(b, x, y, left, COLOURS[seat % COLOURS.length], moving, now) });
      });
    } else {
      this.wander(now);
      this.idle.forEach((s, i) => {
        sprites.push({ y: s.y, draw: () => drawSheep(b, s.x, s.y, (s.grazing ? 4 : 0) | (Math.cos(s.heading) < 0 ? 2 : 0), null, !s.grazing, now, i) });
      });
    }
    sprites.sort((p, q) => p.y - q.y);
    for (const s of sprites) s.draw();

    // Happy-villager sparkles over a sheep just penned.
    this.sparks = this.sparks.filter((s) => now - s.born < 900);
    for (const s of this.sparks) {
      const age = (now - s.born) / 900;
      const x = Math.round(s.x * PX);
      const y = Math.round((s.y - age * s.vy) * PX);
      b.globalAlpha = 1 - age;
      b.fillStyle = '#7dff5a';
      b.fillRect(x, y - 1, 1, 3);
      b.fillRect(x - 1, y, 3, 1);
      b.globalAlpha = 1;
    }
    if (options.cursor && options.me >= 0) drawPaw(b, options.cursor[0], options.cursor[1], COLOURS[options.me % COLOURS.length]);

    // Up to the screen without smoothing, then the words at full size.
    const g = this.g;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cw, ch);
    g.drawImage(this.buffer, 0, 0, cw, ch);
    const unit = cw / W;
    if (view) this.words(view, sample!, options, unit, now);
  }

  /** Notices sheep newly penned, for the sparkles, the "+1" and a bump of the pen's count. */
  private track(view: SheepView, now: number): void {
    const fresh = view.flock.length !== this.owners.length || view.counts.every((n) => n === 0) && this.shown.some((n) => n > 0);
    if (fresh) {
      this.owners = view.flock.map((s) => s[2]);
      this.shown = view.counts.slice();
      this.pops = [];
      return;
    }
    view.flock.forEach((s, i) => {
      if (this.owners[i] < 0 && s[2] >= 0) {
        const seat = s[2];
        const pen = view.pens[seat];
        this.pops.push({ x: (pen[0] + pen[2]) / 2, y: pen[1] + 1.2, seat, born: now });
        this.bumps[seat] = now;
        for (let k = 0; k < 7; k++) {
          this.sparks.push({ x: s[0] / 10 + (Math.random() - 0.5) * 1.6, y: s[1] / 10 - Math.random(), vy: 0.8 + Math.random(), born: now - Math.random() * 200 });
        }
      }
      this.owners[i] = s[2];
    });
    this.shown = view.counts.slice();
  }

  private words(view: SheepView, sample: { a: SheepView; b: SheepView; t: number }, options: DrawOptions, unit: number, now: number): void {
    const g = this.g;
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    // The clock, top middle, on a dark plate like the game's own tooltips.
    const left = Math.max(0, Math.ceil(view.t));
    const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    const size = unit * 1.6;
    g.font = `${Math.round(size)}px ${FONT}`;
    const tw = g.measureText(clock).width + unit * 1.4;
    plate(g, this.canvas.width / 2 - tw / 2, unit * 0.35, tw, size * 1.3, unit * 0.12);
    text(g, clock, this.canvas.width / 2, unit * 0.35 + size * 0.68, left <= 10 && left % 2 === 0 ? '#ff5555' : '#ffffff', unit * 0.12);

    // Each pen's count on a badge at its outer edge, swelling for a moment when it goes up.
    view.pens.forEach((pen, seat) => {
      const colour = COLOURS[seat % COLOURS.length];
      const n = view.counts[seat] ?? 0;
      const bump = Math.max(0, 1 - (now - (this.bumps[seat] ?? 0)) / 400);
      const cx = ((pen[0] + pen[2]) / 2) * unit;
      const above = pen[1] > 3;
      const cy = (above ? pen[1] - 1.3 : pen[3] + 1.3) * unit;
      const s = unit * (2 + bump * 0.9);
      g.font = `${Math.round(s)}px ${FONT}`;
      const label = String(n);
      const w = Math.max(g.measureText(label).width + unit * 1.2, unit * 3);
      plate(g, cx - w / 2, cy - s * 0.62, w, s * 1.24, unit * 0.12, colour);
      text(g, label, cx, cy + unit * 0.05, '#ffffff', unit * 0.14);
    });

    // "+1" rising out of a pen.
    this.pops = this.pops.filter((p) => now - p.born < 1100);
    for (const p of this.pops) {
      const age = (now - p.born) / 1100;
      g.globalAlpha = 1 - age * age;
      g.font = `${Math.round(unit * 1.6)}px ${FONT}`;
      text(g, '+1', p.x * unit, (p.y + 2.2 - age * 2.4) * unit, COLOURS[p.seat % COLOURS.length], unit * 0.12);
      g.globalAlpha = 1;
    }

    // The dogs' names over their heads.
    g.font = `${Math.round(unit * 0.95)}px ${FONT}`;
    view.dogs.forEach((d, seat) => {
      if (!d) return;
      const p = sample.a.dogs[seat] ?? d;
      let x = mix(p[0], d[0], sample.t) / 10;
      let y = mix(p[1], d[1], sample.t) / 10;
      if (seat === options.me && options.myDog) [x, y] = options.myDog;
      const name = options.names[seat] ?? '';
      if (!name) return;
      const w = g.measureText(name).width + unit * 0.6;
      // Kept on the field, so a dog by the edge still shows whose it is.
      const lx = Math.max(w / 2, Math.min(this.canvas.width - w / 2, x * unit));
      const ly = Math.max(unit * 0.55, (y - 1.2) * unit);
      g.fillStyle = 'rgba(0, 0, 0, .45)';
      g.fillRect(lx - w / 2, ly - unit * 0.55, w, unit * 1.05);
      text(g, name, lx, ly, seat === options.me ? '#ffff55' : '#ffffff', unit * 0.08);
    });
  }

  /** The idle flock: a few steps of slow ambling and grazing, as long as nothing else is on. */
  private wander(now: number): void {
    const dt = Math.min(0.1, (now - (this.lastIdle || now)) / 1000);
    this.lastIdle = now;
    for (const s of this.idle) {
      s.timer -= dt;
      if (s.timer <= 0) {
        s.grazing = !s.grazing;
        s.timer = s.grazing ? 2 + Math.random() * 4 : 1 + Math.random() * 2;
        if (!s.grazing) s.heading += (Math.random() - 0.5) * 2.4;
      }
      if (!s.grazing) {
        s.x += Math.cos(s.heading) * 0.9 * dt;
        s.y += Math.sin(s.heading) * 0.9 * dt;
      }
      // Stay in the middle of the meadow, clear of the pens.
      if (s.x < 9 || s.x > 23) s.heading = Math.PI - s.heading;
      if (s.y < 3 || s.y > 15) s.heading = -s.heading;
      s.x = Math.max(8.9, Math.min(23.1, s.x));
      s.y = Math.max(2.9, Math.min(15.1, s.y));
    }
  }
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** The two-player pens, for the meadow between matches. */
function idlePens(): number[][] {
  const y = (H - 6) / 2;
  return [
    [0.6, y, 6.6, y + 6, 1, y + 1.5, y + 4.5],
    [W - 6.6, y, W - 0.6, y + 6, -1, y + 1.5, y + 4.5],
  ];
}

function hash(x: number, y: number, salt = 0): number {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Grass like the game's: speckled block by block, with a flower or a tuft here and there. */
function paintMeadow(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W * PX;
  c.height = H * PX;
  const g = c.getContext('2d')!;
  const shades = ['#5b9a3a', '#61a03e', '#579534', '#68a843', '#4f8c30'];
  const image = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const bx = Math.floor(x / PX);
      const by = Math.floor(y / PX);
      // Each block a touch lighter or darker than its neighbours, each pixel speckled within it.
      const block = hash(bx, by, 1) * 0.08 - 0.04;
      const pick = hash(x, y, 2);
      const base = shades[pick < 0.45 ? 0 : pick < 0.7 ? 1 : pick < 0.88 ? 2 : pick < 0.96 ? 3 : 4];
      const [r, gr, bl] = rgb(base);
      const k = 1 + block;
      const i = (y * c.width + x) * 4;
      image.data[i] = Math.min(255, r * k);
      image.data[i + 1] = Math.min(255, gr * k);
      image.data[i + 2] = Math.min(255, bl * k);
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  for (let by = 0; by < H; by++) {
    for (let bx = 0; bx < W; bx++) {
      const r = hash(bx, by, 3);
      const x = bx * PX + 2 + Math.floor(hash(bx, by, 4) * 4);
      const y = by * PX + 2 + Math.floor(hash(bx, by, 5) * 3);
      if (r < 0.025) {
        // A dandelion or a poppy.
        g.fillStyle = '#3f7a26';
        g.fillRect(x, y + 1, 1, 3);
        g.fillStyle = r < 0.012 ? '#f2d43a' : '#d8342c';
        g.fillRect(x - 1, y - 1, 3, 2);
        g.fillStyle = r < 0.012 ? '#fff27a' : '#7a1a14';
        g.fillRect(x, y - 1, 1, 1);
      } else if (r < 0.09) {
        // A tuft of short grass.
        g.fillStyle = '#3e7c28';
        g.fillRect(x, y, 1, 3);
        g.fillRect(x + 2, y + 1, 1, 2);
        g.fillStyle = '#74b44a';
        g.fillRect(x + 1, y - 1, 1, 3);
      }
    }
  }
  return c;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex: string, k: number): string {
  const [r, g, b] = rgb(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

/** A pen: a dirt path to its gate, straw inside, a fence railed in its owner's wool. */
function drawPen(b: CanvasRenderingContext2D, pen: number[], colour: string): void {
  const [x0, y0, x1, y1, side, g0, g1] = pen;
  const px = (v: number) => Math.round(v * PX);
  // The path worn in front of the gate.
  const pathX = side === 1 ? x1 : x0 - 3;
  for (let bx = 0; bx < 3; bx++) {
    for (let by = Math.floor(g0); by < Math.ceil(g1); by++) {
      for (let y = 0; y < PX; y++) {
        for (let x = 0; x < PX; x++) {
          const v = hash(px(pathX) + bx * PX + x, by * PX + y, 9);
          b.fillStyle = v < 0.5 ? '#9c7a45' : v < 0.85 ? '#8d6c3b' : '#b08d55';
          b.fillRect(px(pathX) + bx * PX + x, by * PX + y, 1, 1);
        }
      }
    }
  }
  // The floor: trodden grass, a little dimmer, tinted faintly with the owner's colour.
  b.fillStyle = 'rgba(40, 30, 10, .18)';
  b.fillRect(px(x0), px(y0), px(x1) - px(x0), px(y1) - px(y0));
  b.fillStyle = colour;
  b.globalAlpha = 0.12;
  b.fillRect(px(x0), px(y0), px(x1) - px(x0), px(y1) - px(y0));
  b.globalAlpha = 1;
  // A hay bale in the back corner.
  const hx = side === 1 ? px(x0) + 3 : px(x1) - 3 - 12;
  const hy = px(y0) + 3;
  b.fillStyle = '#b8931f';
  b.fillRect(hx, hy, 12, 10);
  b.fillStyle = '#d9b43a';
  for (let i = 0; i < 12; i += 2) b.fillRect(hx + i, hy + 1, 1, 8);
  b.fillStyle = '#7a4f1c';
  b.fillRect(hx, hy + 3, 12, 1);
  b.fillRect(hx, hy + 7, 12, 1);

  // The rails, wool in the owner's colour, with the gap of the gate left open.
  const rail = (ax: number, ay: number, bx: number, by: number) => {
    const xa = px(ax);
    const ya = px(ay);
    const xb = px(bx);
    const yb = px(by);
    b.fillStyle = shade(colour, 0.6);
    b.fillRect(Math.min(xa, xb) - 1, Math.min(ya, yb) - 1, Math.abs(xb - xa) + 3, Math.abs(yb - ya) + 3);
    b.fillStyle = colour;
    b.fillRect(Math.min(xa, xb) - 1, Math.min(ya, yb) - 1, Math.abs(xb - xa) + 2, Math.abs(yb - ya) + 2);
  };
  rail(x0, y0, x1, y0);
  rail(x0, y1, x1, y1);
  const back = side === 1 ? x0 : x1;
  const open = side === 1 ? x1 : x0;
  rail(back, y0, back, y1);
  rail(open, y0, open, g0);
  rail(open, g1, open, y1);
  // Oak posts every block along the fence.
  const post = (x: number, y: number, big = false) => {
    const s = big ? 4 : 3;
    b.fillStyle = '#4a3218';
    b.fillRect(px(x) - Math.floor(s / 2), px(y) - Math.floor(s / 2), s, s);
    b.fillStyle = '#8a6438';
    b.fillRect(px(x) - Math.floor(s / 2), px(y) - Math.floor(s / 2), s - 1, s - 1);
  };
  for (let x = x0; x <= x1 + 1e-6; x++) {
    post(x, y0);
    post(x, y1);
  }
  for (let y = y0; y <= y1 + 1e-6; y++) {
    post(back, y);
    if (y <= g0 + 1e-6 || y >= g1 - 1e-6) post(open, y);
  }
  post(open, g0, true);
  post(open, g1, true);
}

/**
 * A sheep, seen from the side like the game's mobs: a block of wool, a pale face, dark legs. A
 * penned one turns its owner's colour, the way a dyed sheep would.
 */
function drawSheep(b: CanvasRenderingContext2D, x: number, y: number, flags: number, dye: string | null, moving: boolean, now: number, index: number): void {
  const left = (flags & 2) !== 0;
  const grazing = (flags & 4) !== 0;
  const scared = (flags & 1) !== 0;
  const hop = scared && Math.floor(now / 110 + index) % 2 === 0 ? 1 : 0;
  const cx = Math.round(x * PX);
  const cy = Math.round(y * PX) - hop;
  const at = (dx: number, dy: number, w: number, h: number, colour: string) => {
    b.fillStyle = colour;
    b.fillRect(left ? cx - dx - w : cx + dx, cy + dy, w, h);
  };
  b.fillStyle = 'rgba(0, 0, 0, .28)';
  b.fillRect(cx - 4, Math.round(y * PX) + 3, 9, 2);
  // Legs, stepping while it walks.
  const step = moving ? Math.floor(now / 140 + index) % 2 : 0;
  const leg = '#3d3d3d';
  at(-4, 2, 1, 2 - step, leg);
  at(-2, 2, 1, 1 + step, leg);
  at(1, 2, 1, 2 - step, leg);
  at(3, 2, 1, 1 + step, leg);
  const wool = dye ?? '#ebebeb';
  at(-5, -3, 8, 5, wool);
  at(-5, 1, 8, 1, dye ? shade(dye, 0.8) : '#cfcfcf');
  at(-4, -3, 6, 1, dye ? shade(dye, 1.18) : '#ffffff');
  // The face: down in the grass while grazing.
  const fy = grazing ? 0 : -3;
  at(3, fy, 3, 3, '#d9b796');
  at(3, fy, 3, 1, '#ebebeb');
  at(5, fy + 1, 1, 1, '#1c1c1c');
}

/** A dog like the game's tamed wolf, with a collar in its player's colour. */
function drawDog(b: CanvasRenderingContext2D, x: number, y: number, left: boolean, collar: string, moving: boolean, now: number): void {
  const cx = Math.round(x * PX);
  const cy = Math.round(y * PX);
  const at = (dx: number, dy: number, w: number, h: number, colour: string) => {
    b.fillStyle = colour;
    b.fillRect(left ? cx - dx - w : cx + dx, cy + dy, w, h);
  };
  b.fillStyle = 'rgba(0, 0, 0, .3)';
  b.fillRect(cx - 4, cy + 3, 9, 2);
  const step = moving ? Math.floor(now / 90) % 2 : 0;
  const leg = '#a69d93';
  at(-4, 1, 1, 2 + step, leg);
  at(-2, 1, 1, 3 - step, leg);
  at(1, 1, 1, 2 + step, leg);
  at(3, 1, 1, 3 - step, leg);
  // The tail, up and wagging.
  const wag = Math.floor(now / 160) % 2;
  at(-6, -3 + wag, 2, 1, '#cfc8bf');
  at(-6, -2 + wag, 1, 1, '#cfc8bf');
  at(-4, -2, 7, 3, '#ddd7cf');
  at(-4, 0, 7, 1, '#bfb7ad');
  at(2, -2, 1, 3, collar);
  at(3, -4, 3, 3, '#e8e3dc');
  at(3, -5, 1, 1, '#8f867c');
  at(5, -5, 1, 1, '#8f867c');
  at(6, -3, 1, 1, '#2a2a2a');
  at(5, -4, 1, 1, '#1c1c1c');
}

/** Where the player points: a paw print in their colour. */
function drawPaw(b: CanvasRenderingContext2D, x: number, y: number, colour: string): void {
  const cx = Math.round(x * PX);
  const cy = Math.round(y * PX);
  b.globalAlpha = 0.85;
  b.fillStyle = shade(colour, 0.55);
  b.fillRect(cx - 2, cy, 5, 4);
  b.fillRect(cx - 4, cy - 2, 2, 2);
  b.fillRect(cx - 1, cy - 4, 2, 2);
  b.fillRect(cx + 2, cy - 4, 2, 2);
  b.fillRect(cx + 4, cy - 2, 2, 2);
  b.fillStyle = colour;
  b.fillRect(cx - 1, cy + 1, 3, 2);
  b.globalAlpha = 1;
}

/** A dark plate with a lighter rim, square-cornered like the game's panels. */
function plate(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rim: number, colour?: string): void {
  g.fillStyle = 'rgba(16, 10, 4, .78)';
  g.fillRect(x, y, w, h);
  g.fillStyle = colour ?? 'rgba(255, 255, 255, .28)';
  g.fillRect(x, y, w, rim);
  g.fillRect(x, y + h - rim, w, rim);
  g.fillRect(x, y, rim, h);
  g.fillRect(x + w - rim, y, rim, h);
}

/** Text with the game's hard drop shadow. */
function text(g: CanvasRenderingContext2D, value: string, x: number, y: number, colour: string, shadow: number): void {
  g.fillStyle = 'rgba(40, 30, 20, .9)';
  g.fillText(value, x + shadow, y + shadow);
  g.fillStyle = colour;
  g.fillText(value, x, y);
}
