import { onLanguage, t } from './i18n';
import { Live } from './live';
import './neon';
import { fitScreen } from './screen';

// Kai's sign over the noodle bar, in each player's language.
fitScreen('.sign', 128, 448);
new Live('noodles');
const $ = (id: string) => document.getElementById(id)!;

function render(): void {
  $('name').textContent = t('noodles.name');
  $('open').textContent = t('noodles.open');
  const word = [...t('noodles.word')];
  $('word').replaceChildren(...word.map((c, i) => {
    const el = document.createElement('span');
    el.className = 'letter glow-orange' + (i === word.length - 2 ? ' flicker slow' : '');
    el.textContent = c;
    // Seven letters fit at a smaller size than five.
    el.style.fontSize = word.length > 5 ? '36px' : '46px';
    return el;
  }));
}

render();
onLanguage(render);
