import { closeGui, playSound } from '@webgui/client';
import { languageKnown, message, onLanguage, t } from './i18n';
import { h, setUp } from './kit';
import { Live, type Me } from './live';
import './neon';
import './hack.css';

/**
 * The lock on the spire's gate. The backend deals the puzzle once the game server has seen a
 * decryptor in the player's pocket, and checks the answer: this page only turns the tiles.
 * A tile is a mask of the sides it joins, 1 north, 2 east, 4 south, 8 west.
 */
interface Puzzle {
  width: number;
  height: number;
  tiles: number[];
  entry: number;
  exit: number;
}

const DIRS = [
  { bit: 1, dx: 0, dy: -1, back: 4 },
  { bit: 2, dx: 1, dy: 0, back: 8 },
  { bit: 4, dx: 0, dy: 1, back: 1 },
  { bit: 8, dx: -1, dy: 0, back: 2 },
];

function turn(mask: number, times: number): number {
  let m = mask;
  for (let i = 0; i < ((times % 4) + 4) % 4; i++) m = ((m << 1) | (m >> 3)) & 15;
  return m;
}

/** The tiles the signal reaches from the left port, and whether it gets out on the right. */
function trace(p: Puzzle, turns: number[]): { lit: Set<number>; through: boolean } {
  const tiles = p.tiles.map((m, i) => turn(m, turns[i]));
  const lit = new Set<number>();
  const start = p.entry * p.width;
  if (!(tiles[start] & 8)) return { lit, through: false };
  lit.add(start);
  const queue = [start];
  let through = false;
  while (queue.length) {
    const i = queue.shift()!;
    const x = i % p.width;
    const y = Math.floor(i / p.width);
    if (x === p.width - 1 && y === p.exit && tiles[i] & 2) through = true;
    for (const d of DIRS) {
      if (!(tiles[i] & d.bit)) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || nx >= p.width || ny < 0 || ny >= p.height) continue;
      const j = ny * p.width + nx;
      if (lit.has(j) || !(tiles[j] & d.back)) continue;
      lit.add(j);
      queue.push(j);
    }
  }
  return { lit, through };
}

const SVG = 'http://www.w3.org/2000/svg';
const ENDS: Record<number, [number, number]> = { 1: [25, 0], 2: [50, 25], 4: [25, 50], 8: [0, 25] };

/** A tile's circuit as drawn before any turn: a trace to each side it joins and a node between. */
function circuit(mask: number): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 50 50');
  for (const layer of ['', 'core']) {
    for (const bit of [1, 2, 4, 8]) {
      if (!(mask & bit)) continue;
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', `M25 25 L${ENDS[bit][0]} ${ENDS[bit][1]}`);
      if (layer) path.setAttribute('class', layer);
      svg.append(path);
    }
  }
  const node = document.createElementNS(SVG, 'circle');
  node.setAttribute('cx', '25');
  node.setAttribute('cy', '25');
  node.setAttribute('r', '5');
  svg.append(node);
  return svg;
}

languageKnown().then(start);

