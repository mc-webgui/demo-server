import { playSound } from '@webgui/client';
import { Dialogue } from './dialogue';
import { languageKnown, t } from './i18n';
import { h, setUp } from './kit';
import { Live, type Me } from './live';
import './neon';
import './neon-dialogue.css';

// Juno, the fixer at the noodle bar: the one who sends a newcomer up the spire.
languageKnown().then(start);

function start(): void {
  setUp({ zoomTo: 960 });
  const live = new Live('fixer');
  const bye = { text: t('fixer.bye'), then: () => undefined };
  const noodles = { text: t('fixer.noodles'), then: 'noodles' };

  const dialogue = new Dialogue({
    start: {
      text: t('fixer.start'),
      choices: [
        { text: t('fixer.start.where'), then: 'job' },
        { text: t('fixer.start.who'), then: 'who' },
        { text: t('fixer.start.later'), then: () => undefined },
      ],
    },
    who: { text: t('fixer.who'), choices: [{ text: t('fixer.who.back'), then: 'job' }] },
    job: {
      text: t('fixer.job'),
      choices: [
        { text: t('fixer.job.in'), then: () => accept() },
        { text: t('fixer.job.caught'), then: 'caught' },
      ],
    },
    caught: { text: t('fixer.caught'), choices: [{ text: t('fixer.job.in'), then: () => accept() }] },
    go: { text: t('fixer.go'), choices: [{ text: t('fixer.go.ok'), then: () => undefined }] },
    noodles: { text: t('fixer.noodles.text'), choices: [bye] },
    exchange: { text: t('fixer.exchange'), choices: [noodles, bye] },
    hack: { text: t('fixer.hack'), choices: [noodles, bye] },
    elevator: { text: t('fixer.elevator'), choices: [noodles, bye] },
    after: { text: t('fixer.after'), choices: [noodles, bye] },
    before: { text: t('fixer.before'), choices: [bye] },
  }, { name: 'Juno', role: t('fixer.role'), skin: 'entity/player/slim/ari' });

  // The role in the district's type, and a line over the box: a channel, not a chat.
  document.querySelector('.name .c-gray')?.classList.replace('c-gray', 'role');
  document.querySelector('.dialog')?.append(h('div', { class: 'channel' }, h('b', {}, '●'), ' ch.07 · enc'));

  function accept(): string {
    live.send({ type: 'talk', npc: 'fixer', choice: 'accept' });
    playSound('minecraft:block.note_block.chime', { volume: 0.5, pitch: 1.4 });
    return 'go';
  }

  let started = false;
  live.on('me', (me: Me) => {
    if (started) return;
    started = true;
    const at = me.steps.findIndex((s) => s.id === 'fixer');
    const current = me.steps[me.step]?.id;
    if (me.finished || me.step > me.steps.findIndex((s) => s.id === 'elevator')) dialogue.say('after');
    else if (me.step < at) dialogue.say('before');
    else if (current === 'fixer') dialogue.say('start');
    else dialogue.say(current);
  });
}
