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

// World news comes several times a second, mostly players moving: each part of the board is
// drawn again only when what it shows has changed, and only what is new comes in animated.
let shownNotes = '';
let shownOnline = '';
let shownFeed = '';
const seenNotes = new Set<number>();
const seenFeed = new Set<number>();
let status = '';

/** The fixed words of the board, in the language of whoever is looking at it. */
function words(): void {
  $('title').textContent = t('board.title');
  $('sign').textContent = t('board.sign');
  $('road').textContent = t('board.road');
  $('latest').textContent = t('board.latest');
  if (status) showStatus();
  shownNotes = shownOnline = shownFeed = '';
  if (live.world) render(live.world);
}
words();
onLanguage(words);

live.on('world', render);

function render(w: World): void {
  const notes = w.notes.slice(0, 9);
  const notesKey = notes.map((n) => `${n.at}:${ago(n.at, w.now)}`).join();
  if (notesKey !== shownNotes) {
    const first = shownNotes === '';
    shownNotes = notesKey;
    $('notes').replaceChildren(
      ...(notes.length
        ? notes.map((n) => {
          const fresh = first || !seenNotes.has(n.at);
          seenNotes.add(n.at);
          const by = h('div', { class: 'by' }, `${n.name} · ${ago(n.at, w.now)}`);
          // A message sent home from the station comes in as a telegram, not a pinned note.
          return n.from === 'orbit'
            ? h('div', { class: 'note orbit' + (fresh ? ' new' : '') }, h('div', { class: 'stamp' }, t('board.from-orbit')),
              h('div', { class: 'text' }, n.text), by)
            : h('div', { class: 'note' + (fresh ? ' new' : '') }, h('div', { class: 'text' }, n.text), by);
        })
        : [h('div', { class: 'empty' }, t('board.empty'))]),
    );
  }

  const online = w.online.slice(0, 7);
  const onlineKey = `${w.online.length}|${myUuid}|` + online.map((p) => `${p.uuid}:${p.name}:${p.step}`).join();
  if (onlineKey !== shownOnline) {
    shownOnline = onlineKey;
    $('count').textContent = `(${w.online.length})`;
    $('online').replaceChildren(...online.map((p) => {
      const portrait = h('span', { class: 'face' });
      face(portrait, p.name, 16);
      return h('li', { class: p.uuid === myUuid ? 'me' : '' }, portrait, h('span', {}, p.name),
        h('span', { class: 'bar' }, h('i', { style: { width: `${Math.round((p.step / w.steps) * 100)}%` } })));
    }));
  }

  const feed = w.feed.slice(0, 6);
  const feedKey = feed.map((e) => `${e.at}:${ago(e.at, w.now)}`).join();
  if (feedKey !== shownFeed) {
    const first = shownFeed === '';
    shownFeed = feedKey;
    $('feed').replaceChildren(...feed.map((e) => {
      const fresh = first || !seenFeed.has(e.at);
      seenFeed.add(e.at);
      return h('li', { class: fresh ? 'new' : '' }, message(e), ' ', h('span', { class: 'when' }, ago(e.at, w.now)));
    }));
  }
}

function showStatus(): void {
  const online = status === 'online';
  $('sub').replaceChildren(online ? h('span', { class: 'dot' }) : '', online ? t('board.live') : t('board.connecting'));
}
live.on('status', (s: string) => {
  status = s;
  showStatus();
});
