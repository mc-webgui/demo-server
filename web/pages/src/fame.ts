import { loadGameFont } from '@webgui/client';
import { onLanguage, t } from './i18n';
import { clock, face, h } from './kit';
import { Live, type World } from './live';
import { fitScreen } from './screen';

fitScreen('.fame', 1000, 560);
loadGameFont().catch(() => {});
const live = new Live('fame');
const $ = (id: string) => document.getElementById(id)!;

let shown = '';
function render(w: World | null): void {
  $('title').textContent = t('fame.title');
  $('sub').textContent = t('fame.sub');
  if (!w) return;
  $('finished').textContent = t('fame.finished', { n: w.finishers.length });
  $('online').textContent = t('fame.online', { n: w.online.length });
  const key = w.finishers.map((f) => f.at).join() + document.documentElement.lang;
  if (key === shown) return;
  shown = key;
  $('list').replaceChildren(...(w.finishers.length
    ? w.finishers.slice(0, 10).map((f, i) => {
        const portrait = h('span');
        face(portrait, f.name, 32);
        return h('li', { class: i < 3 ? `top${i + 1}` : '', style: { animationDelay: `${i * 0.05}s` } },
          h('span', { class: 'place' }, `#${i + 1}`), portrait, h('span', { class: 'name' }, f.name),
          h('span', { class: 'time' }, clock(f.millis)));
      })
    : [h('li', { class: 'empty' }, t('fame.empty'))]));
}

render(null);
live.on('world', render);
onLanguage(() => {
  shown = '';
  render(live.world);
});
