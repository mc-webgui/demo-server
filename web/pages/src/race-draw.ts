import { mix, mixAngle } from './arcade';
import {
  CAR_LENGTH,
  CAR_WIDTH,
  GATE_LIST,
  LINE,
  PAD_LENGTH,
  PADS,
  ROAD,
  VERGE,
  WORLD_H,
  WORLD_W,
  gridSpot,
} from './race-track';

/**
 * Drawing Neon Drift: the district from above at night in the rain, the circuit through it
 * with its edges lit, and the cars. The window follows the player's own car up close; the big
 * screen shows the whole of it.
 */

export const COLOURS = ['#ff3fc8', '#2ef2ff', '#ffe14d', '#3dffa2'];

/** One car in a picture of the race: [x, y] in tenths, heading in hundredths of a radian, speed, lap, next gate, boost meter %, finish time in tenths, flags, place. */
export type CarRow = [number, number, number, number, number, number, number, number, number, number];

export const FLAG_DRIFT = 1;
export const FLAG_BOOST = 2;
export const FLAG_OFF = 4;
export const FLAG_DONE = 8;

export interface RaceView {
  /** Tenths of a second since the start. */
  t: number;
  /** When the race is called, in tenths, once someone has finished; 0 before. */
  e: number;
  L: number;
  c: (CarRow | null)[];
  /** Each car exactly: [x, y] in hundredths, heading in thousandths of a radian, [vx, vy] in hundredths, spin, boost meter and pad push in thousandths. */
  k?: (number[] | null)[];
}

/** A car as it is drawn this frame. */
export interface DrawCar {
  seat: number;
  x: number;
  y: number;
  a: number;
  v: number;
  flags: number;
  name: string;
  pos: number;
}

/** A car between two pictures of the race, moved `t` of the way from one to the other. */
export function between(a: RaceView, b: RaceView, t: number, names: string[]): DrawCar[] {
  const out: DrawCar[] = [];
  b.c.forEach((rb, seat) => {
    if (!rb) return;
    const ra = a.c[seat] ?? rb;
    out.push({
      seat,
      x: mix(ra[0], rb[0], t) / 10,
      y: mix(ra[1], rb[1], t) / 10,
      a: mixAngle(ra[2] / 100, rb[2] / 100, t),
      v: mix(ra[3], rb[3], t),
      flags: rb[8],
      name: names[seat] ?? '',
      pos: rb[9],
    });
  });
  return out;
}

// --- The world, drawn once --------------------------------------------------------------------

/** The centre line pushed sideways: positive is to the right of the direction of travel. */
function offset(d: number): [number, number][] {
  return LINE.map((p) => [p.x - p.ty * d, p.y + p.tx * d]);
}

