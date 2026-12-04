/**
 * Iris's face: a bust of light drawn as a wire mesh, turning slowly, with brows, eyes, a nose
 * and lips traced brighter on it. Her eyes blink and her lips move while she speaks. Shared by
 * her hologram in the hub and by the conversation window.
 */

interface P3 {
  x: number;
  y: number;
  z: number;
}

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

// --- The shape ---------------------------------------------------------------------------------

/** The head's half-width and half-depth at a height, from the crown (1) to the chin (-0.92). */
function profile(y: number): { rx: number; rz: number } {
  const k = Math.sqrt(Math.max(0, 1 - ((y - 0.1) / 1.02) ** 2));
  const jaw = y < -0.1 ? 1 - 0.36 * smooth((-0.1 - y) / 0.8) : 1;
  const cheek = 1 + 0.05 * Math.exp(-(((y + 0.12) / 0.18) ** 2));
  return { rx: 0.72 * k * jaw * cheek, rz: 0.84 * k * (y < -0.2 ? 1 - 0.15 * smooth((-0.2 - y) / 0.7) : 1) };
}

/** How the face pushes the front of the head out or in: nose, eye sockets, brow, lips, chin. */
function relief(x: number, y: number): number {
  const ax = Math.abs(x);
  const nose = smooth(1 - ax / 0.13) * smooth(1 - Math.abs(y + 0.06) / 0.26) * (0.6 + 0.4 * smooth((0.2 - y) / 0.4));
  const sockets = smooth(1 - Math.hypot(ax - 0.29, (y - 0.13) * 1.7) / 0.17);
  const brow = smooth(1 - Math.abs(y - 0.29) / 0.08) * smooth(1 - Math.abs(ax - 0.27) / 0.24);
  const lips = smooth(1 - ax / 0.24) * smooth(1 - Math.abs(y + 0.47) / 0.09);
  const chin = smooth(1 - ax / 0.2) * smooth(1 - Math.abs(y + 0.78) / 0.12);
  return 1 + nose * 0.2 - sockets * 0.08 + brow * 0.04 + lips * 0.05 + chin * 0.04;
}

/** The point on the front of the face at (x, y). */
function surface(x: number, y: number, lift = 0.012): P3 {
  const { rx, rz } = profile(y);
  const z = rz * Math.sqrt(Math.max(0, 1 - (x / Math.max(rx, 0.01)) ** 2)) * relief(x, y);
  return { x, y, z: z + lift };
}

const MERIDIANS = 36;

/** Rings of the mesh, each with the same number of points so meridians join them up. */
function mesh(): P3[][] {
  const rings: P3[][] = [];
  const ring = (y: number, rx: number, rz: number, opts: { face?: boolean; dz?: number; slope?: number } = {}) => {
    const pts: P3[] = [];
    for (let j = 0; j < MERIDIANS; j++) {
      const a = (j / MERIDIANS) * Math.PI * 2;
      const x = Math.sin(a) * rx;
      let z = Math.cos(a) * rz;
      if (opts.face && z > 0) z *= relief(x, y);
      // Shoulders fall away from the neck.
      const fall = (opts.slope ?? 0) * Math.abs(Math.sin(a)) ** 1.6;
      pts.push({ x, y: y - fall, z: z + (opts.dz ?? 0) });
    }
    rings.push(pts);
  };
  for (let i = 0; i <= 20; i++) {
    const y = 0.98 - (i / 20) * 1.9;
    const { rx, rz } = profile(y);
    ring(y, Math.max(rx, 0.05), Math.max(rz, 0.05), { face: true });
  }
  for (let i = 0; i < 4; i++) ring(-0.72 - i * 0.16, 0.27 + i * 0.012, 0.26, { dz: -0.12 });
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    ring(-1.32 - t * 0.3, 0.42 + 0.95 * smooth(0.25 + t), 0.3 + 0.18 * smooth(t), { dz: -0.1, slope: 0.18 + t * 0.12 });
  }
  return rings;
}

const RINGS = mesh();
const HEAD_RINGS = 21;

