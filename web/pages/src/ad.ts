import { onLanguage, t } from './i18n';
import { Live } from './live';
import './neon';
import './ad.css';
import { fitScreen } from './screen';

// The billboards over the square: made-up brands of the district, and one for WebGUI itself.
// Each screen says which one it is in its address (?slot=west or ?slot=east), and they rotate.
fitScreen('.ad', 896, 504);
new Live('ad');
const slot = new URLSearchParams(location.search).get('slot') === 'east' ? 'east' : 'west';
const ROTATION: Record<string, string[]> = {
  west: ['webgui', 'halcyon', 'synapse'],
  east: ['volt', 'noodles', 'webgui'],
};
const brands = ROTATION[slot];
const SHOW = 8000;

function el(tag: string, cls = '', ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}

function markup(html: string): Element {
  const holder = document.createElement('div');
  holder.innerHTML = html;
  return holder.firstElementChild!;
}

/** The words of an ad, set in its brand's style. */
function copy(brand: string, title: Node | string = t(`ad.${brand}.title`)): HTMLElement {
  return el('div', 'copy rise',
    el('div', 'kicker', t(`ad.${brand}.kicker`)),
    el('div', 'title', title),
    el('div', 'text', t(`ad.${brand}.text`)),
    el('div', 'cta', t(`ad.${brand}.cta`)));
}

const SLIDES: Record<string, () => HTMLElement> = {
  webgui() {
    // The last word of the title is the one that matters.
    const words = t('ad.webgui.title').split(' ');
    const last = el('b', '', words.pop()!);
    const title = el('span', '', words.join(' ') + ' ', last);
    const code = markup(`<pre><span class="tag">&lt;div</span> class=<span class="str">"sign"</span><span class="tag">&gt;</span>
  NEON EXCHANGE
  <span class="tag">&lt;span</span> id=<span class="str">"rate"</span><span class="tag">&gt;</span>6.42<span class="tag">&lt;/span&gt;</span>
<span class="tag">&lt;/div&gt;</span>
<span class="tag">&lt;script&gt;</span>
  live.on(<span class="str">'world'</span>, render)
<span class="tag">&lt;/script&gt;</span>
<span class="cur"></span></pre>`);
    return el('section', 'slide webgui',
      copy('webgui', title),
      el('div', 'window', el('div', 'bar', el('i'), el('i'), el('i'), el('span', '', 'sign.html')), code));
  },
  volt() {
    const bolt = markup('<svg class="bolt" viewBox="0 0 300 452"><path d="M190 20 L60 250 H140 L100 432 L250 170 H165 L215 20 Z"/></svg>');
    return el('section', 'slide volt', el('div', 'panel', bolt, copy('volt')));
  },
  halcyon() {
    return el('section', 'slide halcyon', el('div', 'stars'), el('div', 'planet'), el('div', 'sun'), copy('halcyon'));
  },
  noodles() {
    const art = markup(`<svg viewBox="0 0 340 340">
      <path class="steam" d="M120 120 q-14 -20 0 -40 q14 -20 0 -40"/>
      <path class="steam" d="M170 120 q-14 -20 0 -40 q14 -20 0 -40"/>
      <path class="steam" d="M220 120 q-14 -20 0 -40 q14 -20 0 -40"/>
      <line class="sticks" x1="200" y1="170" x2="320" y2="40"/>
      <line class="sticks" x1="222" y1="176" x2="336" y2="66"/>
      <path class="noodle" d="M70 168 q30 -26 60 0 t60 0 t60 0"/>
      <path class="bowl" d="M30 170 H310 Q300 280 210 300 H130 Q40 280 30 170 Z"/>
    </svg>`);
    return el('section', 'slide noodles', art, copy('noodles'));
  },
  synapse() {
    return el('section', 'slide synapse',
      el('div', 'rings', el('i'), el('i'), el('i'), el('b')),
      (() => {
        const c = copy('synapse');
        c.querySelector('.title')!.classList.add('glitch', 'glow-pink');
        return c;
      })());
  },
};

const ad = document.getElementById('ad')!;
let index = 0;

function show(): void {
  const old = ad.querySelector('.slide');
  const next = SLIDES[brands[index]]();
  const dots = el('div', 'dots', ...brands.map((_, i) => el('i', i === index ? 'on' : '')));
  if (old) {
    old.classList.add('out');
    setTimeout(() => ad.replaceChildren(next, dots), 380);
  } else {
    ad.replaceChildren(next, dots);
  }
}

show();
setInterval(() => {
  index = (index + 1) % brands.length;
  show();
}, SHOW);
onLanguage(() => {
  ad.replaceChildren();
  show();
});
