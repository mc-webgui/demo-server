import { loadGameFont } from '@webgui/client';
import { onLanguage, t } from './i18n';
import { face, h } from './kit';
import { FIELDS, HILL, ISLETS, PIER, POND, ROADS, SQUARE, STREAM, rim } from './island';
import { Live, type World } from './live';
import { fitScreen } from './screen';

// Positions come from the game server through the backend about once a second; the page
// glides the faces between them.
fitScreen('.map', 800, 450);
// Labels are measured to keep them apart, so lay out again once the font that sizes them is in.
loadGameFont().then(() => words(), () => {});
const live = new Live('map');
const $ = (id: string) => document.getElementById(id)!;
const W = 800;
const H = 450;
/** The village's world; the other two are not on this map. */
const VILLAGE = 'minecraft:webgui_village';

// The whole island fills the map, north up as on the game's own maps.
const SCALE = 1.55;
const project = (x: number, z: number) => [W / 2 + 30 + x * SCALE, H / 2 + 14 + z * SCALE];
const pt = (x: number, z: number) => project(x, z).map((v) => v.toFixed(1)).join(',');

let myUuid = '';
live.on('me', (me) => (myUuid = me.uuid));

let stationsKey = '';
const markers = new Map<string, HTMLElement>();

function words(): void {
  $('title').textContent = t('map.title');
  $('sub').textContent = t('map.live');
  stationsKey = '';
  if (live.world) render(live.world);
}

type Box = { x: number; y: number; w: number; h: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** The island itself, drawn once: its rim with the rock under it, the fields, the pond, the roads. */
function land(): void {
  const outline = rim().map(([x, z]) => pt(x, z)).join(' ');
  const below = rim().map(([x, z]) => {
    const [px, py] = project(x, z);
    return `${px.toFixed(1)},${(py + 7).toFixed(1)}`;
  }).join(' ');
  const line = (points: [number, number][]) => points.map(([x, z]) => pt(x, z)).join(' ');
  const [hx, hy] = project(HILL.x, HILL.z);
  const [px, py] = project(POND.x, POND.z);
  const [sx, sy] = project(SQUARE.x, SQUARE.z);
  const box = ([x0, z0, x1, z1]: number[], fill: string) => {
    const [ax, ay] = project(x0, z0);
    const [bx, by] = project(x1 + 1, z1 + 1);
    return `<rect x="${ax}" y="${ay}" width="${bx - ax}" height="${by - ay}" fill="${fill}"/>`;
  };
  $('land').innerHTML = `
    <defs><clipPath id="isle"><polygon points="${outline}"/></clipPath></defs>
    ${ISLETS.map(([x, z, r]) => {
      const [ix, iy] = project(x, z);
      return `<ellipse cx="${ix}" cy="${iy + 3}" rx="${r * SCALE}" ry="${r * SCALE * 0.8}" fill="#3b2f2a"/>`
        + `<ellipse cx="${ix}" cy="${iy}" rx="${r * SCALE}" ry="${r * SCALE * 0.8}" fill="#4d8a3c"/>`;
    }).join('')}
    <polygon points="${below}" fill="#3b2f2a"/>
    <polygon points="${outline}" fill="#4f8f3d" stroke="#2c5a26" stroke-width="2"/>
    <g clip-path="url(#isle)" fill="none" stroke="rgba(255,255,255,.13)" stroke-width="1.5">
      ${[14, 26, 38, 50].map((r) => `<circle cx="${hx}" cy="${hy}" r="${r * SCALE}"/>`).join('')}
    </g>
    ${FIELDS.map((f) => box(f, '#8a6a3a')).join('')}
    ${box(PIER, '#9c7a4f')}
    <polyline points="${line(STREAM)}" fill="none" stroke="#4f8fe0" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="${px}" cy="${py}" r="${POND.r * SCALE}" fill="#4f8fe0"/>
    ${ROADS.map((r) => `<polyline points="${line(r)}" fill="none" stroke="#c8ad7c" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
    <circle cx="${sx}" cy="${sy}" r="${SQUARE.r * SCALE}" fill="#a9a9a0"/>`;
}

function layOut(world: World): void {
  const w = { ...world, stations: world.stations.filter((s) => !s.world || s.world === VILLAGE) };
  const key = w.stations.map((s) => s.id + s.x + s.z).join() + document.documentElement.lang;
  if (key === stationsKey || !w.stations.length) return;
  stationsKey = key;

  for (const el of document.querySelectorAll('.station, .label')) el.remove();
  // Stops a few steps apart, like the board and the square around it, share one marker.
  const marked: World['stations'] = [];
  for (const s of w.stations) {
    if (!marked.some((m) => Math.hypot(m.x - s.x, m.z - s.z) < 5)) marked.push(s);
  }
  const dots = marked.map((s) => project(s.x, s.z));
  const taken: Box[] = dots.map(([x, y]) => ({ x: x - 9, y: y - 9, w: 18, h: 18 }));
  marked.forEach((s, i) => {
    const [px, py] = dots[i];
    $('map').append(h('div', { class: 'station', style: { left: `${px}px`, top: `${py}px` } }));
    const label = h('div', { class: 'label' }, t('station.' + s.id));
    $('map').append(label);
    // Below the dot if that is free, else above, right or left: whichever clears the others.
    const lw = label.offsetWidth;
    const lh = label.offsetHeight;
    const spots: Box[] = [
      { x: px - lw / 2, y: py + 10, w: lw, h: lh },
      { x: px - lw / 2, y: py - 10 - lh, w: lw, h: lh },
      { x: px + 11, y: py - lh / 2, w: lw, h: lh },
      { x: px - 11 - lw, y: py - lh / 2, w: lw, h: lh },
    ];
    const spot = spots.find((b) => !taken.some((o) => overlaps(b, o))) ?? spots[0];
    taken.push(spot);
    label.style.left = `${spot.x}px`;
    label.style.top = `${spot.y}px`;
  });
  // The route, stop by stop, as a dashed line.
  const order = ['guide', 'board', 'market', 'workshop', 'observatory', 'rift'];
  const points = order.map((id) => w.stations.find((s) => s.id === id)).filter(Boolean).map((s) => project(s!.x, s!.z).join(','));
  $('route').innerHTML = `<polyline points="${points.join(' ')}" fill="none" stroke="rgba(255,210,122,.45)" stroke-width="3" stroke-dasharray="8 8" stroke-linejoin="round"/>`;
}

function render(w: World): void {
  layOut(w);
  const seen = new Set<string>();
  for (const p of w.online) {
    if (!p.pos || p.pos.world !== VILLAGE) continue;
    seen.add(p.uuid);
    let el = markers.get(p.uuid);
    if (!el) {
      const portrait = h('span', { class: 'face' });
      face(portrait, p.name, 24);
      el = h('div', { class: 'player' }, h('span', { class: 'tag' }), portrait);
      markers.set(p.uuid, el);
      $('map').append(el);
    }
    const [px, py] = project(p.pos.x, p.pos.z);
    el.style.left = `${Math.max(16, Math.min(W - 16, px))}px`;
    el.style.top = `${Math.max(40, Math.min(H - 8, py))}px`;
    el.classList.toggle('me', p.uuid === myUuid);
    el.querySelector('.tag')!.textContent = p.uuid === myUuid ? `${p.name} (${t('map.you')})` : p.name;
  }
  for (const [uuid, el] of markers) {
    if (!seen.has(uuid)) {
      el.remove();
      markers.delete(uuid);
    }
  }
}

land();
words();
live.on('world', render);
onLanguage(words);
