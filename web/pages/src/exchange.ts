import { closeGui, playSound } from '@webgui/client';
import { languageKnown, message, onLanguage, t } from './i18n';
import { h, item, setUp } from './kit';
import { Live, type Me, type World } from './live';
import { change, chart, credits, rateText } from './neon';
import './exchange.css';

// The exchange behind the kiosk's screen: coins in, credits out at a rate that will not sit
// still, and the street's goods for credits.
languageKnown().then(start);

function start(): void {
  setUp({ zoomTo: 960 });
  const live = new Live('exchange');
  const $ = (id: string) => document.getElementById(id)!;
  ($('coin-icon') as HTMLImageElement).src = item('gold_nugget');
  $('close').addEventListener('click', () => closeGui());
  $('go').addEventListener('click', () => live.send({ type: 'exchange' }));

  let me: Me | null = null;
  let world: World | null = null;
  let lastRate = 0;
  let lastCoins = -1;
  let lastCredits = -1;

  function words(): void {
    $('title').textContent = t('exchange.title');
    $('sub').textContent = t('exchange.sub');
    $('live').textContent = t('kiosk.live');
    $('rate-label').textContent = t('exchange.rate');
    $('per').textContent = t('exchange.per');
    $('unit').textContent = t('cr.short');
    $('now').textContent = t('exchange.now');
    $('wallet-label').textContent = t('exchange.wallet');
    $('coins-label').textContent = t('exchange.coins');
    $('credits-label').textContent = t('exchange.credits');
    $('shop-label').textContent = t('exchange.shop');
  }

  let shownWares = '';

  function render(): void {
    const m = me;
    const w = world;
    if (!m || !w) return;
    $('x').hidden = false;
    words();
    const rate = w.exchange.rate;
    const rateEl = $('rate');
    rateEl.textContent = rateText(rate);
    if (lastRate && rate !== lastRate) restart(rateEl, 'tick');
    lastRate = rate;
    const delta = change(w.exchange.history);
    $('delta').textContent = `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)}%`;
    $('delta').className = 'delta ' + (delta >= 0 ? 'up' : 'down');
    chart($('chart') as HTMLCanvasElement, w.exchange.history.map((p) => p.rate),
      { line: '#2ef2ff', fill: 'rgba(46, 242, 255, .28)', grid: 'rgba(255, 255, 255, .06)', head: true, lineWidth: 1.6 });

    bump('coins', m.coins, lastCoins);
    bump('credits', m.credits, lastCredits);
    lastCoins = m.coins;
    lastCredits = m.credits;
    const go = $('go') as HTMLButtonElement;
    go.disabled = m.coins <= 0;
    $('go-text').textContent = m.coins > 0 ? t('exchange.all') : t('exchange.none');
    $('get').textContent = m.coins > 0 ? t('exchange.get', { n: Math.floor(m.coins * rate) }) : '';

    const step = m.steps[m.step]?.id;
    const hint = step === 'exchange' ? (m.coins > 0 ? t('exchange.hint.exchange') : t('exchange.hint.decryptor')) : '';
    $('hint').hidden = !hint;
    $('hint').textContent = hint;

    // Redrawn only when a price, the purse or the step has changed, so a button is never
    // swapped under a click by the news of someone walking past.
    const neon = w.market.filter((ware) => ware.act === 'neon');
    const waresKey = `${document.documentElement.lang}|${m.credits}|${step}|` + neon.map((ware) => `${ware.id}:${ware.price}`).join();
    if (waresKey === shownWares) return;
    shownWares = waresKey;
    $('wares').replaceChildren(...neon.map((ware) => {
      // The lock's key goes for whatever the player has, should they be short, as the backend sells it.
      const key = ware.id === 'decryptor' && step === 'exchange';
      const deal = key && m.credits > 0 && m.credits < ware.price;
      const price = deal ? m.credits : ware.price;
      const button = h('button', { onclick: () => live.send({ type: 'buy', ware: ware.id }) }, t('exchange.buy'));
      button.disabled = m.credits < price;
      return h('div', { class: 'ware' + (key ? ' key' : '') },
        h('span', { class: 'icon' }, h('img', { src: item(ware.item), alt: '' })),
        h('span', { class: 'n' }, (ware.count > 1 ? ware.count + ' × ' : '') + t('ware.' + ware.id)),
        h('span', { class: 'd' }, t('ware.' + ware.id + '.desc')),
        h('span', { class: 'buy' },
          h('span', { class: 'p' }, deal ? h('s', {}, String(ware.price)) : null, credits(price),
            deal ? h('em', {}, t('exchange.deal')) : null),
          button));
    }));
  }

  function restart(el: HTMLElement, name: string): void {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }

  function bump(id: string, value: number, before: number): void {
    const el = $(id);
    el.textContent = value.toLocaleString();
    if (before >= 0 && before !== value) restart(el, 'bump');
  }

  function status(text: string, kind: 'ok' | 'bad'): void {
    const el = $('status');
    el.textContent = text;
    el.className = 'status ' + kind;
    restart(el, 'flash');
  }

  live.on('me', (m: Me) => {
    me = m;
    render();
  });
  live.on('world', (w: World) => {
    world = w;
    render();
  });
  live.on('exchanged', (e: { coins: number; credits: number; rate: number }) => {
    playSound('minecraft:block.amethyst_block.chime', { volume: 0.8, pitch: 1.2 });
    playSound('minecraft:entity.experience_orb.pickup', { volume: 0.5 });
    status(t('exchange.done', { coins: e.coins, credits: e.credits, rate: rateText(e.rate) }), 'ok');
  });
  live.on('bought', (b: { ware: string; price: number }) => {
    playSound('minecraft:block.note_block.chime', { volume: 0.6, pitch: 1.5 });
    status(t('exchange.bought', { ware: t('ware.' + b.ware) }) + ' · ' + credits(b.price), 'ok');
  });
  live.on('error', (e: { key: string; params?: Record<string, string | number> }) => {
    playSound('minecraft:block.note_block.bass', { volume: 0.5 });
    status(message(e), 'bad');
  });
  onLanguage(render);
}
