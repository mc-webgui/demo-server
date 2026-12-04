import { onLanguage, t } from './i18n';
import './i18n-orbit';
import { Live } from './live';
import { fitScreen } from './screen';

/*
 * The planet under the observation deck, drawn on a canvas: oceans and continents made of noise,
 * clouds that drift faster than the ground turns, a terminator with the night side's cities
 * lit, a haze at the limb and a glow of atmosphere around it. On the night side, faintly, the
 * grid it is all laid out on: it is a web page, after all.
 *
 * Everything that does not move is worked out once: the textures, and for every pixel of the
 * disc where on the globe it looks and how the sun falls on it. A frame is then a lookup per
 * pixel, at half the screen's resolution and ten frames a second.
 */

fitScreen('#sky', 1024, 1024);
new Live('planet');
const $ = (id: string) => document.getElementById(id)!;

const W = 512;
const H = 512;
/**
 * The disc: its centre and radius in the drawing's pixels. The whole globe and the glow round
 * it fit inside the drawing, so from anywhere on the deck it is a planet, never a picture with
 * a cut edge.
 */
const CX = 256;
const CY = 256;
const R = 230;
/** How far the north pole leans toward the viewer. */
const TILT = 0.26;
const TW = 1024;
const TH = 512;
/** One turn of the ground in about ten minutes; the clouds go round a little faster. */
const TURN_MS = 600_000;
const CLOUD_SPEED = 1.35;

// --- Noise -------------------------------------------------------------------------------------

const perm = new Uint8Array(512);
{
  let seed = 7777;
  const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 8) / 16777216;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}

function hash(x: number, y: number, z: number): number {
  return perm[(perm[(perm[x & 255] + y) & 255] + z) & 255] / 255;
}

function noise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const a = hash(xi, yi, zi), b = hash(xi + 1, yi, zi), c = hash(xi, yi + 1, zi), d = hash(xi + 1, yi + 1, zi);
  const e = hash(xi, yi, zi + 1), f = hash(xi + 1, yi, zi + 1), g = hash(xi, yi + 1, zi + 1), h = hash(xi + 1, yi + 1, zi + 1);
  const x1 = a + (b - a) * u, x2 = c + (d - c) * u, x3 = e + (f - e) * u, x4 = g + (h - g) * u;
  const y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v;
  return y1 + (y2 - y1) * w;
}

function fbm(x: number, y: number, z: number, octaves: number): number {
  let sum = 0, amp = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y, z) * amp;
    total += amp;
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 3.7;
    z = z * 2.03 + 9.2;
    amp *= 0.5;
  }
  return sum / total;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// --- Textures ----------------------------------------------------------------------------------

const landR = new Uint8Array(TW * TH);
const landG = new Uint8Array(TW * TH);
const landB = new Uint8Array(TW * TH);
const water = new Uint8Array(TW * TH);
const cities = new Uint8Array(TW * TH);
const clouds = new Uint8Array(TW * TH);

