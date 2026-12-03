import { clientStore } from '@webgui/client';
import { Dialogue } from './dialogue';
import { languageKnown, t } from './i18n';
import { h, item, setUp } from './kit';
import { Live, type Me } from './live';

// The page writes its words once, so it starts when it knows the player's language.
languageKnown().then(start);

function start(): void {
  setUp({ zoomTo: 960 });
  const live = new Live('smith');

  // What the player holds, straight from the game: the page sees the hotbar as it changes.
  const slot = h('span', { class: 'mc-slot', style: { width: '36px', height: '36px', backgroundSize: '36px 36px' } });
  const label = h('div', { class: 'mc' });
  const side = h('div', {},
    h('div', { class: 'mc c-yellow' }, t('smith.hand')),
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' } }, slot, label),
    h('div', { class: 'mc c-gray', style: { marginTop: '6px' } }, t('smith.hand.hint')));

  function showHand(): void {
    const c = clientStore.get();
    const held = c?.hotbar?.[c.selectedSlot ?? 0] ?? null;
    slot.replaceChildren(...(held ? [h('img', { src: item(held.id), style: { width: '32px', height: '32px', left: '2px', top: '2px' } })] : []));
    label.textContent = held ? held.name : t('smith.nothing');
    label.className = 'mc ' + (held?.id === 'minecraft:spyglass' ? 'c-green' : 'c-gray');
  }
  showHand();
  clientStore.subscribe(showHand);

  const dialogue = new Dialogue({
    ask: {
      text: t('smith.ask'),
      choices: [
        { text: t('smith.ask.show'), then: () => { live.send({ type: 'show' }); return 'ask'; } },
        { text: t('smith.ask.later'), then: () => undefined },
      ],
    },
    thanks: { text: t('smith.thanks'), choices: [{ text: t('smith.thanks.ok'), then: () => undefined }] },
    idle: { text: t('smith.idle'), choices: [{ text: t('goodbye'), then: () => undefined }] },
    wrong: {
      text: t('smith.wrong'),
      choices: [
        { text: t('smith.wrong.again'), then: () => { live.send({ type: 'show' }); return 'wrong'; } },
        { text: t('smith.ask.later'), then: () => undefined },
      ],
    },
  }, { name: 'Brann', role: t('smith.role'), profession: 'weaponsmith', side });

  let started = false;
  live.on('me', (me: Me) => {
    if (started) return;
    started = true;
    dialogue.say(me.steps[me.step]?.id === 'workshop' ? 'ask' : 'idle');
  });
  live.on('progress', (p: { done: string }) => {
    if (p.done === 'workshop') dialogue.say('thanks');
  });
  live.on('error', () => dialogue.say('wrong'));
}
