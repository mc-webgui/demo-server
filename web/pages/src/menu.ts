import { closeGui } from '@webgui/client';
import { languageKnown, t } from './i18n';
import { clock, face, h, setUp } from './kit';
import { Live, type Me, type World } from './live';

// The page writes its words once, so it starts when it knows the player's language.
languageKnown().then(start);

function start(): void {
  // The server's main menu, which F6 opens: the player's journey from the server's own record,
  // a way to start it over, and what this server is.
  setUp({ zoomTo: 960 });
  const live = new Live('menu');
  const $ = (id: string) => document.getElementById(id)!;

  $('menu-title').textContent = t('menu.main');
  $('menu-sub').textContent = t('menu.main.sub');
  $('title').textContent = t('menu.title');
  $('l-coins').textContent = t('menu.coins');
  $('l-time').textContent = t('menu.time');
  $('l-deaths').textContent = t('menu.deaths');
  $('about-title').textContent = t('menu.about');
  $('about').textContent = t('menu.about.text');
  $('fame-title').textContent = t('fame.title');
  $('links').textContent = t('menu.links');
  $('close').textContent = t('menu.close');
  $('close').addEventListener('click', () => closeGui());

  // Starting over takes a second click, so a slip of the mouse costs nothing.
  const again = $('restart');
  let sure = 0;
  const unsure = () => {
    sure = 0;
    again.classList.remove('sure');
    again.textContent = t('menu.restart');
    $('restart-note').textContent = t('menu.restart.note');
  };
  unsure();
  again.addEventListener('click', () => {
    if (sure) {
      clearTimeout(sure);
      live.send({ type: 'restart' });
      // A moment for the message to leave before the page goes.
      setTimeout(() => closeGui(), 150);
      return;
    }
    again.classList.add('sure');
    again.textContent = t('menu.restart.sure');
    $('restart-note').textContent = t('menu.restart.warn');
    sure = window.setTimeout(unsure, 4000);
  });

  let me: Me | null = null;
  live.on('me', (m: Me) => {
    me = m;
    face($('face'), m.name, 24);
    $('name').textContent = m.name;
    $('coins').textContent = String(m.coins);
    $('deaths').textContent = String(m.deaths);
    $('steps').replaceChildren(...m.steps.map((s, i) => {
      const state = i < m.step ? 'done' : i === m.step ? 'now' : '';
      return h('li', { class: state }, h('span', { class: 'box' }), h('span', { class: 'mc g' }, t('goal.' + s.id)),
        state === 'now' ? h('span', { class: 'mc c-gold' }, t('menu.now')) : null);
    }));
    // The step the player is on, in sight even when the list scrolls.
    $('steps').querySelector('.now')?.scrollIntoView({ block: 'nearest' });
    tick();
  });

  function tick(): void {
    if (!me) return;
    $('time').textContent = clock((me.finishedAt ?? Date.now()) - me.startedAt);
  }
  setInterval(tick, 1000);

  live.on('world', (w: World) => {
    $('fame').replaceChildren(...w.finishers.slice(0, 5).map((f, i) =>
      h('li', {}, h('span', { class: 'mc c-gold' }, `#${i + 1}`), h('span', { class: 'mc', style: { flex: '1' } }, f.name), h('span', { class: 'mc' }, clock(f.millis)))));
  });
}
