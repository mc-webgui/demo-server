import { onLanguage, t } from './i18n';
import { Live } from './live';
import './neon';
import { fitScreen } from './screen';

// The tape across a street the district keeps shut, in each player's language: two bands
// crossed from one building to the other, swaying a little in the wind, and a sign on the
// barricade behind them.
fitScreen('.tape', 896, 288);
new Live('tape');
const $ = (id: string) => document.getElementById(id)!;

/** Each band's ends, tied to the buildings, and how its sway is timed. */
const BANDS = [
  { id: 't1', x0: 2, y0: 123, x1: 894, y1: 247, sag: 26, phase: 0 },
  { id: 't2', x0: 2, y0: 247, x1: 894, y1: 123, sag: 22, phase: 1.9 },
];

function sway(time: number): void {
  for (const b of BANDS) {
    // A slow swell and a quicker flutter on top of it, never so much that the band looks loose.
    const s = b.sag + 5 * Math.sin(time / 1700 + b.phase) + 1.5 * Math.sin(time / 430 + b.phase * 2);
    const side = 6 * Math.sin(time / 2300 + b.phase);
    const cx = (b.x0 + b.x1) / 2 + side;
    const cy = (b.y0 + b.y1) / 2 + s * 2;
    $(b.id).setAttribute('d', `M${b.x0} ${b.y0} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x1} ${b.y1}`);
  }
  requestAnimationFrame(sway);
}

function render(): void {
  const words = `${t('tape.closed')}  ///  ${t('tape.repair')}  ///  `;
  $('w1').textContent = words.repeat(6);
  // The second band starts half a phrase along, so the two do not read in step.
  $('w2').textContent = (`${t('tape.repair')}  ///  ${t('tape.closed')}  ///  `).repeat(6);
  $('title').textContent = t('tape.title');
  $('sub').textContent = t('tape.sub');
}

render();
onLanguage(render);
requestAnimationFrame(sway);
