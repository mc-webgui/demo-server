import { gameAsset } from '@webgui/client';
import { onLanguage, t } from './i18n';
import { isOrbit } from './i18n-orbit';
import { Live, type World } from './live';
import { fitScreen } from './screen';

// The manifest on the hub wall: Iris, whoever is aboard right now, and how the station is.
fitScreen('#panel', 476, 280);
const live = new Live('crew');
const $ = (id: string) => document.getElementById(id)!;

const SHOWN = 5;
/** One turn around the planet, in real minutes: geostationary, so one sidereal day. */
const PERIOD_MIN = 1436;
const EPOCH = Date.UTC(2026, 0, 1);

function el(tag: string, cls: string, text = ''): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}

/** A player's face from one of the game's default skins, picked by name so it stays the same. */
function face(name: string): HTMLElement {
  const box = el('span', 'face');
  const skins = ['steve', 'alex', 'ari', 'efe', 'kai', 'makena', 'noor', 'sunny', 'zuri'];
  const index = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % skins.length;
  const url = gameAsset(`minecraft:textures/entity/player/wide/${skins[index]}.png`);
  if (url) {
    box.style.backgroundImage = `url("${url}"), url("${url}")`;
    box.style.backgroundSize = '128px 128px';
    box.style.backgroundPosition = '-80px -16px, -16px -16px';
  }
  return box;
}

let shown = '';

function renderCrew(force = false): void {
  const w = live.world as World | null;
  const aboard = (w?.online ?? []).filter((p) => isOrbit(p.pos?.world));
  // Positions come in all the time; the list is redrawn only when who is aboard changes.
  const key = aboard.map((p) => p.uuid).join();
  if (key === shown && !force) return;
  shown = key;
  const iris = el('li', '');
  iris.append(el('span', 'iris'), el('span', 'who', t('holo.name')), el('span', 'role', t('crew.iris')));
  const rows = aboard.slice(0, SHOWN - 1).map((p) => {
    const li = el('li', '');
    li.append(face(p.name), el('span', 'who', p.name), el('span', 'role', t('crew.guest')));
    return li;
  });
  $('crew').replaceChildren(iris, ...rows);
  const extra = aboard.length - rows.length;
  $('more').textContent = aboard.length === 0 ? t('crew.nobody') : extra > 0 ? `+${extra}` : '';
}

function renderStats(): void {
  const now = Date.now();
  // Station-keeping: the altitude drifts by a few hundred metres and is nudged back.
  const altitude = 35786 + Math.sin(now / 600_000) * 0.4;
  const orbits = Math.floor((now - EPOCH) / (PERIOD_MIN * 60_000));
  const rows: [string, string | HTMLElement][] = [
    [t('crew.altitude'), t('crew.km', { n: altitude.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/, ' ') })],
    [t('crew.period'), t('crew.hm', { h: 23, m: 56 })],
    [t('crew.orbits'), orbits.toLocaleString('en-US').replace(/,/g, ' ')],
    [t('crew.sleepers'), t('crew.sleepers.n', { n: 6 })],
    ['O₂', `${(20.9 + Math.sin(now / 47_000) * 0.05).toFixed(2)} %`],
  ];
  const life = el('span', 'ok');
  life.append(el('span', 'dot'), t('crew.nominal'));
  rows.push([t('crew.life'), life]);
  $('stats').replaceChildren(...rows.flatMap(([k, v]) => {
    const dd = el('dd', '');
    dd.append(v);
    return [el('dt', '', k), dd];
  }));
}

function tick(): void {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  $('clock').innerHTML = `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}<small>:${p(d.getUTCSeconds())}</small>`;
}

function render(): void {
  $('title').textContent = t('crew.title');
  $('station').textContent = t('orbit.station.full');
  $('time-label').textContent = t('crew.time');
  $('aboard').textContent = t('crew.aboard');
  $('status').textContent = t('crew.status');
  renderCrew(true);
  renderStats();
}

render();
tick();
setInterval(tick, 1000);
setInterval(renderStats, 5000);
live.on('world', () => renderCrew());
onLanguage(render);
