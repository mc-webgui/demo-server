import { loadGameFont } from '@webgui/client';
import { onLanguage, t } from './i18n';
import { Live, type Me } from './live';
import { fitScreen } from './screen';

// Each player sees this screen for themselves: it says "jump" only to whoever is on that step.
fitScreen('.leap', 480, 270);
loadGameFont().catch(() => {});
const live = new Live('leap');
const $ = (id: string) => document.getElementById(id)!;

function render(): void {
  const me = live.me as Me | null;
  const jump = !!me && !me.finished && me.steps[me.step]?.id === 'cliff';
  $('leap').classList.toggle('calm', !jump);
  $('title').textContent = jump ? t('leap.title') : t('leap.other');
  $('sub').textContent = jump ? t('leap.sub') : '';
}

render();
live.on('me', render);
onLanguage(render);
