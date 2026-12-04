import { mix, type Person, type Room } from './arcade';
import { t } from './i18n';

/**
 * Draws the Neon Hockey table, for the game's window and its big screen alike: the glowing
 * table, the mallets and the puck, the score in neon over it, and the sparks, trails and flashes
 * that make a hit feel like one.
 */

// The table as the backend measures it: the physics shared with it.
import { CORNER, GOAL_HALF, GOAL_PAUSE, MALLET_R, PUCK_R, TABLE_H, TABLE_W } from './hockey-physics';
export { TABLE_H, TABLE_W };

export const COLOURS = ['#ff3fc8', '#2ef2ff'];
const SOFT = ['rgba(255, 63, 200, ', 'rgba(46, 242, 255, '];

/** One picture of the match, as the backend sends it. */
export interface HockeyView {
  /** Puck x, y and its velocity. */
  p: [number, number, number, number];
  /** Each seat's mallet. */
  m: [number, number][];
  s: [number, number];
  /** Seconds left on the clock. */
  t: number;
  /** Seconds left of the pause after a goal. */
  w: number;
  /** The last goal: the seat that scored, and its number. */
  g: [number, number];
  /** The last mallet hit: its number, where, how hard. */
  h: [number, number, number, number];
  /** The last bounce off a rail: its number, where. */
  b: [number, number, number];
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  colour: string;
}

export interface Scene {
  room: Room<HockeyView> | null;
  /** The match as it is drawn now: smoothed between pictures. */
  view: HockeyView | null;
  /** The newest picture, for the score and the effects. */
  latest: HockeyView | null;
  /** The seat at this window, or -1. */
  seat: number;
  /** Where this window's own mallet is drawn, ahead of the backend. */
  own: [number, number] | null;
}

