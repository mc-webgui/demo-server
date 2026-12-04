import { onLanguage, t } from './i18n';
import './i18n-orbit';
import { Live, type World } from './live';
import { fitScreen } from './screen';
import { ago } from './orbit';

// The uplink on the observation deck: what has been sent home, and a way to send more. A page
// on a screen cannot open a window itself, so a click asks the backend to open the composer.
fitScreen('#panel', 640, 360);
const live = new Live('console');
const $ = (id: string) => document.getElementById(id)!;

function renderNotes(): void {
  const w = live.world as World | null;
  const sent = (w?.notes ?? []).filter((n) => n.from === 'orbit').slice(0, 3);
  $('notes').replaceChildren(...sent.map((n) => {
    const li = document.createElement('li');
    const text = document.createElement('div');
    text.className = 'text';
    text.textContent = `“${n.text}”`;
    const meta = document.createElement('div');
    meta.className = 'meta mono';
    meta.textContent = `${n.name} · ${ago(n.at, w?.now)}`;
    li.append(text, meta);
    return li;
  }));
  $('none').hidden = sent.length > 0;
}

function render(): void {
  $('title').textContent = t('console.title');
  $('target').textContent = t('console.target');
  $('signal-label').textContent = t('console.signal');
  $('latest').textContent = t('console.latest');
  $('none').textContent = t('console.none');
  $('cta').textContent = t('console.cta');
  renderNotes();
}

render();
live.on('world', renderNotes);
onLanguage(render);
$('panel').addEventListener('click', () => live.send({ type: 'console-open' }));

// The signal wavers as the planet turns beneath.
function signal(): void {
  const pct = 88 + Math.round(Math.random() * 10);
  $('pct').textContent = pct + '%';
  const bars = Math.min(4, Math.max(1, Math.round((pct - 60) / 10)));
  $('bars').querySelectorAll('i').forEach((bar, i) => bar.classList.toggle('on', i < bars));
}
signal();
setInterval(signal, 2500);

// The carrier wave, drawn at a modest rate.
const canvas = $('wave') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;
let last = 0;
function wave(now: number): void {
  requestAnimationFrame(wave);
  if (now - last < 40) return;
  last = now;
  const { width, height } = canvas;
  g.clearRect(0, 0, width, height);
  g.strokeStyle = 'rgba(170, 225, 255, .12)';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = 0; x <= width; x += 37) {
    g.moveTo(x + 0.5, 0);
    g.lineTo(x + 0.5, height);
  }
  g.moveTo(0, height / 2 + 0.5);
  g.lineTo(width, height / 2 + 0.5);
  g.stroke();
  const draw = (phase: number, amp: number, alpha: number, widthPx: number) => {
    g.beginPath();
    for (let x = 0; x <= width; x += 2) {
      const k = x / width;
      const envelope = Math.sin(k * Math.PI) * (0.6 + 0.4 * Math.sin(now / 900 + k * 5));
      const y = height / 2 + Math.sin(k * 38 + now / 160 + phase) * Math.sin(k * 7 - now / 700) * amp * envelope;
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = `rgba(98, 230, 255, ${alpha})`;
    g.lineWidth = widthPx;
    g.shadowColor = 'rgba(98, 230, 255, .8)';
    g.shadowBlur = 8;
    g.stroke();
    g.shadowBlur = 0;
  };
  draw(1.3, height * 0.22, 0.3, 1);
  draw(0, height * 0.4, 0.9, 1.5);
}
requestAnimationFrame(wave);