function textures(): void {
  const SEA = 0.5;
  for (let ty = 0; ty < TH; ty++) {
    const lat = (0.5 - (ty + 0.5) / TH) * Math.PI;
    const cl = Math.cos(lat), sl = Math.sin(lat);
    for (let tx = 0; tx < TW; tx++) {
      const lon = ((tx + 0.5) / TW - 0.5) * Math.PI * 2;
      const px = cl * Math.sin(lon), py = sl, pz = cl * Math.cos(lon);
      const o = ty * TW + tx;
      // Continents: noise, warped a little so coasts curl.
      const wx = fbm(px * 1.4 + 5, py * 1.4, pz * 1.4, 2) - 0.5;
      const wy = fbm(px * 1.4, py * 1.4 + 9, pz * 1.4, 2) - 0.5;
      const h = fbm(px * 1.7 + wx * 1.1, py * 1.7 + wy * 1.1, pz * 1.7, 6);
      const wet = fbm(px * 2.6 + 30, py * 2.6, pz * 2.6, 2);
      const ice = smooth(1.2, 1.32, Math.abs(lat) + (fbm(px * 4, py * 4, pz * 4, 2) - 0.5) * 0.35);
      let r: number, g: number, b: number;
      if (h < SEA) {
        const d = smooth(SEA - 0.16, SEA, h);
        const shelf = smooth(SEA - 0.07, SEA, h);
        r = mix(5, 22, d) + shelf * 12;
        g = mix(24, 74, d) + shelf * 30;
        b = mix(60, 124, d) + shelf * 18;
        water[o] = 1;
      } else {
        const e = smooth(SEA, 0.78, h);
        const dry = smooth(0.42, 0.62, wet) * (1 - Math.abs(lat) / 1.2);
        // From green lowlands, through dry plains, to rock and snow on the peaks.
        r = mix(mix(48, 152, dry), 118, smooth(0.45, 0.9, e));
        g = mix(mix(86, 128, dry), 108, smooth(0.45, 0.9, e));
        b = mix(mix(46, 86, dry), 98, smooth(0.45, 0.9, e));
        const snow = smooth(0.72, 0.8, h);
        r = mix(r, 236, snow);
        g = mix(g, 240, snow);
        b = mix(b, 246, snow);
        // Lights where people live: lowlands, in clusters, along the coasts most of all.
        const cluster = fbm(px * 6 + 50, py * 6, pz * 6, 3);
        const town = noise(px * 90, py * 90, pz * 90);
        const coast = 1 - smooth(SEA, SEA + 0.08, h) * 0.6;
        const lit = smooth(0.48, 0.66, cluster) * smooth(0.55, 0.85, town) * coast * (1 - e) * (1 - ice);
        cities[o] = Math.min(255, lit * 420);
      }
      r = mix(r, 232, ice);
      g = mix(g, 240, ice);
      b = mix(b, 248, ice);
      if (ice > 0.5) water[o] = 0;
      landR[o] = r;
      landG[o] = g;
      landB[o] = b;
      // Clouds: bands along the latitudes, broken up, thinner over the poles.
      const qx = noise(px * 3 + 40, py * 3, pz * 3) - 0.5;
      const qy = noise(px * 3, py * 3 + 40, pz * 3) - 0.5;
      const c = fbm(px * 3.2 + qx * 1.6 + 11, py * 5.5 + qy * 1.6, pz * 3.2, 5);
      const streak = fbm(px * 9 + qx * 3, py * 20, pz * 9, 2);
      clouds[o] = smooth(0.52, 0.66, c * 0.82 + streak * 0.22) * 235 * (1 - Math.abs(lat) / 2.4);
    }
  }
}

// --- The disc ----------------------------------------------------------------------------------

const LIGHT = (() => {
  const v = [-0.86, 0.32, 0.3];
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / l);
})();
const HALF = (() => {
  const v = [LIGHT[0], LIGHT[1], LIGHT[2] + 1];
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / l);
})();

const pix: number[] = [];
const uBase: number[] = [];
const vOff: number[] = [];
const vFrac: number[] = [];
const diffuse: number[] = [];
const specular: number[] = [];
const haze: number[] = [];
const edge: number[] = [];
const latGrid: number[] = [];
const lonBase: number[] = [];