export class HockeyRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly big: boolean;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private w = 0;
  private h = 0;
  private trail: [number, number][] = [];
  private sparks: Spark[] = [];
  private goalSeen: number | null = null;
  private hitSeen: number | null = null;
  private wallSeen: number | null = null;
  private goalFx: { seat: number; at: number } | null = null;
  private last = performance.now();
  /** The puck that bounces round the empty table between matches. */
  private idle = { x: 0.6, y: 0.4, vx: 0.9, vy: 0.55 };

  constructor(canvas: HTMLCanvasElement, big: boolean) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d')!;
    this.big = big;
  }

  /** From a point on the page to the table's units. */
  toTable(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * this.w;
    const py = ((clientY - r.top) / r.height) * this.h;
    return [(px - this.ox) / this.scale, (py - this.oy) / this.scale];
  }

  private layout(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = this.canvas.clientWidth;
    const ch = this.canvas.clientHeight;
    const w = Math.max(1, Math.round(cw * dpr));
    const h = Math.max(1, Math.round(ch * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.w = w;
    this.h = h;
    // The score sits above the table; the table takes the rest, with a margin for its rails.
    const header = h * (this.big ? 0.2 : 0.16);
    const margin = 0.07;
    this.scale = Math.min(w / (TABLE_W + margin * 2), (h - header) / (TABLE_H + margin * 2));
    this.ox = (w - TABLE_W * this.scale) / 2;
    this.oy = header + (h - header - TABLE_H * this.scale) / 2;
  }

  draw(scene: Scene): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.layout();
    const g = this.g;
    const k = this.scale;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    this.backdrop();

    const live = scene.view && scene.room && scene.room.phase !== 'lobby';
    const view = live ? scene.view! : null;
    this.effects(scene.latest && live ? scene.latest : null, now);

    g.setTransform(k, 0, 0, k, this.ox, this.oy);
    this.table(scene.seat, now);

    // The puck: from the match, or bouncing about on its own while nobody plays.
    let puck: [number, number] | null;
    if (view) {
      puck = view.w > 0 && view.w < GOAL_PAUSE - 0.25 ? [view.p[0], view.p[1]] : view.w > 0 ? null : [view.p[0], view.p[1]];
    } else {
      this.bounceIdle(dt);
      puck = [this.idle.x, this.idle.y];
    }
    this.drawTrail(puck);

    if (view) {
      view.m.forEach((m, seat) => {
        const at = seat === scene.seat && scene.own ? scene.own : m;
        this.mallet(at[0], at[1], seat, seat === scene.seat);
      });
    } else {
      // Mallets parked at their goals, breathing.
      const pulse = 0.35 + 0.15 * Math.sin(now / 600);
      this.mallet(0.22, 0.5, 0, false, pulse);
      this.mallet(TABLE_W - 0.22, 0.5, 1, false, pulse);
    }
    if (puck) this.puck(puck[0], puck[1], view && view.w > 0 ? 0.6 : 1);
    this.drawSparks(dt);

    g.setTransform(1, 0, 0, 1, 0, 0);
    // Between matches the lobby's card says everything; the score waits for a match.
    if (view) this.header(scene, view, now);
    this.goalFlash(now);
  }

  // --- The room round the table -------------------------------------------------------------

  private backdrop(): void {
    const g = this.g;
    const grad = g.createRadialGradient(this.w / 2, this.h * 0.55, this.h * 0.1, this.w / 2, this.h * 0.55, this.w * 0.7);
    grad.addColorStop(0, '#1a0b2c');
    grad.addColorStop(1, '#06030b');
    g.fillStyle = grad;
    g.fillRect(0, 0, this.w, this.h);
  }

  private tableShape(inset = 0): void {
    const g = this.g;
    const r = CORNER - inset;
    const x0 = inset;
    const y0 = inset;
    const x1 = TABLE_W - inset;
    const y1 = TABLE_H - inset;
    g.beginPath();
    g.moveTo(x0 + r, y0);
    g.lineTo(x1 - r, y0);
    g.arcTo(x1, y0, x1, y0 + r, r);
    g.lineTo(x1, y1 - r);
    g.arcTo(x1, y1, x1 - r, y1, r);
    g.lineTo(x0 + r, y1);
    g.arcTo(x0, y1, x0, y1 - r, r);
    g.lineTo(x0, y0 + r);
    g.arcTo(x0, y0, x0 + r, y0, r);
    g.closePath();
  }

  private table(seat: number, now: number): void {
    const g = this.g;
    const px = 1 / this.scale;

    // The surface: deep violet, a little lighter in the middle under the lamps.
    g.save();
    this.tableShape();
    const surface = g.createRadialGradient(1, 0.5, 0.05, 1, 0.5, 1.1);
    surface.addColorStop(0, '#24103c');
    surface.addColorStop(1, '#100620');
    g.fillStyle = surface;
    g.fill();
    g.clip();

    // A player's own half, faintly in their colour.
    if (seat === 0 || seat === 1) {
      g.fillStyle = SOFT[seat] + '0.07)';
      g.fillRect(seat === 0 ? 0 : 1, 0, 1, 1);
    }

    // The air holes, in a fine grid.
    g.fillStyle = 'rgba(200, 170, 255, 0.10)';
    const step = 0.05;
    const dot = Math.max(px * 1.1, 0.0045);
    for (let x = step; x < TABLE_W; x += step) {
      for (let y = step; y < TABLE_H; y += step) g.fillRect(x - dot / 2, y - dot / 2, dot, dot);
    }

    // The markings: the centre line and circle, and a crease before each goal in its colour.
    g.lineWidth = 0.008;
    g.setLineDash([0.03, 0.02]);
    g.strokeStyle = 'rgba(239, 230, 255, 0.35)';
    g.beginPath();
    g.moveTo(1, 0);
    g.lineTo(1, 1);
    g.stroke();
    g.setLineDash([]);
    this.glowStroke(() => {
      g.beginPath();
      g.arc(1, 0.5, 0.16, 0, Math.PI * 2);
    }, 'rgba(239, 230, 255, 0.55)', 0.007, 10);
    for (let s = 0; s < 2; s++) {
      const x = s === 0 ? 0 : TABLE_W;
      this.glowStroke(() => {
        g.beginPath();
        g.arc(x, 0.5, 0.26, s === 0 ? -Math.PI / 2 : Math.PI / 2, s === 0 ? Math.PI / 2 : Math.PI * 1.5);
      }, COLOURS[s], 0.008, 14);
    }
    g.restore();

    // The rails: a tube of light in each player's colour, meeting in white at the middle.
    const rail = g.createLinearGradient(0, 0, TABLE_W, 0);
    rail.addColorStop(0, COLOURS[0]);
    rail.addColorStop(0.46, COLOURS[0]);
    rail.addColorStop(0.5, '#ffffff');
    rail.addColorStop(0.54, COLOURS[1]);
    rail.addColorStop(1, COLOURS[1]);
    const flicker = 0.85 + 0.15 * Math.sin(now / 130) * Math.sin(now / 370);
    g.save();
    g.globalAlpha = flicker;
    g.shadowColor = 'rgba(255, 120, 230, 0.9)';
    g.shadowBlur = 22 * (this.scale / 300);
    g.lineWidth = 0.022;
    g.strokeStyle = rail;
    this.tableShape(-0.011);
    g.stroke();
    g.shadowBlur = 0;
    g.lineWidth = 0.006;
    g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    this.tableShape(-0.011);
    g.stroke();
    g.restore();

    // The goals: dark slots in the ends with a hot edge.
    for (let s = 0; s < 2; s++) {
      const x = s === 0 ? -0.03 : TABLE_W;
      g.fillStyle = '#030106';
      g.fillRect(x, 0.5 - GOAL_HALF, 0.03, GOAL_HALF * 2);
      this.glowStroke(() => {
        g.beginPath();
        g.moveTo(s === 0 ? 0 : TABLE_W, 0.5 - GOAL_HALF);
        g.lineTo(s === 0 ? 0 : TABLE_W, 0.5 + GOAL_HALF);
      }, COLOURS[s], 0.014, 26);
    }
  }

  private glowStroke(path: () => void, colour: string, width: number, blur: number): void {
    const g = this.g;
    g.save();
    path();
    g.shadowColor = colour;
    g.shadowBlur = blur * (this.scale / 300);
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke();
    g.restore();
  }

  // --- The pieces ---------------------------------------------------------------------------

  private mallet(x: number, y: number, seat: number, mine: boolean, alpha = 1): void {
    const g = this.g;
    const c = COLOURS[seat];
    g.save();
    g.globalAlpha = alpha;
    g.shadowColor = c;
    g.shadowBlur = (mine ? 34 : 24) * (this.scale / 300);
    g.fillStyle = SOFT[seat] + '0.25)';
    g.beginPath();
    g.arc(x, y, MALLET_R, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 0.012;
    g.strokeStyle = c;
    g.stroke();
    g.shadowBlur = 0;
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, y, MALLET_R * 0.42, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255, 255, 255, 0.85)';
    g.beginPath();
    g.arc(x, y, MALLET_R * 0.18, 0, Math.PI * 2);
    g.fill();
    if (mine) {
      // A ring round this window's own mallet, so a player never loses it.
      g.globalAlpha = alpha * 0.5;
      g.lineWidth = 0.004;
      g.setLineDash([0.012, 0.01]);
      g.beginPath();
      g.arc(x, y, MALLET_R + 0.025, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
    }
    g.restore();
  }

  private puck(x: number, y: number, alpha: number): void {
    const g = this.g;
    g.save();
    g.globalAlpha = alpha;
    g.shadowColor = '#ffe9ff';
    g.shadowBlur = 26 * (this.scale / 300);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x, y, PUCK_R, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
    g.lineWidth = 0.006;
    g.strokeStyle = '#ffb3ec';
    g.beginPath();
    g.arc(x, y, PUCK_R * 0.62, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  private drawTrail(puck: [number, number] | null): void {
    if (!puck) {
      this.trail = [];
      return;
    }
    const last = this.trail[this.trail.length - 1];
    if (last && Math.hypot(last[0] - puck[0], last[1] - puck[1]) > 0.4) this.trail = [];
    this.trail.push(puck);
    if (this.trail.length > 14) this.trail.shift();
    const g = this.g;
    g.save();
    g.lineCap = 'round';
    for (let i = 1; i < this.trail.length; i++) {
      const f = i / this.trail.length;
      g.strokeStyle = `rgba(255, 150, 235, ${0.35 * f})`;
      g.lineWidth = PUCK_R * 1.6 * f;
      g.beginPath();
      g.moveTo(this.trail[i - 1][0], this.trail[i - 1][1]);
      g.lineTo(this.trail[i][0], this.trail[i][1]);
      g.stroke();
    }
    g.restore();
  }

  private bounceIdle(dt: number): void {
    const p = this.idle;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const lo = CORNER * 0.5;
    if (p.x < lo || p.x > TABLE_W - lo) {
      p.vx = -p.vx;
      p.x = Math.max(lo, Math.min(TABLE_W - lo, p.x));
      this.burst(p.x, p.y, 5, '#c9b5e8', 0.4);
    }
    if (p.y < PUCK_R || p.y > TABLE_H - PUCK_R) {
      p.vy = -p.vy;
      p.y = Math.max(PUCK_R, Math.min(TABLE_H - PUCK_R, p.y));
      this.burst(p.x, p.y, 5, '#c9b5e8', 0.4);
    }
  }

  // --- Effects ------------------------------------------------------------------------------

  /** Starts the sparks and flashes for whatever happened since the last picture. */
  /**
   * A hit this window saw coming before the backend said so: the sparks fly now, and the same
   * hit, when the backend's word of it arrives, does not fly them again.
   */
  predictedHit(x: number, y: number, power: number, seat: number): void {
    this.burst(x, y, 6 + Math.round(power * 16), COLOURS[seat], 0.5 + power);
    this.ownHitAt = performance.now();
    this.ownSide = seat;
  }

  private ownHitAt = -1e9;
  private ownSide = -1;

  private effects(view: HockeyView | null, now: number): void {
    if (!view) {
      this.goalSeen = this.hitSeen = this.wallSeen = null;
      return;
    }
    if (this.goalSeen !== null && view.g[1] !== this.goalSeen && view.g[0] >= 0) {
      const seat = view.g[0];
      this.goalFx = { seat, at: now };
      // The burst comes out of the goal that was scored in.
      const x = seat === 0 ? TABLE_W : 0;
      for (let i = 0; i < 3; i++) this.burst(x, 0.5, 18, COLOURS[seat], 1.4);
    }
    if (this.hitSeen !== null && view.h[0] !== this.hitSeen) {
      const [, x, y, power] = view.h;
      const seat = x < TABLE_W / 2 ? 0 : 1;
      if (seat !== this.ownSide || now - this.ownHitAt > 900) this.burst(x, y, 6 + Math.round(power * 16), COLOURS[seat], 0.5 + power);
    }
    if (this.wallSeen !== null && view.b[0] !== this.wallSeen) this.burst(view.b[1], view.b[2], 6, '#e9dcff', 0.5);
    this.goalSeen = view.g[1];
    this.hitSeen = view.h[0];
    this.wallSeen = view.b[0];
  }

  private burst(x: number, y: number, n: number, colour: string, power: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (0.2 + Math.random() * 0.8) * power;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, colour });
    }
    if (this.sparks.length > 400) this.sparks.splice(0, this.sparks.length - 400);
  }

  private drawSparks(dt: number): void {
    const g = this.g;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 2.5 * dt;
      s.vy *= 1 - 2.5 * dt;
      s.life -= dt * 1.4;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      g.globalAlpha = Math.min(1, s.life * 1.5);
      g.fillStyle = s.colour;
      const size = 0.008 + 0.006 * s.life;
      g.fillRect(s.x - size / 2, s.y - size / 2, size, size);
    }
    g.restore();
  }

  private goalFlash(now: number): void {
    const fx = this.goalFx;
    if (!fx) return;
    const age = (now - fx.at) / 1000;
    if (age > 1.6) {
      this.goalFx = null;
      return;
    }
    const g = this.g;
    const c = COLOURS[fx.seat];
    // A wash of the scorer's colour over everything, then the word.
    g.save();
    g.globalAlpha = Math.max(0, 0.35 - age * 0.6);
    g.fillStyle = c;
    g.fillRect(0, 0, this.w, this.h);
    const pop = age < 0.15 ? 0.6 + (age / 0.15) * 0.5 : 1.1 - Math.min(0.1, (age - 0.15) * 0.2);
    const alpha = age < 1.1 ? 1 : Math.max(0, 1 - (age - 1.1) / 0.5);
    g.globalAlpha = alpha;
    g.translate(this.w / 2, this.oy + (TABLE_H * this.scale) / 2);
    g.scale(pop, pop);
    const size = Math.round(this.scale * 0.34);
    g.font = `800 ${size}px 'Exo 2', sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = c;
    g.shadowBlur = size * 0.5;
    g.fillStyle = '#ffffff';
    const word = t('hockey.goal').toUpperCase();
    g.fillText(word, 0, 0);
    g.shadowBlur = size * 0.15;
    g.lineWidth = Math.max(2, size * 0.04);
    g.strokeStyle = c;
    g.strokeText(word, 0, 0);
    g.restore();
  }

  // --- The score over the table -------------------------------------------------------------

  private header(scene: Scene, view: HockeyView, now: number): void {
    const g = this.g;
    const room = scene.room;
    const top = this.oy - 0.07 * this.scale;
    const mid = top / 2;
    const players: (Person | undefined)[] = room && room.phase !== 'lobby' ? room.players : room?.seats ?? [];
    const score = view.s;
    const digit = Math.round(top * 0.62);
    const fx = this.goalFx && now - this.goalFx.at < 1600 ? this.goalFx : null;

    g.save();
    g.textBaseline = 'middle';
    // The score in two tubes either side of a colon.
    g.font = `800 ${digit}px 'Exo 2', sans-serif`;
    for (let s = 0; s < 2; s++) {
      const hot = fx && fx.seat === s ? 1 + 0.6 * Math.max(0, 1 - (now - fx.at) / 900) : 1;
      g.textAlign = s === 0 ? 'right' : 'left';
      g.shadowColor = COLOURS[s];
      g.shadowBlur = digit * 0.35 * hot;
      g.fillStyle = s === 0 ? '#fff0fb' : '#effeff';
      g.fillText(String(score[s]), this.w / 2 + (s === 0 ? -digit * 0.45 : digit * 0.45), mid);
    }
    g.textAlign = 'center';
    g.shadowColor = '#ffffff';
    g.shadowBlur = digit * 0.2;
    g.fillStyle = 'rgba(239, 230, 255, 0.8)';
    g.fillText(':', this.w / 2, mid - digit * 0.06);

    // The players' names out to the sides, and which of them is this window's.
    const name = Math.round(top * 0.3);
    g.font = `600 ${name}px 'Exo 2', sans-serif`;
    for (let s = 0; s < 2; s++) {
      const person = players[s];
      const label = person ? person.name : '—';
      const mine = s === scene.seat;
      g.textAlign = s === 0 ? 'right' : 'left';
      g.shadowColor = COLOURS[s];
      g.shadowBlur = name * 0.5;
      g.fillStyle = COLOURS[s];
      const x = this.w / 2 + (s === 0 ? -digit * 1.6 : digit * 1.6);
      g.fillText(fit(g, label, this.w * 0.28), x, mid - (mine ? name * 0.35 : 0));
      if (mine) {
        g.font = `600 ${Math.round(name * 0.62)}px 'JetBrains Mono', monospace`;
        g.shadowBlur = 0;
        g.fillStyle = 'rgba(239, 230, 255, 0.75)';
        g.fillText(t('hockey.you').toUpperCase(), x, mid + name * 0.6);
        g.font = `600 ${name}px 'Exo 2', sans-serif`;
      }
    }

    // The clock, small, under the score, red for the last half minute.
    const left = Math.max(0, Math.ceil(view.t));
    const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    g.font = `700 ${Math.round(top * 0.2)}px 'JetBrains Mono', monospace`;
    g.textAlign = 'center';
    g.shadowBlur = 0;
    g.fillStyle = left <= 30 ? '#ff3366' : 'rgba(154, 134, 184, 0.95)';
    g.fillText(clock, this.w / 2, top * 0.92);
    g.restore();
  }
}

/** Shortens a name with an ellipsis until it fits. */
function fit(g: CanvasRenderingContext2D, text: string, width: number): string {
  if (g.measureText(text).width <= width) return text;
  let s = text;
  while (s.length > 1 && g.measureText(s + '…').width > width) s = s.slice(0, -1);
  return s + '…';
}

/** The match smoothed between two pictures: the puck and mallets move, the rest is the newer one's. */
export function blend(a: HockeyView, b: HockeyView, f: number): HockeyView {
  // A goal or a serve moves the puck in one jump: no sliding across the table.
  const jump = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) > 0.3;
  return {
    ...b,
    p: jump ? b.p : [mix(a.p[0], b.p[0], f), mix(a.p[1], b.p[1], f), b.p[2], b.p[3]],
    m: b.m.map((m, i) => [mix(a.m[i]?.[0] ?? m[0], m[0], f), mix(a.m[i]?.[1] ?? m[1], m[1], f)] as [number, number]),
  };
}
