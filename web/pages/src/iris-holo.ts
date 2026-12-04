import { onLanguage, t } from './i18n';
import './i18n-orbit';
import { IrisHead } from './iris-head';
import { Live } from './live';
import { fitScreen } from './screen';

// Iris over her projector in the hub. A page on a screen cannot open a window itself, so a
// click asks the backend, and the backend asks the game server to open the conversation.
fitScreen('#holo', 384, 504);
const live = new Live('iris-holo');
const $ = (id: string) => document.getElementById(id)!;

const head = new IrisHead($('head') as HTMLCanvasElement, { scale: 100, cx: 192, cy: 126, fps: 30, boost: 2.4 });
// She hums to herself now and then, as if thinking aloud.
setInterval(() => {
  head.speaking = Math.random() < 0.3 ? 0.6 : 0;
}, 1800);

function render(): void {
  $('name').textContent = t('holo.name');
  $('role').textContent = t('holo.role');
  $('talk').textContent = t('holo.talk');
}

render();
onLanguage(render);
$('holo').addEventListener('click', () => live.send({ type: 'iris-open' }));
