import { onWebGUIEvent } from '@webgui/client';
import { onLanguage, t } from './i18n';
import { Live, type Me, type World } from './live';
import './neon';
import { fitScreen } from './screen';

// The panel by the spire's gate, departures-board style. Everyone sees it locked, except a
// player the gate has let through; whoever it turns away flashes up on it for all to see.
fitScreen('.panel', 416, 352);
const live = new Live('terminal');
const $ = (id: string) => document.getElementById(id)!;

document.body.addEventListener('click', () => live.send({ type: 'terminal-open' }));

/** How long ago, in the board's words; the kit's helper would bring the game's GUI styles along. */
function ago(at: number): string {
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (s < 60) return t('ago.now');
  if (s < 3600) return t('ago.min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('ago.h', { n: Math.floor(s / 3600) });
  return t('ago.d', { n: Math.floor(s / 86400) });
}

/** Ascents leave every ninety seconds, as far as the board is concerned. */
function countdown(): string {
  const left = 90 - (Math.floor(Date.now() / 1000) % 90);
  return `T−${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
}

/** Sets a value letter by letter like a flap display, turning only the letters that changed. */
function flap(el: HTMLElement, text: string): void {
  if (el.dataset.text === text) return;
  const before = el.dataset.text ?? '';
  el.dataset.text = text;
  el.replaceChildren(...[...text].map((c, i) => {
    const span = document.createElement('span');
    span.className = 'flap' + (before[i] !== c ? ' turn' : '');
    span.style.animationDelay = `${i * 18}ms`;
    span.textContent = c;
    return span;
  }));
}

function render(): void {
  const me = live.me as Me | null;
  const world = live.world as World | null;
  $('title').textContent = t('terminal.title');
  $('gate').textContent = t('terminal.gate');
  $('k-next').textContent = t('terminal.next');
  $('k-board').textContent = t('terminal.boarding');
  $('k-last').textContent = t('terminal.last');
  flap($('dest'), t('terminal.dest'));
  const step = me?.steps[me.step]?.id;
  const through = !!me && (step === 'elevator' || me.step > me.steps.findIndex((s) => s.id === 'elevator'));
  $('status').classList.toggle('granted', through);
  $('state').textContent = through ? t('terminal.granted') : t('terminal.locked');
  $('lock').textContent = through ? `● ${me!.name}` : '■ ■ ■ ■ ■ ■';
  $('state').className = 's ' + (through ? 'glow-green' : 'glow-red');
  const hint = $('hint');
  hint.className = 'hint' + (step === 'hack' ? ' act' : step === 'elevator' ? ' go' : '');
  hint.textContent = step === 'hack' ? `▶ ${t('terminal.hint.hack')}`
    : step === 'elevator' ? `▲ ${t('terminal.hint.elevator')}` : t('terminal.hint.locked');
  const hacked = world?.hacked;
  flap($('last'), hacked ? `${hacked.name} · ${ago(hacked.at)}` : t('terminal.nobody'));
}

function tick(): void {
  flap($('countdown'), countdown());
}

let hide = 0;
onWebGUIEvent<{ name?: string } | string>('denied', (data) => {
  let name = '';
  try {
    name = (typeof data === 'string' ? JSON.parse(data) : data)?.name ?? '';
  } catch {
    // A payload that is not JSON names nobody.
  }
  $('denied-text').textContent = t('terminal.denied');
  $('denied-name').textContent = name;
  const el = $('denied');
  el.hidden = false;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(hide);
  hide = window.setTimeout(() => (el.hidden = true), 2600);
});

render();
tick();
setInterval(tick, 1000);
setInterval(render, 15000);
live.on('me', render);
live.on('world', render);
onLanguage(render);
