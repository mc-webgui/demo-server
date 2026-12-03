import { loadGameFont } from '@webgui/client';
import { message, onLanguage, t } from './i18n';
import { ago, face, h } from './kit';
import { Live, type World } from './live';
import { fitScreen } from './screen';

fitScreen('.board', 1000, 560);
loadGameFont().catch(() => {});
const live = new Live('board');
const $ = (id: string) => document.getElementById(id)!;

// The screen is clicked with the crosshair. A page on a screen cannot open a window for the
// player itself, so it asks the backend, and the backend asks the game server to.
$('sign').addEventListener('click', () => live.send({ type: 'sign-open' }));

let myUuid = '';
live.on('me', (me) => (myUuid = me.uuid));

let shownNotes = '';
let status = '';

/** The fixed words of the board, in the language of whoever is looking at it. */
function words(): void {
  $('title').textContent = t('board.title');
  $('sign').textContent = t('board.sign');
  $('road').textContent = t('board.road');
  $('latest').textContent = t('board.latest');
  if (status) showStatus();
  shownNotes = '';
  if (live.world) render(live.world);
}
words();
onLanguage(words);

live.on('world', render);

function render(w: World): void {
  const notesKey = w.notes.map((n) => n.at).join();
  if (notesKey !== shownNotes) {
    shownNotes = notesKey;
    $('notes').replaceChildren(
      ...(w.notes.length
        ? w.notes.slice(0, 9).map((n) => h('div', { class: 'note' }, h('div', { class: 'text' }, n.text), h('div', { class: 'by' }, `${n.name} · ${ago(n.at, w.now)}`)))
        : [h('div', { class: 'empty' }, t('board.empty'))]),
    );
  }

  $('count').textContent = `(${w.online.length})`;
  $('online').replaceChildren(...w.online.slice(0, 7).map((p) => {
    const portrait = h('span', { class: 'face' });
    face(portrait, p.name, 16);
    return h('li', { class: p.uuid === myUuid ? 'me' : '' }, portrait, h('span', {}, p.name),
      h('span', { class: 'bar' }, h('i', { style: { width: `${Math.round((p.step / w.steps) * 100)}%` } })));
  }));

  $('feed').replaceChildren(...w.feed.slice(0, 6).map((e) => h('li', {}, message(e), ' ', h('span', { class: 'when' }, ago(e.at, w.now)))));
}

function showStatus(): void {
  const online = status === 'online';
  $('sub').replaceChildren(online ? h('span', { class: 'dot' }) : '', online ? t('board.live') : t('board.connecting'));
}
live.on('status', (s: string) => {
  status = s;
  showStatus();
});
