import { playSound } from '@webgui/client';
import { Dialogue, type Choice } from './dialogue';
import { lang, languageKnown, t } from './i18n';
import { h, item, setUp } from './kit';
import { Live, type Me, type World } from './live';

// The page writes its words once, so it starts when it knows the player's language.
languageKnown().then(start);

function start(): void {
  setUp({ zoomTo: 960 });
  const live = new Live('market');

  // The stall's side panel: the player's purse and the day's prices, live for everyone.
  const coins = h('span', { class: 'mc c-yellow' });
  const prices = h('div', { class: 'prices' });
  const side = h('div', {},
    h('div', { class: 'mc c-yellow' }, t('market.purse')),
    h('div', { class: 'purse' }, h('img', { class: 'icon16', src: item('gold_nugget') }), coins),
    h('div', { class: 'mc c-yellow', style: { marginTop: '8px' } }, t('market.prices')),
    h('div', { class: 'mc c-gray', style: { marginBottom: '3px' } }, t('market.prices.hint')),
    prices);

  const style = document.createElement('style');
  style.textContent = `
    .purse { display: flex; align-items: center; gap: 3px; margin-top: 3px; }
    .prices .ware { display: flex; align-items: center; gap: 4px; height: 19px; }
    .prices .ware .n { flex: 1; }
    .prices .up { color: #ff5555; } .prices .down { color: #55ff55; }
    .prices .flash { animation: flash .8s; }
    @keyframes flash { 0% { background: rgba(255, 255, 85, .35); } }
  `;
  document.head.append(style);

  const shop: Choice[] = [];
  const dialogue = new Dialogue({
    hello: {
      text: t('market.hello'),
      choices: shop,
    },
  }, { name: 'Tilda', role: t('market.role'), profession: 'farmer', side });

  let me: Me | null = null;
  let world: World | null = null;
  const lastPrice = new Map<string, number>();

  // World news comes all the time, mostly players moving: the stall and its answers are made
  // again only when a price or the purse has changed, so a button is never swapped under a click.
  let shown = '';

  function render(): void {
    if (!world || !me) return;
    const village = world.market.filter((w) => w.act === 'village');
    const key = `${lang()}|${me.coins}|` + village.map((w) => `${w.id}:${w.price}`).join();
    if (key === shown) return;
    shown = key;
    coins.textContent = String(me.coins);
    prices.replaceChildren(...world.market.filter((w) => w.act === 'village').map((w) => {
      const before = lastPrice.get(w.id);
      const trend = w.price > w.base ? 'up' : 'down';
      const row = h('div', { class: 'ware' + (before !== undefined && before !== w.price ? ' flash' : '') },
        h('span', { class: 'mc-slot' }, h('img', { src: item(w.item) })),
        h('span', { class: 'mc n' }, t('ware.' + w.id)),
        h('span', { class: 'mc ' + (w.price === w.base ? '' : trend) }, `${w.price}${w.price > w.base ? ' ▲' : ''}`));
      lastPrice.set(w.id, w.price);
      return row;
    }));
    shop.length = 0;
    for (const w of world.market.filter((x) => x.act === 'village')) {
      const name = t('ware.' + w.id);
      const what = (w.count > 1 ? w.count + ' × ' : '') + (lang() === 'en' ? name.toLowerCase() : name);
      shop.push({
        text: t('market.buy', { what, price: w.price }) + (me.coins < w.price ? t('market.short') : ''),
        then: () => {
          live.send({ type: 'buy', ware: w.id });
          return 'hello';
        },
      });
    }
    shop.push({ text: t('goodbye'), then: () => undefined });
    dialogue.refresh();
  }

  live.on('me', (m: Me) => { me = m; render(); });
  live.on('world', (w: World) => { world = w; render(); });
  live.on('bought', () => playSound('minecraft:entity.villager.yes', { volume: 0.7 }));
  live.on('error', () => playSound('minecraft:entity.villager.no', { volume: 0.7 }));

  let opened = false;
  live.on('world', () => {
    if (!opened) {
      opened = true;
      dialogue.say('hello');
    }
  });
}
