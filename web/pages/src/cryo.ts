import { onLanguage, t } from './i18n';
import './i18n-orbit';
import { Live, type Me } from './live';
import { fitScreen } from './screen';

// The sign over the hatch. Each player sees it for themselves: to whoever is on the cryo step,
// it says that the open pod is theirs.
fitScreen('#sign', 560, 140);
const live = new Live('cryo');
const $ = (id: string) => document.getElementById(id)!;

/** Seven pods along the bay's far wall; the middle one stands open. */
const PODS = 7;
const OPEN = 3;

function render(): void {
  const me = live.me as Me | null;
  const mine = !!me && !me.finished && me.steps[me.step]?.id === 'cryo';
  $('title').textContent = t('cryo.title');
  $('pods').replaceChildren(
    ...Array.from({ length: PODS }, (_, i) => {
      const pod = document.createElement('i');
      if (i === OPEN) pod.className = 'open' + (mine ? ' mine' : '');
      return pod;
    }),
  );
  $('status').textContent = mine ? t('cryo.ready') : t('cryo.calm');
  $('count').textContent = t('cryo.pods', { asleep: PODS - 1, ready: 1 });
  $('status').classList.toggle('mine', mine);
}

render();
live.on('me', render);
onLanguage(render);

// The temperature inside wavers by a tenth of a degree.
setInterval(() => {
  $('temp').textContent = `−${(196 + Math.random() * 0.3).toFixed(1)} °C`;
}, 1500);
