import { onLanguage, t } from './i18n';
import { Live, type World } from './live';
import { change, chart, rateText } from './neon';
import { fitScreen } from './screen';

// The exchange's ticker in the booth: the rate as it moves, for anyone passing. A click on the
// screen opens the exchange itself; a screen cannot open a window, so the backend asks the game.
fitScreen('.kiosk', 576, 416);
const live = new Live('kiosk');
const $ = (id: string) => document.getElementById(id)!;
let last = 0;

document.body.addEventListener('click', () => live.send({ type: 'kiosk-open' }));

function render(): void {
  $('title').textContent = t('kiosk.title');
  $('live').textContent = t('kiosk.live');
  $('pair').textContent = t('kiosk.pair');
  $('unit').textContent = t('cr.short');
  $('cta').textContent = t('kiosk.cta');
  const w = live.world as World | null;
  if (!w) return;
  const rate = w.exchange.rate;
  const el = $('rate');
  el.textContent = rateText(rate);
  if (last && last !== rate) {
    el.classList.remove('tick');
    void el.offsetWidth;
    el.classList.add('tick');
  }
  last = rate;
  const values = w.exchange.history.map((p) => p.rate);
  const delta = change(w.exchange.history);
  $('delta').textContent = `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)}%`;
  $('delta').className = 'delta ' + (delta >= 0 ? 'up' : 'down');
  $('hl').innerHTML = '';
  $('hl').append(`${t('kiosk.high')} `, bold(rateText(Math.max(...values))), `  ${t('kiosk.low')} `, bold(rateText(Math.min(...values))));
  chart($('chart') as HTMLCanvasElement, values,
    { line: delta >= 0 ? '#3dffa2' : '#ff3fc8', fill: delta >= 0 ? 'rgba(61, 255, 162, .25)' : 'rgba(255, 63, 200, .25)', grid: 'rgba(255, 255, 255, .07)', head: true, lineWidth: 2.5 });
}

function bold(text: string): HTMLElement {
  const b = document.createElement('b');
  b.textContent = text;
  return b;
}

render();
live.on('world', render);
onLanguage(render);
