import '@fontsource/exo-2/latin-700.css';
import '@fontsource/exo-2/cyrillic-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/cyrillic-400.css';
import '@fontsource/manrope/latin-300.css';
import '@fontsource/manrope/cyrillic-300.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/cyrillic-600.css';
import { clientStore, hideVanilla, onWebGUIEvent } from '@webgui/client';
import './cinema.css';
import { t } from './i18n';
import { h } from './kit';

/**
 * The crossings between the worlds, drawn over the game on the HUD page. The game server times
 * them: it moves the player and says which phase each crossing is in, and this page draws what
 * the player sees meanwhile. The HUD page lives on across the change of world, so one crossing's
 * picture runs unbroken from one world into the next.
 *
 *   rift   fall → arrive         the village tears open; a glitch, black, a boot-up, the city
 *   lift   ready → go → whiteout → arrive (or abort)
 *                                letterbox, a countdown, the telemetry of the climb, white
 *   cryo   sleep → wake          frost and a slowing heart, eyes closing; eyes opening at home
 */

const root = h('div', { id: 'cinema' });
document.body.append(root);

// The HUD is zoomed to the game's GUI scale; the crossings are laid out for a 1080-pixel-high
// screen and scale with the window instead, through one unit.
function unit(): void {
  const zoom = Number(document.documentElement.style.getPropertyValue('zoom')) || 1;
  root.style.setProperty('--u', `${innerHeight / 1080 / zoom}px`);
}
unit();
addEventListener('resize', unit);

/** Hides the game's own HUD while a crossing is on screen, so the picture is clean. */
let hidden = false;
function quiet(on: boolean): void {
  if (on === hidden) return;
  hidden = on;
  hideVanilla(on ? ['hotbar', 'health', 'effects', 'crosshair', 'actionbar', 'title'] : []);
  document.body.classList.toggle('cinematic', on);
}

