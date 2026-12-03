import { loadGameFont } from '@webgui/client';
import { onLanguage, t } from './i18n';
import { face, h } from './kit';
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
const PAD = 70;

let myUuid = '';
live.on('me', (me) => (myUuid = me.uuid));

let project = (x: number, z: number) => [W / 2 + x, H / 2 + z];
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

function layOut(w: World): void {
  const key = w.stations.map((s) => s.id + s.x + s.z).join() + document.documentElement.lang;
  if (key === stationsKey || !w.stations.length) return;
  stationsKey = key;
  const xs = w.stations.map((s) => s.x);
  const zs = w.stations.map((s) => s.z);
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const scale = Math.min((W - PAD * 2) / Math.max(1, maxX - minX), (H - PAD * 2 - 30) / Math.max(1, maxZ - minZ));
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  // North is up, as on the game's own maps.
  project = (x, z) => [W / 2 + (x - cx) * scale, H / 2 + 20 + (z - cz) * scale];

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
  const order = ['guide', 'board', 'market', 'workshop', 'observatory', 'cliff', 'finale'];
  const points = order.map((id) => w.stations.find((s) => s.id === id)).filter(Boolean).map((s) => project(s!.x, s!.z).join(','));
  $('route').innerHTML = `<polyline points="${points.join(' ')}" fill="none" stroke="rgba(255,210,122,.45)" stroke-width="3" stroke-dasharray="8 8" stroke-linejoin="round"/>`;
}

function render(w: World): void {
  layOut(w);
  const seen = new Set<string>();
  for (const p of w.online) {
    if (!p.pos || p.pos.world !== 'minecraft:overworld') continue;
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

words();
live.on('world', render);
onLanguage(words);