/** Lines traced on the face, as functions of how open the eyes and the mouth are. */
function features(open: number, mouth: number): P3[][] {
  const lines: P3[][] = [];
  const line = (n: number, f: (t: number) => [number, number], lift?: number) => {
    lines.push(Array.from({ length: n + 1 }, (_, i) => {
      const [x, y] = f(i / n);
      return surface(x, y, lift);
    }));
  };
  for (const s of [-1, 1]) {
    // A brow, arched.
    line(8, (t) => [s * (0.13 + t * 0.29), 0.28 + 0.035 * Math.sin(Math.PI * Math.min(1, t * 1.15))]);
    // An eye: an almond, narrowed to a line in a blink.
    const h = 0.065 * open;
    line(10, (t) => [s * (0.19 + t * 0.21), 0.13 + h * Math.sin(Math.PI * t)], 0.02);
    line(10, (t) => [s * (0.19 + t * 0.21), 0.13 - h * 0.8 * Math.sin(Math.PI * t)], 0.02);
  }
  // The tip of the nose.
  line(8, (t) => [-0.09 + t * 0.18, -0.19 - 0.03 * Math.sin(Math.PI * t)]);
  // The lips, parting as she speaks.
  line(12, (t) => {
    const x = -0.17 + t * 0.34;
    return [x, -0.45 - 0.012 * Math.sin(Math.PI * t) - mouth * 0.012];
  }, 0.02);
  line(10, (t) => {
    const x = -0.12 + t * 0.24;
    return [x, -0.5 - (0.012 + mouth * 0.05) * Math.sin(Math.PI * t)];
  }, 0.02);
  return lines;
}

const EYES: P3[] = [surface(-0.295, 0.13, 0.03), surface(0.295, 0.13, 0.03)];

// --- Drawing -----------------------------------------------------------------------------------

export class IrisHead {
  /** 0 when quiet, up to 1 while she speaks. */
  speaking = 0;
  private readonly canvas: HTMLCanvasElement;
  /**
   * `boost` brightens the lines for a figure drawn over the world, where faint light is lost
   * against whatever is behind the screen.
   */
  private readonly options: { scale: number; cx: number; cy: number; fps?: number; boost?: number };
  private readonly g: CanvasRenderingContext2D;
  private readonly slice = document.createElement('canvas');
  private readonly start = performance.now();
  private nextBlink = 2000;
  private last = 0;

  constructor(canvas: HTMLCanvasElement, options: { scale: number; cx: number; cy: number; fps?: number; boost?: number }) {
    this.canvas = canvas;
    this.options = options;
    this.g = canvas.getContext('2d')!;
    requestAnimationFrame(this.frame);
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const fps = this.options.fps ?? 30;
    if (now - this.last < 1000 / fps - 2) return;
    this.last = now;
    this.draw(now - this.start);
  };

