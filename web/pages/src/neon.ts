import './neon.css';
import './i18n-neon';
import { lang, t } from './i18n';

/** Helpers the district's pages share: money, the rate and its chart. */

export function credits(n: number): string {
  return t('cr', { n: n.toLocaleString(lang() === 'ru' ? 'ru-RU' : 'en-US') });
}

export function rateText(rate: number): string {
  return rate.toFixed(2);
}

export interface ChartOptions {
  /** The line's colour and the fill under it. */
  line: string;
  fill: string;
  /** Faint horizontal guides. */
  grid?: string;
  /** A dot and a pulse at the latest value. */
  head?: boolean;
  lineWidth?: number;
}

/**
 * Draws a series as a line with a glow and a fading fill, scaled to its own low and high, on a
 * canvas sized in CSS pixels (drawn at the device's ratio so it stays sharp when zoomed).
 */
export function chart(canvas: HTMLCanvasElement, values: number[], o: ChartOptions): void {
  const ratio = Math.max(1, Math.ceil(devicePixelRatio || 1)) * 2;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== w * ratio || canvas.height !== h * ratio) {
    canvas.width = w * ratio;
    canvas.height = h * ratio;
  }
  const g = canvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  if (values.length < 2) return;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.15 || 0.5;
  const min = lo - pad;
  const max = hi + pad;
  const x = (i: number) => (i / (values.length - 1)) * (w - (o.head ? 6 : 0));
  const y = (v: number) => h - ((v - min) / (max - min)) * h;
  if (o.grid) {
    g.strokeStyle = o.grid;
    g.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      const gy = Math.round((h * k) / 4) + 0.5;
      g.beginPath();
      g.moveTo(0, gy);
      g.lineTo(w, gy);
      g.stroke();
    }
  }
  const path = new Path2D();
  values.forEach((v, i) => (i ? path.lineTo(x(i), y(v)) : path.moveTo(x(i), y(v))));
  const area = new Path2D(path);
  area.lineTo(x(values.length - 1), h);
  area.lineTo(0, h);
  area.closePath();
  const gradient = g.createLinearGradient(0, 0, 0, h);
  gradient.addColorStop(0, o.fill);
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = gradient;
  g.fill(area);
  g.lineJoin = 'round';
  g.strokeStyle = o.line;
  g.lineWidth = o.lineWidth ?? 1.5;
  g.shadowColor = o.line;
  g.shadowBlur = 8;
  g.stroke(path);
  g.shadowBlur = 0;
  if (o.head) {
    const hx = x(values.length - 1);
    const hy = y(values[values.length - 1]);
    g.fillStyle = '#fff';
    g.shadowColor = o.line;
    g.shadowBlur = 10;
    g.beginPath();
    g.arc(hx, hy, 2.5, 0, Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
  }
}

/** How the rate moved over the history: the change from the first point, in percent. */
export function change(history: { rate: number }[]): number {
  if (history.length < 2) return 0;
  const first = history[0].rate;
  return ((history[history.length - 1].rate - first) / first) * 100;
}
