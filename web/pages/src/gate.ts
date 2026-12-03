import { loadGameFont } from '@webgui/client';
import { onLanguage, t } from './i18n';
import { Live } from './live';
import { fitScreen } from './screen';

// One screen, a different greeting for each player who looks at it: the page knows who is
// looking from the token in its address.
fitScreen('.gate', 920, 320);
loadGameFont().catch(() => {});
const live = new Live('gate');
const $ = (id: string) => document.getElementById(id)!;

function render(): void {
  $('title').textContent = t('gate.title');
  $('sub').textContent = t('gate.sub');
  $('hello').textContent = live.me ? t('gate.hello', { name: live.me.name }) : '';
}

render();
live.on('me', render);
onLanguage(render);