function polyline(g: CanvasRenderingContext2D, pts: [number, number][], close = true): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The city and the circuit at `px` pixels a unit. */
export function drawWorld(px: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(WORLD_W * px);
  canvas.height = Math.ceil(WORLD_H * px);
  const g = canvas.getContext('2d')!;
  g.scale(px, px);
  const rand = mulberry(2077);

  // Streets between the blocks, wet and dark.
  g.fillStyle = '#0a0612';
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  // Blocks of the district seen from above: roofs, their edges catching the light, vents,
  // lit skylights, and a sign along the odd edge.
  for (let by = -2; by < WORLD_H; by += 11 + Math.floor(rand() * 3)) {
    for (let bx = -2; bx < WORLD_W; ) {
      const w = 7 + rand() * 9;
      const h = 8 + rand() * 2;
      const shade = 18 + Math.floor(rand() * 10);
      g.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade + 14})`;
      g.fillRect(bx, by, w, h);
      g.strokeStyle = 'rgba(160, 120, 220, .16)';
      g.lineWidth = 0.25;
      g.strokeRect(bx + 0.2, by + 0.2, w - 0.4, h - 0.4);
      // Smaller roofs on top: towers of different heights.
      if (rand() < 0.6) {
        const iw = w * (0.35 + rand() * 0.35);
        const ih = h * (0.35 + rand() * 0.35);
        const ix = bx + rand() * (w - iw);
        const iy = by + rand() * (h - ih);
        g.fillStyle = `rgb(${shade + 8}, ${shade}, ${shade + 22})`;
        g.fillRect(ix, iy, iw, ih);
        g.fillStyle = 'rgba(0, 0, 0, .35)';
        g.fillRect(ix + iw, iy + 0.4, 0.5, ih);
        g.fillRect(ix + 0.4, iy + ih, iw, 0.5);
      }
      // Vents and skylights.
      for (let k = 0; k < 3; k++) {
        g.fillStyle = 'rgba(0, 0, 0, .4)';
        g.fillRect(bx + 0.8 + rand() * (w - 2.4), by + 0.8 + rand() * (h - 2.4), 1, 1);
      }
      for (let k = 0; k < 6; k++) {
        if (rand() < 0.55) {
          g.fillStyle = ['#ffd76a', '#ff9be6', '#9ff6ff', '#c9a2ff'][Math.floor(rand() * 4)];
          g.globalAlpha = 0.35 + rand() * 0.5;
          g.fillRect(bx + 0.6 + rand() * (w - 1.8), by + 0.6 + rand() * (h - 1.6), 0.5, 0.35);
          g.globalAlpha = 1;
        }
      }
      if (rand() < 0.35) {
        const colour = rand() < 0.5 ? '#ff3fc8' : '#2ef2ff';
        g.save();
        g.shadowColor = colour;
        g.shadowBlur = 1.5 * px;
        g.fillStyle = colour;
        if (rand() < 0.5) g.fillRect(bx + 0.6, by + h - 0.7, w * (0.3 + rand() * 0.5), 0.3);
        else g.fillRect(bx + w - 0.7, by + 0.6, 0.3, h * (0.3 + rand() * 0.5));
        g.restore();
      }
      bx += w + 2.2 + rand() * 1.5;
    }
  }

  // Puddles on the streets, holding the signs' light.
  for (let k = 0; k < 40; k++) {
    const x = rand() * WORLD_W;
    const y = rand() * WORLD_H;
    const r = 1 + rand() * 3;
    const glow = g.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, rand() < 0.5 ? 'rgba(255, 63, 200, .16)' : 'rgba(46, 242, 255, .14)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = glow;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const centre: [number, number][] = LINE.map((p) => [p.x, p.y]);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // The barriers at the pavement's outer edge: a dark wall with a thin lit top.
  polyline(g, centre);
  g.strokeStyle = '#040208';
  g.lineWidth = ROAD + VERGE * 2 + 1.6;
  g.stroke();
  for (const side of [-1, 1]) {
    polyline(g, offset(side * (ROAD / 2 + VERGE + 0.4)));
    g.strokeStyle = 'rgba(190, 150, 255, .45)';
    g.lineWidth = 0.25;
    g.stroke();
  }

  // The pavement: grey-violet slabs.
  polyline(g, centre);
  g.strokeStyle = '#231b2e';
  g.lineWidth = ROAD + VERGE * 2;
  g.stroke();
  g.save();
  g.setLineDash([0.12, 1.6]);
  for (let d = ROAD / 2 + 1; d < ROAD / 2 + VERGE; d += 1.3) {
    for (const side of [-1, 1]) {
      polyline(g, offset(side * d));
      g.strokeStyle = 'rgba(0, 0, 0, .35)';
      g.lineWidth = 1.2;
      g.stroke();
    }
  }
  g.restore();

  // The road: black and wet.
  polyline(g, centre);
  g.strokeStyle = '#100b16';
  g.lineWidth = ROAD;
  g.stroke();
  // Grain in the tarmac, and the lights of the city lying in the wet.
  for (let k = 0; k < 2600; k++) {
    const p = LINE[Math.floor(rand() * LINE.length)];
    const d = (rand() - 0.5) * ROAD * 0.95;
    g.fillStyle = rand() < 0.5 ? 'rgba(255, 255, 255, .035)' : 'rgba(0, 0, 0, .25)';
    g.fillRect(p.x - p.ty * d, p.y + p.tx * d, 0.25, 0.25);
  }
  for (let k = 0; k < 70; k++) {
    const p = LINE[Math.floor(rand() * LINE.length)];
    const d = (rand() - 0.5) * ROAD * 0.8;
    const x = p.x - p.ty * d;
    const y = p.y + p.tx * d;
    const r = 0.8 + rand() * 2.2;
    const glow = g.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, rand() < 0.5 ? 'rgba(255, 63, 200, .14)' : 'rgba(46, 242, 255, .12)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = glow;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // A faint dashed line down the middle.
  g.save();
  g.setLineDash([2, 3]);
  polyline(g, centre);
  g.strokeStyle = 'rgba(239, 230, 255, .12)';
  g.lineWidth = 0.25;
  g.stroke();
  g.restore();

  // The kerbs: a lit tube along each edge, magenta on the left, cyan on the right.
  for (const [side, colour] of [[-1, '#ff3fc8'], [1, '#2ef2ff']] as const) {
    const pts = offset(side * (ROAD / 2 - 0.15));
    g.save();
    g.shadowColor = colour;
    g.shadowBlur = 1.8 * px;
    polyline(g, pts);
    g.strokeStyle = colour;
    g.lineWidth = 0.45;
    g.stroke();
    g.restore();
    polyline(g, pts);
    g.strokeStyle = 'rgba(255, 255, 255, .8)';
    g.lineWidth = 0.12;
    g.stroke();
  }

  // The grid boxes and the start line, chequered across the road.
  for (let seat = 0; seat < 4; seat++) {
    const s = gridSpot(seat);
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.a);
    g.strokeStyle = 'rgba(239, 230, 255, .35)';
    g.lineWidth = 0.2;
    g.beginPath();
    g.moveTo(CAR_LENGTH * 0.7, -CAR_WIDTH * 0.8);
    g.lineTo(-CAR_LENGTH * 0.3, -CAR_WIDTH * 0.8);
    g.moveTo(CAR_LENGTH * 0.7, CAR_WIDTH * 0.8);
    g.lineTo(-CAR_LENGTH * 0.3, CAR_WIDTH * 0.8);
    g.moveTo(CAR_LENGTH * 0.7, -CAR_WIDTH * 0.8);
    g.lineTo(CAR_LENGTH * 0.7, CAR_WIDTH * 0.8);
    g.stroke();
    g.restore();
  }
  const start = GATE_LIST[0];
  g.save();
  g.translate(start.x, start.y);
  g.rotate(Math.atan2(start.ty, start.tx));
  const cell = ROAD / 10;
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? 'rgba(239, 230, 255, .85)' : '#0b0613';
      g.fillRect(-cell + j * cell, -ROAD / 2 + i * cell, cell, cell);
    }
  }
  g.restore();
  return canvas;
}

// --- Drawing a frame ---------------------------------------------------------------------------

interface Puff {
  x: number;
  y: number;
  r: number;
  life: number;
  colour: string;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Drop {
  x: number;
  y: number;
  v: number;
}

export interface RendererOptions {
  /** The whole circuit, or following one car. */
  mode: 'screen' | 'window';
  /** The seat whose car the window follows and marks; -1 for none. */
  me: () => number;
}

export class RaceRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly options: RendererOptions;
  private world: HTMLCanvasElement | null = null;
  private worldPx = 0;
  /** Tyre marks, kept between frames at the world's resolution and fading slowly. */
  private skids: HTMLCanvasElement | null = null;
  private puffs: Puff[] = [];
  private drops: Drop[] = [];
  private cam = { x: WORLD_W / 2, y: WORLD_H / 2, ready: false };
  private last = 0;
  private fade = 0;
  private lastWheels = new Map<number, [number, number, number, number]>();

  constructor(canvas: HTMLCanvasElement, options: RendererOptions) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
    this.options = options;
  }

  /** Wipes the tyre marks, for a new race. */
  clear(): void {
    this.skids?.getContext('2d')!.clearRect(0, 0, this.skids.width, this.skids.height);
    this.puffs = [];
    this.lastWheels.clear();
    this.cam.ready = false;
  }

  /** The size the canvas is shown at, in device pixels. */
  private fit(): { w: number; h: number } {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * devicePixelRatio));
    const h = Math.max(1, Math.round(r.height * devicePixelRatio));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    return { w, h };
  }

  draw(cars: DrawCar[], now: number): void {
    const { w, h } = this.fit();
    const g = this.g;
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    const window = this.options.mode === 'window';

    // The camera: the whole world on the big screen; on the window, close behind the car,
    // looking a little ahead of it.
    let scale: number;
    let cx: number;
    let cy: number;
    if (!window) {
      scale = Math.min(w / WORLD_W, h / WORLD_H);
      cx = WORLD_W / 2;
      cy = WORLD_H / 2;
    } else {
      scale = h / 52;
      const mine = cars.find((c) => c.seat === this.options.me()) ?? null;
      let tx = WORLD_W / 2;
      let ty = WORLD_H / 2;
      if (mine) {
        tx = mine.x + Math.cos(mine.a) * Math.min(8, mine.v * 0.22);
        ty = mine.y + Math.sin(mine.a) * Math.min(8, mine.v * 0.22);
      } else {
        // Watching from the window: the whole thing.
        scale = Math.min(w / WORLD_W, h / WORLD_H);
      }
      if (!this.cam.ready) {
        this.cam.x = tx;
        this.cam.y = ty;
        this.cam.ready = true;
      }
      const k = 1 - Math.exp(-dt * 6);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
      const halfW = w / scale / 2;
      const halfH = h / scale / 2;
      cx = halfW * 2 >= WORLD_W ? WORLD_W / 2 : Math.max(halfW, Math.min(WORLD_W - halfW, this.cam.x));
      cy = halfH * 2 >= WORLD_H ? WORLD_H / 2 : Math.max(halfH, Math.min(WORLD_H - halfH, this.cam.y));
    }

    // The world, drawn sharp enough for this scale.
    const px = Math.min(18, Math.ceil(scale));
    if (!this.world || this.worldPx !== px) {
      this.world = drawWorld(px);
      this.worldPx = px;
      const skids = document.createElement('canvas');
      skids.width = this.world.width;
      skids.height = this.world.height;
      if (this.skids) skids.getContext('2d')!.drawImage(this.skids, 0, 0, skids.width, skids.height);
      this.skids = skids;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#05030a';
    g.fillRect(0, 0, w, h);
    const ox = w / 2 - cx * scale;
    const oy = h / 2 - cy * scale;
    g.imageSmoothingEnabled = true;
    g.drawImage(this.world, ox, oy, WORLD_W * scale, WORLD_H * scale);

    this.markSkids(cars, dt);
    g.drawImage(this.skids!, ox, oy, WORLD_W * scale, WORLD_H * scale);

    g.setTransform(scale, 0, 0, scale, ox, oy);
    this.drawPads(now);
    this.drawPuffs(dt);
    const me = this.options.me();
    for (const car of [...cars].sort((a, b) => (a.seat === me ? 1 : 0) - (b.seat === me ? 1 : 0))) this.drawCar(car, now, scale);

    g.setTransform(1, 0, 0, 1, 0, 0);
    // Name tags, the leader's first.
    const placed: Rect[] = [];
    for (const car of [...cars].sort((a, b) => (a.pos || 9) - (b.pos || 9))) {
      const x = ox + car.x * scale;
      const y = oy + car.y * scale;
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
      this.drawTag(car, x, y, scale, w, placed);
    }
    this.drawRain(w, h, dt);
  }

  private markSkids(cars: DrawCar[], dt: number): void {
    const s = this.skids!.getContext('2d')!;
    const px = this.worldPx;
    // Old marks dry off a little every so often.
    this.fade += dt;
    if (this.fade > 0.25) {
      this.fade = 0;
      s.globalCompositeOperation = 'destination-out';
      s.fillStyle = 'rgba(0, 0, 0, .025)';
      s.fillRect(0, 0, this.skids!.width, this.skids!.height);
      s.globalCompositeOperation = 'source-over';
    }
    for (const car of cars) {
      const fx = Math.cos(car.a);
      const fy = Math.sin(car.a);
      const back = -CAR_LENGTH * 0.32;
      const half = CAR_WIDTH * 0.42;
      const wheels: [number, number, number, number] = [
        car.x + fx * back - fy * half,
        car.y + fy * back + fx * half,
        car.x + fx * back + fy * half,
        car.y + fy * back - fx * half,
      ];
      const prev = this.lastWheels.get(car.seat);
      this.lastWheels.set(car.seat, wheels);
      const sliding = (car.flags & FLAG_DRIFT) !== 0;
      if (!prev || !sliding) continue;
      if (Math.hypot(wheels[0] - prev[0], wheels[1] - prev[1]) > 4) continue;
      s.strokeStyle = 'rgba(0, 0, 0, .55)';
      s.lineWidth = 0.45 * px;
      s.lineCap = 'round';
      s.beginPath();
      s.moveTo(prev[0] * px, prev[1] * px);
      s.lineTo(wheels[0] * px, wheels[1] * px);
      s.moveTo(prev[2] * px, prev[3] * px);
      s.lineTo(wheels[2] * px, wheels[3] * px);
      s.stroke();
      // Smoke off the tyres, tinted by the car's light.
      if (Math.random() < 0.5) {
        this.puffs.push({ x: wheels[Math.random() < 0.5 ? 0 : 2], y: wheels[Math.random() < 0.5 ? 1 : 3], r: 0.6, life: 1, colour: COLOURS[car.seat % 4] });
      }
    }
  }

  private drawPads(now: number): void {
    const g = this.g;
    for (const p of PADS) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(Math.atan2(p.ty, p.tx));
      g.fillStyle = 'rgba(46, 242, 255, .1)';
      g.fillRect(-PAD_LENGTH / 2, -ROAD / 2 + 0.6, PAD_LENGTH, ROAD - 1.2);
      // Chevrons running forward.
      const phase = (now / 400) % 1;
      for (let k = 0; k < 3; k++) {
        const x = -PAD_LENGTH / 2 + ((k + phase) / 3) * PAD_LENGTH;
        const alpha = Math.sin(((k + phase) / 3) * Math.PI);
        g.strokeStyle = `rgba(184, 251, 255, ${0.25 + alpha * 0.7})`;
        g.shadowColor = '#2ef2ff';
        g.shadowBlur = 8;
        g.lineWidth = 0.4;
        g.beginPath();
        g.moveTo(x - 0.8, -ROAD / 2 + 1.4);
        g.lineTo(x + 0.4, 0);
        g.lineTo(x - 0.8, ROAD / 2 - 1.4);
        g.stroke();
      }
      g.restore();
    }
  }

  private drawPuffs(dt: number): void {
    const g = this.g;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life -= dt * 1.4;
      p.r += dt * 2.2;
      if (p.life <= 0) {
        this.puffs.splice(i, 1);
        continue;
      }
      g.globalAlpha = p.life * 0.22;
      g.fillStyle = '#d9cce8';
      g.beginPath();
      g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    if (this.puffs.length > 160) this.puffs.splice(0, this.puffs.length - 160);
  }

  private drawCar(car: DrawCar, now: number, scale: number): void {
    const g = this.g;
    const colour = COLOURS[car.seat % 4];
    const L = CAR_LENGTH;
    const W = CAR_WIDTH;
    g.save();
    g.translate(car.x, car.y);
    g.rotate(car.a);

    // Light under the car and out in front of it.
    g.globalCompositeOperation = 'lighter';
    const under = g.createRadialGradient(0, 0, 0.3, 0, 0, L * 0.9);
    under.addColorStop(0, hexA(colour, 0.45));
    under.addColorStop(1, hexA(colour, 0));
    g.fillStyle = under;
    g.fillRect(-L, -L, L * 2, L * 2);
    const beam = g.createLinearGradient(L * 0.5, 0, L * 2.6, 0);
    beam.addColorStop(0, 'rgba(255, 250, 230, .28)');
    beam.addColorStop(1, 'rgba(255, 250, 230, 0)');
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(L * 0.45, -W * 0.35);
    g.lineTo(L * 2.6, -W * 1.2);
    g.lineTo(L * 2.6, W * 1.2);
    g.lineTo(L * 0.45, W * 0.35);
    g.fill();
    // Boost: a flame out of the back.
    if (car.flags & FLAG_BOOST) {
      const flicker = 0.8 + Math.random() * 0.5;
      const flame = g.createLinearGradient(-L * 0.5, 0, -L * (0.5 + 0.7 * flicker), 0);
      flame.addColorStop(0, 'rgba(255, 255, 255, .95)');
      flame.addColorStop(0.3, 'rgba(46, 242, 255, .85)');
      flame.addColorStop(1, 'rgba(255, 63, 200, 0)');
      g.fillStyle = flame;
      g.beginPath();
      g.moveTo(-L * 0.48, -W * 0.3);
      g.lineTo(-L * (0.5 + 0.75 * flicker), 0);
      g.lineTo(-L * 0.48, W * 0.3);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';

    // The body: low and wide, a dark cabin, lights at both ends.
    g.fillStyle = 'rgba(0, 0, 0, .5)';
    roundRect(g, -L / 2 + 0.25, -W / 2 + 0.3, L, W, 0.6);
    g.fill();
    const body = g.createLinearGradient(0, -W / 2, 0, W / 2);
    body.addColorStop(0, shade(colour, 1.15));
    body.addColorStop(0.5, colour);
    body.addColorStop(1, shade(colour, 0.6));
    g.fillStyle = body;
    roundRect(g, -L / 2, -W / 2, L, W, 0.6);
    g.fill();
    g.fillStyle = '#120a1c';
    roundRect(g, -L * 0.18, -W * 0.36, L * 0.42, W * 0.72, 0.35);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, .25)';
    g.fillRect(L * 0.14, -W * 0.3, L * 0.06, W * 0.6);
    g.fillStyle = '#fffbe8';
    g.fillRect(L / 2 - 0.3, -W / 2 + 0.2, 0.3, 0.45);
    g.fillRect(L / 2 - 0.3, W / 2 - 0.65, 0.3, 0.45);
    g.fillStyle = '#ff2050';
    g.fillRect(-L / 2, -W / 2 + 0.2, 0.25, 0.5);
    g.fillRect(-L / 2, W / 2 - 0.7, 0.25, 0.5);
    // A bright rim so the car reads at any size.
    g.strokeStyle = 'rgba(255, 255, 255, .7)';
    g.lineWidth = Math.max(0.12, 1.2 / scale);
    roundRect(g, -L / 2, -W / 2, L, W, 0.6);
    g.stroke();

    // The player's own car: a ring round it in the window.
    if (car.seat === this.options.me() && this.options.mode === 'window') {
      const pulse = 0.5 + 0.5 * Math.sin(now / 250);
      g.strokeStyle = hexA(colour, 0.35 + pulse * 0.35);
      g.lineWidth = 0.25;
      g.beginPath();
      g.arc(0, 0, L * 0.85, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }

  private drawTag(car: DrawCar, x: number, y: number, scale: number, width: number, placed: Rect[]): void {
    const g = this.g;
    const colour = COLOURS[car.seat % 4];
    const size = Math.max(11, Math.min(22, scale * 1.9));
    g.font = `700 ${size}px 'Exo 2', sans-serif`;
    const text = car.name;
    const tw = g.measureText(text).width;
    const badge = size * 1.25;
    const total = badge + 6 + tw + 8;
    let left = x - total / 2;
    left = Math.max(4, Math.min(width - total - 4, left));
    const high = size * 1.35;
    // Above the car, or below it against the top edge; one that would cover another moves on.
    const below = y - CAR_LENGTH * scale * 0.55 - size * 1.5 < 4;
    let top = below ? y + CAR_LENGTH * scale * 0.55 + size * 0.2 : y - CAR_LENGTH * scale * 0.55 - size * 1.5;
    for (let tries = 0; tries < 4; tries++) {
      const hit = placed.find((r) => left < r.x + r.w + 3 && r.x < left + total + 3 && top < r.y + r.h + 2 && r.y < top + high + 2);
      if (!hit) break;
      top = below ? hit.y + hit.h + 3 : hit.y - high - 3;
    }
    placed.push({ x: left, y: top, w: total, h: high });
    g.fillStyle = 'rgba(8, 4, 14, .78)';
    g.fillRect(left, top, total, high);
    g.fillStyle = colour;
    g.fillRect(left, top, badge, high);
    g.fillStyle = '#0b0613';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(car.flags & FLAG_DONE ? '✓' : String(car.pos || ''), left + badge / 2, top + size * 0.7);
    g.fillStyle = '#efe6ff';
    g.textAlign = 'left';
    g.fillText(text, left + badge + 6, top + size * 0.7);
  }

  private drawRain(w: number, h: number, dt: number): void {
    const g = this.g;
    const want = Math.round((w * h) / 9000);
    while (this.drops.length < want) this.drops.push({ x: Math.random() * w, y: Math.random() * h, v: 0.6 + Math.random() * 0.6 });
    if (this.drops.length > want) this.drops.length = want;
    g.strokeStyle = 'rgba(190, 220, 255, .16)';
    g.lineWidth = Math.max(1, h / 600);
    g.beginPath();
    const fall = h * 1.4 * dt;
    for (const d of this.drops) {
      d.y += fall * d.v;
      d.x -= fall * d.v * 0.25;
      if (d.y > h || d.x < 0) {
        d.y = -10;
        d.x = Math.random() * w * 1.2;
      }
      g.moveTo(d.x, d.y);
      g.lineTo(d.x + h * 0.006, d.y - h * 0.024 * d.v);
    }
    g.stroke();
  }
}

/** The whole circuit small, with a dot for each car: the window's corner map. */
export function drawMinimap(canvas: HTMLCanvasElement, cars: DrawCar[], me: number): void {
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * devicePixelRatio));
  const h = Math.max(1, Math.round(r.height * devicePixelRatio));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const g = canvas.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  const s = Math.min(w / WORLD_W, h / WORLD_H);
  g.setTransform(s, 0, 0, s, (w - WORLD_W * s) / 2, (h - WORLD_H * s) / 2);
  g.lineJoin = 'round';
  polyline(g, LINE.map((p) => [p.x, p.y]));
  g.strokeStyle = 'rgba(239, 230, 255, .22)';
  g.lineWidth = ROAD;
  g.stroke();
  g.strokeStyle = 'rgba(46, 242, 255, .6)';
  g.lineWidth = 1.2;
  g.stroke();
  const start = GATE_LIST[0];
  g.fillStyle = '#efe6ff';
  g.fillRect(start.x - 0.8, start.y - ROAD / 2, 1.6, ROAD);
  for (const car of [...cars].sort((a) => (a.seat === me ? 1 : -1))) {
    g.fillStyle = COLOURS[car.seat % 4];
    g.beginPath();
    g.arc(car.x, car.y, car.seat === me ? 4.2 : 3, 0, Math.PI * 2);
    g.fill();
    if (car.seat === me) {
      g.strokeStyle = '#fff';
      g.lineWidth = 1.2;
      g.stroke();
    }
  }
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function hexA(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}