function disc(): void {
  const ct = Math.cos(TILT), st = Math.sin(TILT);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x + 0.5 - CX) / R;
      const ny = -(y + 0.5 - CY) / R;
      const rr = nx * nx + ny * ny;
      if (rr > 1) continue;
      const nz = Math.sqrt(1 - rr);
      // Into the globe's own frame, undoing the tilt.
      const by = ny * ct + nz * st;
      const bz = -ny * st + nz * ct;
      const lat = Math.asin(Math.max(-1, Math.min(1, by)));
      const lon = Math.atan2(nx, bz);
      pix.push((y * W + x) * 4);
      uBase.push((lon / (Math.PI * 2) + 0.5) * TW - 0.5 + TW);
      const v = Math.max(0, (0.5 - lat / Math.PI) * TH - 0.5);
      vOff.push(Math.min(TH - 1, Math.floor(v)) * TW);
      vFrac.push(v - Math.floor(v));
      diffuse.push(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      specular.push(Math.pow(Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]), 60));
      haze.push(Math.pow(1 - nz, 2.2));
      edge.push(Math.min(1, (1 - Math.sqrt(rr)) * R * 1.5));
      // How close it is to a line of latitude every fifteen degrees.
      const g = (lat / Math.PI) * 12;
      latGrid.push(smooth(0.46, 0.5, Math.abs(g - Math.floor(g) - 0.5)));
      lonBase.push(lon);
    }
  }
}

/** The glow of air beyond the limb, bright on the day side, drawn once at full size. */
function glow(): void {
  const canvas = $('glow') as HTMLCanvasElement;
  const g = canvas.getContext('2d')!;
  const cx = CX * 2, cy = CY * 2, r = R * 2;
  const ring = g.createRadialGradient(cx, cy, r * 0.97, cx, cy, r * 1.1);
  ring.addColorStop(0, 'rgba(140, 210, 255, 0.85)');
  ring.addColorStop(0.25, 'rgba(90, 170, 255, 0.45)');
  ring.addColorStop(1, 'rgba(60, 120, 255, 0)');
  g.fillStyle = ring;
  g.fillRect(0, 0, canvas.width, canvas.height);
  // Fainter where the sun does not reach.
  g.globalCompositeOperation = 'destination-out';
  const shade = g.createLinearGradient(cx - r * 0.7, cy - r * 0.5, cx + r * 0.8, cy + r * 0.2);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(0.55, 'rgba(0, 0, 0, 0.2)');
  shade.addColorStop(1, 'rgba(0, 0, 0, 0.85)');
  g.fillStyle = shade;
  g.fillRect(0, 0, canvas.width, canvas.height);
}

// --- Frames ------------------------------------------------------------------------------------

const canvas = $('planet') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const image = ctx.createImageData(W, H);
const out = image.data;