function start(): void {
  setUp({ zoomTo: 960 });
  const live = new Live('hack');
  const $ = (id: string) => document.getElementById(id)!;
  let count = 0;
  const words = () => {
    $('title').textContent = t('hack.title');
    $('ice').textContent = t('hack.ice');
    $('task').textContent = t('hack.task');
    $('turns').textContent = t('hack.turns', { n: count });
  };
  words();
  onLanguage(words);
  $('wait-text').textContent = t('hack.connecting');
  $('close').addEventListener('click', () => closeGui());

  let puzzle: Puzzle | null = null;
  let turns: number[] = [];
  let sent = false;
  let began = 0;
  let asked = false;

  function log(text: string, kind = ''): void {
    $('log').append(h('div', { class: kind }, '> ' + text));
  }

  function result(kind: 'granted' | 'bad', title: string, sub: string): void {
    $('result').hidden = false;
    $('result').className = 'result ' + kind;
    $('r-title').textContent = title;
    $('r-title').className = 'r-title ' + (kind === 'granted' ? 'glow-green' : 'glow-red');
    $('r-sub').textContent = sub;
  }

  live.on('me', (me: Me) => {
    if (asked) return;
    asked = true;
    const step = me.steps[me.step]?.id;
    const hackAt = me.steps.findIndex((s) => s.id === 'hack');
    if (me.step > hackAt || me.finished) {
      $('wait').hidden = true;
      result('granted', t('hack.open'), t('hack.open.sub'));
      return;
    }
    if (step === 'hack') $('wait-text').textContent = t('hack.scanning');
    live.send({ type: 'hack-start' });
  });

  live.on('puzzle', (p: Puzzle) => {
    puzzle = p;
    turns = p.tiles.map(() => 0);
    count = 0;
    sent = false;
    began = Date.now();
    $('wait').hidden = true;
    $('result').hidden = true;
    log(t('hack.log.1'), 'ok');
    log(t('hack.log.2'));
    log(t('hack.log.3'), 'warn');
    playSound('minecraft:block.beacon.activate', { volume: 0.4, pitch: 1.6 });
    build();
  });

  function build(): void {
    const p = puzzle!;
    const board = $('board');
    board.style.gridTemplateColumns = `repeat(${p.width}, 50px)`;
    board.replaceChildren(...p.tiles.map((mask, i) => {
      const tile = h('div', { class: 'tile' }, circuit(mask));
      tile.addEventListener('click', () => rotate(i));
      return tile;
    }));
    // The ports sit level with their rows, just outside the grid.
    const row = (r: number) => `${r * 52 + 16}px`;
    $('board').parentElement!.querySelectorAll('.port').forEach((el) => el.remove());
    $('board').parentElement!.append(
      h('span', { class: 'port in', style: { top: row(p.entry) } }),
      h('span', { class: 'port out', id: 'out', style: { top: row(p.exit) } }));
    paint();
  }

  function rotate(i: number): void {
    if (!puzzle || sent) return;
    turns[i]++;
    count++;
    $('turns').textContent = t('hack.turns', { n: count });
    playSound('minecraft:block.stone_button.click_on', { volume: 0.25, pitch: 1.7 });
    paint();
  }

  function paint(): void {
    const p = puzzle!;
    const { lit, through } = trace(p, turns);
    $('board').querySelectorAll<HTMLElement>('.tile').forEach((tile, i) => {
      tile.classList.toggle('on', lit.has(i));
      (tile.firstElementChild as SVGElement).style.transform = `rotate(${turns[i] * 90}deg)`;
    });
    $('out').classList.toggle('lit', through);
    if (through && !sent) {
      sent = true;
      $('board').classList.add('solved');
      live.send({ type: 'hack-solve', turns: turns.map((n) => n % 4) });
    }
  }

  live.on('hacked', () => {
    playSound('minecraft:block.beacon.power_select', { volume: 0.7, pitch: 1.4 });
    playSound('minecraft:entity.player.levelup', { volume: 0.4, pitch: 1.6 });
    log(t('hack.granted'), 'ok');
    setTimeout(() => result('granted', t('hack.granted'), t('hack.granted.sub')), 450);
    setTimeout(() => closeGui(), 2600);
  });

  live.on('error', (e: { key: string; params?: Record<string, string | number> }) => {
    playSound('minecraft:block.note_block.bass', { volume: 0.5 });
    $('wait').hidden = true;
    if (e.key === 'error.decryptor') {
      result('bad', t('hack.no-decryptor'), t('hack.no-decryptor.sub'));
    } else if (e.key === 'error.not-yet') {
      result('bad', t('hack.not-yet'), message(e));
    } else if (e.key === 'error.hack') {
      // The backend saw it otherwise: let the player keep turning.
      sent = false;
      $('board').classList.remove('solved');
      log(message(e), 'warn');
    } else {
      log(message(e), 'warn');
    }
  });

  setInterval(() => {
    if (!puzzle || sent) return;
    const s = Math.floor((Date.now() - began) / 1000);
    $('clock').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }, 500);
}