let timers: number[] = [];
let frames: (() => void)[] = [];
function later(ms: number, fn: () => void): void {
  timers.push(window.setTimeout(fn, ms));
}
/** Runs `fn` every animation frame with the seconds since it started, until the scene is cleared. */
function animate(fn: (s: number) => boolean | void): void {
  const start = performance.now();
  let id = 0;
  const step = (now: number) => {
    if (fn((now - start) / 1000) === false) return;
    id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  frames.push(() => cancelAnimationFrame(id));
}
function clear(): void {
  for (const id of timers) clearTimeout(id);
  for (const stop of frames) stop();
  timers = [];
  frames = [];
  root.replaceChildren();
  root.className = '';
  unit();
}
function end(ms: number): void {
  later(ms, () => {
    clear();
    quiet(false);
  });
}

/** A big caption for a new place: its name over a line, and what it is under it. */
function titleCard(theme: string, name: string, sub: string, ms = 4200): void {
  const card = h('div', { class: 'title-card ' + theme },
    h('div', { class: 'tc-name' }, name),
    h('div', { class: 'tc-line' }),
    h('div', { class: 'tc-sub' }, sub));
  root.append(card);
  later(ms, () => card.classList.add('out'));
  later(ms + 900, () => card.remove());
}

// --- The rift -----------------------------------------------------------------------------------

const MARKUP = ['<div class="sky">', '</village>', '<world seed="7777">', 'display: none;', '<canvas>',
  'transform: skew(40deg)', '404', '<script src="neon.js">', 'z-index: 9999', 'opacity: 0', '<body>',
  'rgba(255,0,170,.8)', '@keyframes tear', '</html>', 'filter: hue-rotate(300deg)'];

function riftFall(): void {
  clear();
  quiet(true);
  root.className = 'rift';
  const canvas = h('canvas');
  const veil = h('div', { class: 'veil' });
  const words = h('div', { class: 'words' });
  root.append(canvas, words, veil);
  const g = canvas.getContext('2d')!;
  animate((s) => {
    const w = (canvas.width = Math.ceil(innerWidth / 3));
    const hh = (canvas.height = Math.ceil(innerHeight / 3));
    const power = Math.min(1, s / 2.1);
    g.clearRect(0, 0, w, hh);
    // Tears: bands of the picture pushed sideways, in the two colours of the other side.
    const bands = Math.floor(4 + power * 26);
    for (let i = 0; i < bands; i++) {
      const y = Math.random() * hh;
      const bh = 1 + Math.random() * (3 + power * 14);
      const shift = (Math.random() - 0.5) * 60 * power;
      g.fillStyle = Math.random() < 0.5 ? `rgba(255,0,170,${0.25 + power * 0.5})` : `rgba(0,240,255,${0.25 + power * 0.5})`;
      g.fillRect(Math.max(0, shift), y, w * (0.2 + Math.random() * 0.8), bh);
      if (Math.random() < 0.3) {
        g.fillStyle = `rgba(0,0,0,${0.4 + power * 0.5})`;
        g.fillRect(0, y + bh, w, bh * 0.6);
      }
    }
    // Static, thickening.
    const dots = Math.floor(power * 1400);
    for (let i = 0; i < dots; i++) {
      const v = Math.random() < 0.5 ? 255 : 0;
      g.fillStyle = `rgba(${v},${v},${v},${0.15 + power * 0.4})`;
      g.fillRect(Math.random() * w, Math.random() * hh, 1, 1);
    }
    veil.style.opacity = String(Math.max(0, Math.min(1, (s - 1.1) / 1.1)));
    canvas.style.transform = `translateX(${(Math.random() - 0.5) * 10 * power}px)`;
    return s < 8;
  });
  // Bits of the page the world is made of, showing through.
  for (let i = 0; i < 16; i++) {
    later(250 + i * 120, () => {
      const el = h('span', { style: { left: `${5 + Math.random() * 80}%`, top: `${5 + Math.random() * 85}%` } },
        MARKUP[Math.floor(Math.random() * MARKUP.length)]);
      words.append(el);
      later(500 + Math.random() * 500, () => el.remove());
    });
  }
}

function riftArrive(): void {
  clear();
  quiet(true);
  root.className = 'rift arrive';
  const black = h('div', { class: 'black' });
  const boot = h('div', { class: 'boot' });
  root.append(black, boot);
  const lines = [t('cine.boot.1'), t('cine.boot.2'), t('cine.boot.3'), t('cine.boot.4'), t('cine.boot.5')];
  lines.forEach((line, i) => later(150 + i * 380, () => {
    boot.append(h('div', { class: i === lines.length - 1 ? 'ok' : '' }, line));
  }));
  // The city comes in through the cracks, once the game has had time to load it.
  later(2500, () => {
    boot.classList.add('out');
    black.classList.add('open');
  });
  later(3350, () => {
    black.remove();
    boot.remove();
    titleCard('neon', t('cine.neon.name'), t('cine.neon.sub'));
  });
  end(8600);
}

// --- The lift -----------------------------------------------------------------------------------

/** The heights of the shaft the climb runs between, as the plugin has them. */
const BOTTOM = 64;
const TOP = 286;
const GEO_KM = 35786;

const LAYERS: [number, string][] = [
  [12, 'cine.lift.troposphere'],
  [50, 'cine.lift.stratosphere'],
  [100, 'cine.lift.karman'],
  [400, 'cine.lift.leo'],
  [GEO_KM, 'cine.lift.geo'],
];

/** How high the capsule is, in kilometres, from the player's height in the shaft. */
function altitude(): number {
  const y = clientStore.get()?.pos?.y ?? BOTTOM;
  const f = Math.max(0, Math.min(1, (y - BOTTOM) / (TOP - BOTTOM)));
  // Slow off the pad, then faster and faster: most of the way is out in space.
  return GEO_KM * Math.pow(f, 3.2);
}

let liftEls: { alt: HTMLElement; speed: HTMLElement; pressure: HTMLElement; layer: HTMLElement; marker: HTMLElement } | null = null;

function liftReady(): void {
  clear();
  quiet(true);
  root.className = 'lift';
  const alt = h('b', {}, '0');
  const speed = h('b', {}, '0');
  const pressure = h('b', {}, '101.3');
  const layer = h('div', { class: 'layer' }, t('cine.lift.ground'));
  const marker = h('i', { class: 'marker' });
  const gauge = h('div', { class: 'gauge' }, marker,
    ...LAYERS.map(([km, key]) => h('div', { class: 'tick', style: { bottom: gaugeAt(km) + '%' } }, h('span', {}, t(key)))));
  root.append(
    h('div', { class: 'bar top' },
      h('div', { class: 'id' }, t('cine.lift.capsule')),
      h('div', { class: 'rec' }, h('i'), 'LIVE')),
    h('div', { class: 'bar bottom' },
      h('div', { class: 'tel' }, h('span', {}, t('cine.lift.alt')), alt, h('small', {}, ' km')),
      h('div', { class: 'tel' }, h('span', {}, t('cine.lift.speed')), speed, h('small', {}, ' km/s')),
      h('div', { class: 'tel' }, h('span', {}, t('cine.lift.pressure')), pressure, h('small', {}, ' kPa')),
      layer),
    gauge,
    h('div', { class: 'count', id: 'count' }));
  liftEls = { alt, speed, pressure, layer, marker };
  // The plugin beeps at half a second, one and a half and two and a half: three, two, one.
  ['3', '2', '1'].forEach((n, i) => later(500 + i * 1000, () => count(n)));
}

function count(text: string): void {
  const el = root.querySelector<HTMLElement>('#count');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function gaugeAt(km: number): number {
  // A log scale, so the atmosphere is not a sliver at the bottom.
  return (Math.log10(1 + km) / Math.log10(1 + GEO_KM)) * 100;
}

function liftGo(): void {
  if (!liftEls) liftReady();
  count(t('cine.lift.go'));
  let last = altitude();
  let lastAt = performance.now();
  let shown = 0;
  animate(() => {
    const els = liftEls;
    if (!els) return false;
    const km = altitude();
    const now = performance.now();
    const dt = (now - lastAt) / 1000;
    if (dt > 0.2) {
      // The speed the numbers show, smoothed: the game moves in ticks.
      const v = (km - last) / dt;
      shown = shown * 0.6 + v * 0.4;
      last = km;
      lastAt = now;
    }
    els.alt.textContent = km < 100 ? km.toFixed(1) : Math.round(km).toLocaleString('en').replace(/,/g, ' ');
    const speed = Math.max(0, shown);
    els.speed.textContent = speed < 10 ? speed.toFixed(2) : Math.round(speed).toLocaleString('en').replace(/,/g, ' ');
    els.pressure.textContent = (101.3 * Math.exp(-km / 8.5)).toFixed(km < 30 ? 1 : 3);
    els.marker.style.bottom = gaugeAt(km) + '%';
    const layer = LAYERS.find(([top]) => km < top);
    els.layer.textContent = t(layer ? layer[1] : 'cine.lift.geo');
    // The sky darkens behind the letterbox as the air thins.
    root.style.setProperty('--space', String(Math.min(1, km / 120)));
  });
}

function liftWhiteout(): void {
  root.append(h('div', { class: 'white' }));
  quiet(true);
}

function liftArrive(): void {
  clear();
  quiet(true);
  liftEls = null;
  root.className = 'lift arrive';
  const white = h('div', { class: 'white on' });
  root.append(white,
    h('div', { class: 'bar top out' }),
    h('div', { class: 'bar bottom out' }));
  later(80, () => white.classList.add('fade'));
  later(1200, () => titleCard('orbit', t('cine.orbit.name'), t('cine.orbit.sub')));
  end(6800);
}

function liftAbort(): void {
  liftEls = null;
  clear();
  quiet(false);
}

// --- Cryosleep ----------------------------------------------------------------------------------

/** The plugin's heartbeats, in seconds from the start: slower and slower. */
const BEATS = [0.3, 1.3, 2.5, 3.9, 5.5];

function cryoSleep(): void {
  clear();
  quiet(true);
  root.className = 'cryo';
  const frost = h('div', { class: 'frost' });
  const top = h('div', { class: 'lid top' });
  const bottom = h('div', { class: 'lid bottom' });
  const words = h('div', { class: 'sleep-words' });
  root.append(frost, top, bottom, words);
  for (const beat of BEATS) {
    later(beat * 1000, () => {
      frost.classList.remove('beat');
      void frost.offsetWidth;
      frost.classList.add('beat');
    });
  }
  // The eyes close: heavy, then heavier, then shut.
  const close = (pct: number, ms: number) => {
    top.style.transitionDuration = bottom.style.transitionDuration = ms + 'ms';
    top.style.height = bottom.style.height = pct + '%';
  };
  later(300, () => close(18, 900));
  later(1400, () => close(8, 500));
  later(2100, () => close(32, 1100));
  later(3300, () => close(22, 500));
  later(3900, () => close(51, 900));
  later(4400, () => {
    words.append(h('div', {}, t('cine.cryo.engaged')), h('div', { class: 'years' }, t('cine.cryo.years')));
  });
}

function cryoWake(): void {
  clear();
  quiet(true);
  root.className = 'cryo wake';
  const top = h('div', { class: 'lid top', style: { height: '51%' } });
  const bottom = h('div', { class: 'lid bottom', style: { height: '51%' } });
  const warm = h('div', { class: 'warm' });
  root.append(warm, top, bottom);
  const open = (pct: number, ms: number) => {
    top.style.transitionDuration = bottom.style.transitionDuration = ms + 'ms';
    top.style.height = bottom.style.height = pct + '%';
  };
  // A first look, too bright; shut; then awake.
  later(900, () => open(30, 700));
  later(1700, () => open(51, 250));
  later(2200, () => open(12, 900));
  later(3300, () => open(46, 200));
  later(3600, () => open(0, 1400));
  later(3800, () => warm.classList.add('fade'));
  later(4300, () => titleCard('village', t('cine.home.name'), t('cine.home.sub')));
  end(9500);
}

// --- Wiring -------------------------------------------------------------------------------------

const SCENES: Record<string, () => void> = {
  'rift:fall': riftFall,
  'rift:arrive': riftArrive,
  'lift:ready': liftReady,
  'lift:go': liftGo,
  'lift:whiteout': liftWhiteout,
  'lift:arrive': liftArrive,
  'lift:abort': liftAbort,
  'cryo:sleep': cryoSleep,
  'cryo:wake': cryoWake,
};

onWebGUIEvent<unknown>('demo:transition', (detail) => {
  const data = (typeof detail === 'string' ? JSON.parse(detail) : detail) as { kind?: string; phase?: string };
  SCENES[`${data?.kind}:${data?.phase}`]?.();
});