function frame(now: number): void {
  const turn = (now % TURN_MS) / TURN_MS;
  const rot = turn * TW;
  const rotC = ((now * CLOUD_SPEED) % TURN_MS) / TURN_MS * TW + TW * 0.37;
  const angle = turn * Math.PI * 2;
  for (let i = 0; i < pix.length; i++) {
    // The ground is sampled between texels, so coasts stay smooth up close.
    let u = (uBase[i] + rot) % TW;
    const u0 = u | 0;
    const fu = u - u0;
    const u1 = u0 + 1 === TW ? 0 : u0 + 1;
    const row = vOff[i];
    const row2 = row + TW < TW * TH ? row + TW : row;
    const fv = vFrac[i];
    const o = row + u0;
    const a = row + u0, b1 = row + u1, c = row2 + u0, e = row2 + u1;
    const wa = (1 - fu) * (1 - fv), wb = fu * (1 - fv), wc = (1 - fu) * fv, we = fu * fv;
    u = (uBase[i] + rotC) % TW;
    const k0 = u | 0;
    const k1 = k0 + 1 === TW ? 0 : k0 + 1;
    const ku = u - k0;
    const ca = ((clouds[row + k0] * (1 - ku) + clouds[row + k1] * ku) * (1 - fv)
      + (clouds[row2 + k0] * (1 - ku) + clouds[row2 + k1] * ku) * fv) / 255;
    const d = diffuse[i];
    const lit = 0.035 + 1.08 * Math.max(0, d) ** 0.85;
    let r = (landR[a] * wa + landR[b1] * wb + landR[c] * wc + landR[e] * we) * lit;
    let g = (landG[a] * wa + landG[b1] * wb + landG[c] * wc + landG[e] * we) * lit;
    let b = (landB[a] * wa + landB[b1] * wb + landB[c] * wc + landB[e] * we) * lit;
    if (water[o]) {
      const s = specular[i] * 230 * (1 - ca);
      r += s;
      g += s;
      b += s * 0.95;
    }
    // Clouds catch the light, and a little of the sunset on the terminator.
    const cl = Math.max(0.02, lit);
    r = r * (1 - ca) + 246 * cl * ca;
    g = g * (1 - ca) + 248 * cl * ca;
    b = b * (1 - ca) + 255 * cl * ca;
    const dusk = Math.exp(-(((d + 0.01) / 0.07) ** 2)) * (0.35 + ca * 0.65);
    r += 34 * dusk;
    g += 11 * dusk;
    // The night side: cities, and the faint grid the page is laid out on.
    const night = 1 - smooth(-0.16, 0.04, d);
    if (night > 0) {
      const city = Math.min(1, (cities[o] / 255) * 1.4) * night * (1 - ca * 0.85);
      r += 255 * city;
      g += 182 * city;
      b += 96 * city;
      const lg = (lonBase[i] + angle) / (Math.PI * 2) * 24;
      const lonLine = smooth(0.46, 0.5, Math.abs(lg - Math.floor(lg) - 0.5));
      const line = Math.max(latGrid[i], lonLine) * night * 0.2 * (1 - haze[i]);
      r += 30 * line;
      g += 150 * line;
      b += 190 * line;
    }
    // Haze toward the limb, blue where it is lit.
    const hz = haze[i];
    const air = 0.12 + Math.max(0, d) * 1.1;
    r = r * (1 - hz) + 90 * air * hz;
    g = g * (1 - hz) + 165 * air * hz;
    b = b * (1 - hz) + 255 * air * hz;
    const p = pix[i];
    out[p] = r;
    out[p + 1] = g;
    out[p + 2] = b;
    out[p + 3] = 255 * edge[i];
  }
  ctx.putImageData(image, 0, 0);
  marker(angle);
}

/** Where Brightwater is on the globe: the brightest town in the northern lowlands, found once. */
const HOME = { lat: 0.62, lon: 0.9 };

function findHome(): void {
  let best = -1;
  for (let ty = Math.floor(TH * 0.25); ty < TH * 0.36; ty++) {
    for (let tx = 0; tx < TW; tx++) {
      const o = ty * TW + tx;
      if (!water[o] && cities[o] > best) {
        best = cities[o];
        HOME.lat = (0.5 - (ty + 0.5) / TH) * Math.PI;
        HOME.lon = ((tx + 0.5) / TW - 0.5) * Math.PI * 2;
      }
    }
  }
}
const markerEl = $('marker');

function marker(angle: number): void {
  const lon = HOME.lon - angle;
  const bx = Math.cos(HOME.lat) * Math.sin(lon);
  const by = Math.sin(HOME.lat);
  const bz = Math.cos(HOME.lat) * Math.cos(lon);
  const ny = by * Math.cos(TILT) - bz * Math.sin(TILT);
  const nz = by * Math.sin(TILT) + bz * Math.cos(TILT);
  const x = (CX + bx * R) * 2;
  const y = (CY - ny * R) * 2;
  const shown = nz > 0.15;
  markerEl.classList.toggle('hidden', !shown);
  markerEl.style.transform = `translate(${x - 8}px, ${y - 12}px)`;
}

function render(): void {
  $('home').textContent = t('planet.home');
}
render();
onLanguage(render);

// The textures take a moment: the screen fades in once they are ready.
setTimeout(() => {
  textures();
  findHome();
  disc();
  glow();
  let last = 0;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    if (now - last < 95) return;
    last = now;
    frame(Date.now());
  };
  frame(Date.now());
  $('sky').classList.add('ready');
  requestAnimationFrame(loop);
}, 30);
