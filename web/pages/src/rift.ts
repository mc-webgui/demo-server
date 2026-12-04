import { Live, type Me } from './live';

/**
 * A tear in the sky over the cliff: a jagged crack with burning edges, and through it the night
 * city on the other side, in the rain. Everyone sees it; it opens wider for a player whose next
 * step is to go through.
 */

// The page is drawn at a fixed size and stretched to the screen, so it looks the same at any resolution.
const W = 264;
const H = 360;
const canvas = document.getElementById('rift') as HTMLCanvasElement;
canvas.width = W;
canvas.height = H;
canvas.style.imageRendering = 'pixelated';
const g = canvas.getContext('2d')!;

const live = new Live('rift');
let open = 0.55;
let target = 0.55;
live.on('me', (me: Me) => {
  target = !me.finished && me.steps[me.step]?.id === 'rift' ? 1 : 0.55;
});

// --- The city on the other side, drawn once ------------------------------------------------------

const city = document.createElement('canvas');
city.width = W;
city.height = H;
{
  const c = city.getContext('2d')!;
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#12031f');
  sky.addColorStop(0.55, '#3a0b52');
  sky.addColorStop(1, '#ff2bd6');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  const rand = mulberry(7777);
  // Three rows of towers, far to near, darker as they come closer.
  const rows: [number, number, string, number][] = [[0.42, 0.7, '#2a0e40', 0.25], [0.5, 0.82, '#1a0829', 0.45], [0.62, 1, '#0b0414', 0.7]];
  for (const [top, depth, colour, lit] of rows) {
    let x = -4;
    while (x < W) {
      const w = 8 + Math.floor(rand() * 22 * depth);
      const height = H * (1 - top) * (0.4 + rand() * 0.9) * depth;
      const y = H - height;
      c.fillStyle = colour;
      c.fillRect(x, y, w, height);
      // Windows, a few of them lit in the district's colours.
      for (let wy = y + 3; wy < H - 2; wy += 4) {
        for (let wx = x + 2; wx < x + w - 2; wx += 3) {
          if (rand() < lit * 0.35) {
            c.fillStyle = ['#ff6be6', '#7ff8ff', '#ffd76a', '#b78cff'][Math.floor(rand() * 4)];
            c.globalAlpha = 0.5 + rand() * 0.5;
            c.fillRect(wx, wy, 1, 2);
            c.globalAlpha = 1;
          }
        }
      }
      // Now and then a sign down the side of a tower.
      if (rand() < 0.25 * depth) {
        c.fillStyle = rand() < 0.5 ? '#ff2bd6' : '#00f0ff';
        c.fillRect(x + w - 2, y + 6, 2, Math.min(height - 10, 18 + rand() * 30));
      }
      x += w + Math.floor(rand() * 3);
    }
  }
  // The spire, up through the middle.
  c.fillStyle = '#05020a';
  c.fillRect(W / 2 - 3, H * 0.08, 6, H);
  for (let y = H * 0.1; y < H; y += 14) {
    c.fillStyle = '#7ff8ff';
    c.fillRect(W / 2 - 4, y, 8, 1);
  }
}

// --- The crack ----------------------------------------------------------------------------------

/** The crack's outline: a zigzag spine down the middle and a width that swells and tapers. */
const SPINE = Array.from({ length: 23 }, (_, i) => {
  const r = mulberry(100 + i);
  return { y: (i / 22) * H, x: W / 2 + (r() - 0.5) * 26 * Math.sin((i / 22) * Math.PI), w: 0.65 + r() * 0.35 };
});

function outline(t: number): [number, number][] {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  SPINE.forEach((p, i) => {
    const along = i / (SPINE.length - 1);
    const taper = Math.pow(Math.sin(along * Math.PI), 1.3);
    const breathe = 1 + 0.08 * Math.sin(t * 1.7 + i * 0.9);
    const half = 78 * open * taper * p.w * breathe + 0.5;
    const wobble = Math.sin(t * 2.3 + i * 1.7) * 1.2;
    left.push([p.x - half + wobble, p.y]);
    right.push([p.x + half + wobble, p.y]);
  });
  return [...left, ...right.reverse()];
}

function path(points: [number, number][]): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

interface Spark { x: number; y: number; vx: number; vy: number; life: number; colour: string }
const sparks: Spark[] = [];
const drops = Array.from({ length: 60 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 3 + Math.random() * 3 }));

function frame(now: number): void {
  const t = now / 1000;
  open += (target - open) * 0.02;
  g.clearRect(0, 0, W, H);
  const shape = outline(t);

  // A faint stain on the sky round it.
  const aura = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, H * 0.55);
  aura.addColorStop(0, `rgba(255, 43, 214, ${0.16 * open})`);
  aura.addColorStop(1, 'rgba(255, 43, 214, 0)');
  g.fillStyle = aura;
  g.fillRect(0, 0, W, H);

  // The city through the crack, with rain falling across it.
  g.save();
  path(shape);
  g.clip();
  g.drawImage(city, 0, 0);
  g.fillStyle = 'rgba(191, 239, 255, .45)';
  for (const d of drops) {
    d.y += d.v;
    d.x -= d.v * 0.15;
    if (d.y > H) {
      d.y = -6;
      d.x = Math.random() * W;
    }
    g.fillRect(Math.round(d.x), Math.round(d.y), 1, 4);
  }
  g.restore();

  // The burning edge: a wide magenta glow, a cyan line, a white-hot core.
  g.lineJoin = 'round';
  for (const [width, colour, blur] of [[7, 'rgba(255, 43, 214, .55)', 14], [3, 'rgba(0, 240, 255, .9)', 6], [1, '#ffffff', 0]] as const) {
    path(shape);
    g.shadowColor = colour;
    g.shadowBlur = blur;
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke();
  }
  g.shadowBlur = 0;

  // Sparks thrown off the edges, square like everything in this world.
  if (Math.random() < 0.6 * open) {
    const [x, y] = shape[Math.floor(Math.random() * shape.length)];
    sparks.push({ x, y, vx: (x < W / 2 ? -1 : 1) * (0.3 + Math.random()), vy: -0.2 - Math.random() * 0.6, life: 1, colour: Math.random() < 0.5 ? '#ff6be6' : '#7ff8ff' });
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.x += s.vx;
    s.y += s.vy;
    s.vy += 0.02;
    s.life -= 0.015;
    if (s.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    g.globalAlpha = s.life;
    g.fillStyle = s.colour;
    g.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
  }
  g.globalAlpha = 1;

  // Now and then the picture slips: a band of it jumps sideways for a frame.
  if (Math.random() < 0.04) {
    const y = Math.floor(Math.random() * H);
    const h = 2 + Math.floor(Math.random() * 10);
    const band = g.getImageData(0, y, W, h);
    g.clearRect(0, y, W, h);
    g.putImageData(band, Math.round((Math.random() - 0.5) * 16), y);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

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
