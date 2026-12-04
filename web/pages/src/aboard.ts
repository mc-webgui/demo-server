import { onLanguage, t } from './i18n';
import './i18n-orbit';
import { Live } from './live';
import { fitScreen } from './screen';

// The first thing a traveller reads on stepping out of the lift's capsule.
fitScreen('#sign', 720, 180);
new Live('aboard');
const $ = (id: string) => document.getElementById(id)!;

function render(): void {
  $('dock').textContent = t('aboard.dock');
  // The station's name stands out in the greeting, whatever the language puts around it.
  const title = t('aboard.title');
  const name = t('orbit.station');
  const at = title.indexOf(name);
  $('title').replaceChildren(
    ...(at < 0
      ? [title]
      : [title.slice(0, at), Object.assign(document.createElement('b'), { textContent: name }), title.slice(at + name.length)]),
  );
  $('sub').textContent = t('aboard.sub');
  // Longer greetings get smaller type, so the line always fits the wall.
  const el = $('title');
  for (let size = 50; size >= 28; size -= 2) {
    el.style.fontSize = size + 'px';
    if (el.scrollWidth <= 680) break;
  }
}

render();
onLanguage(render);
// Measured again once the fonts are in, as they are wider than the fallback.
document.fonts.ready.then(render);