  private draw(t: number): void {
    const { g, canvas } = this;
    const { scale, cx, cy } = this.options;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // She looks around a little, never quite away.
    const yaw = Math.sin(t / 3700) * 0.38 + Math.sin(t / 1300) * 0.04;
    const pitch = -0.1 + Math.sin(t / 2900) * 0.05;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    const bob = Math.sin(t / 1700) * 0.02;
    const project = (p: P3) => {
      const x1 = p.x * cosY + p.z * sinY;
      const z1 = -p.x * sinY + p.z * cosY;
      const y1 = (p.y + bob) * cosP - z1 * sinP;
      const z2 = (p.y + bob) * sinP + z1 * cosP;
      const f = 4.5 / (4.5 - z2);
      return { x: cx + x1 * scale * f, y: cy - y1 * scale * f, d: z2 };
    };
    // The shoulders fade out at the bottom, as if the light did not reach that far.
    const fadeAt = (y: number) => (y < -1.3 ? 1 - smooth((-1.3 - y) / 0.45) : 1);
    // A band of light runs slowly up the figure.
    const sweep = ((t / 1100) % 4.4) - 2;
    const bandAt = (y: number) => Math.exp(-(((y - sweep) / 0.12) ** 2));

    const P = RINGS.map((ring) => ring.map(project));
    // The mesh, in four buckets by depth so the far side stays faint.
    const buckets: Path2D[] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    const bucket = (d: number) => Math.min(3, Math.max(0, Math.floor((d + 0.9) * 2.2)));
    for (let i = 0; i < P.length; i++) {
      for (let j = 0; j < MERIDIANS; j++) {
        const a = P[i][j];
        const b = P[i][(j + 1) % MERIDIANS];
        buckets[bucket((a.d + b.d) / 2)].moveTo(a.x, a.y);
        buckets[bucket((a.d + b.d) / 2)].lineTo(b.x, b.y);
        if (i + 1 < P.length && i + 1 !== HEAD_RINGS) {
          const c = P[i + 1][j];
          buckets[bucket((a.d + c.d) / 2)].moveTo(a.x, a.y);
          buckets[bucket((a.d + c.d) / 2)].lineTo(c.x, c.y);
        }
      }
    }
    g.lineWidth = Math.max(0.8, scale / 160);
    const boost = this.options.boost ?? 1;
    const alphas = [0.05, 0.1, 0.2, 0.34].map((a) => Math.min(1, a * boost));
    // The whole figure fades toward the bottom: a vertical gradient as the stroke.
    for (let k = 0; k < 4; k++) {
      const grad = g.createLinearGradient(0, cy - scale, 0, cy + scale * 1.9);
      grad.addColorStop(0, `rgba(120, 236, 255, ${alphas[k]})`);
      grad.addColorStop(0.62, `rgba(98, 230, 255, ${alphas[k]})`);
      grad.addColorStop(1, 'rgba(98, 230, 255, 0)');
      g.strokeStyle = grad;
      g.stroke(buckets[k]);
    }

    // Points at the crossings on the near side, brightest where the band of light is.
    const size = Math.max(1.2, scale / 90);
    for (let i = 0; i < P.length; i++) {
      const y = RINGS[i][0].y;
      const fade = fadeAt(y);
      const band = bandAt(y);
      for (let j = 0; j < MERIDIANS; j++) {
        const p = P[i][j];
        if (p.d < -0.1) continue;
        const alpha = (0.15 + p.d * 0.45 + band * 0.7) * fade * boost;
        g.fillStyle = `rgba(${170 + band * 85 | 0}, 240, 255, ${Math.min(1, alpha)})`;
        g.fillRect(p.x - size / 2, p.y - size / 2, size, size);
      }
    }

    // The face, traced brighter, with a glow.
    if (t > this.nextBlink + 150) this.nextBlink = t + 2400 + Math.random() * 3600;
    const blink = t > this.nextBlink ? Math.abs((t - this.nextBlink) / 75 - 1) : 1;
    const open = Math.max(0.08, Math.min(1, blink));
    const mouth = this.speaking * Math.max(0, Math.sin(t / 85) * 0.6 + Math.sin(t / 37) * 0.4);
    g.shadowColor = 'rgba(98, 230, 255, .9)';
    g.shadowBlur = scale / 18;
    g.lineWidth = Math.max(1.2, scale / 75);
    for (const line of features(open, mouth)) {
      g.beginPath();
      let near = 0;
      line.forEach((p, i) => {
        const q = project(p);
        near += q.d;
        if (i === 0) g.moveTo(q.x, q.y);
        else g.lineTo(q.x, q.y);
      });
      near /= line.length;
      g.strokeStyle = `rgba(200, 248, 255, ${Math.min(1, boost * Math.max(0.08, Math.min(0.6, 0.1 + near * 0.6)))})`;
      g.stroke();
    }
    g.shadowBlur = 0;

    // The eyes: two soft lights.
    for (const eye of EYES) {
      const p = project(eye);
      const r = scale * 0.09;
      const glow = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      glow.addColorStop(0, `rgba(235, 253, 255, ${0.95 * open})`);
      glow.addColorStop(0.3, `rgba(98, 230, 255, ${0.55 * open})`);
      glow.addColorStop(1, 'rgba(98, 230, 255, 0)');
      g.fillStyle = glow;
      g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';

    // Now and then the projection slips: a slice of her shifts sideways for a frame.
    if (Math.random() < 0.03) {
      const h = Math.round(2 + Math.random() * canvas.height * 0.05);
      const y = Math.round(Math.random() * (canvas.height - h));
      const slice = this.slice;
      slice.width = canvas.width;
      slice.height = h;
      const s = slice.getContext('2d')!;
      s.clearRect(0, 0, slice.width, h);
      s.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      g.clearRect(0, y, canvas.width, h);
      g.drawImage(slice, (Math.random() - 0.5) * scale * 0.12, y);
    }
  }
}
