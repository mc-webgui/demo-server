import { onLanguage, t } from './i18n';
import { Live } from './live';
import './neon';
import { fitScreen } from './screen';

// The spire's sign: its name in tubes down the tower, in each player's own language. The line
// to the backend is only there to learn that language.
fitScreen('.sign', 240, 960);
new Live('banner');
const $ = (id: string) => document.getElementById(id)!;

function render(): void {
  $('orbit').textContent = t('banner.up');
  $('km').textContent = t('banner.km');
  const word = [...t('banner.word')];
  // One tube in the word is on its way out.
  const weak = Math.min(2, word.length - 1);
  $('tube').replaceChildren(...word.map((c, i) => {
    const el = document.createElement('span');
    el.className = 'letter glow-pink' + (i === weak ? ' flicker' : '');
    el.textContent = c;
    return el;
  }));
}

render();
onLanguage(render);
