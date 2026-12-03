import { Dialogue } from './dialogue';
import { languageKnown, t } from './i18n';
import { clock, setUp } from './kit';
import { Live, type Me } from './live';

// The page writes its words once, so it starts when it knows the player's language.
languageKnown().then(start);

function start(): void {
  setUp({ zoomTo: 960 });
  const live = new Live('guide');

  const dialogue = new Dialogue({
    start: {
      text: t('guide.start'),
      choices: [
        { text: t('guide.start.go'), then: 'route' },
        { text: t('guide.start.how'), then: 'how' },
        { text: t('guide.start.later'), then: () => undefined },
      ],
    },
    how: { text: t('guide.how'), choices: [{ text: t('guide.start.go'), then: 'route' }] },
    route: { text: t('guide.route'), choices: [{ text: t('guide.route.go'), then: () => accept() }] },
    next: { text: '', choices: [{ text: t('guide.next.ok'), then: () => undefined }] },
    done: {
      text: '',
      choices: [
        { text: t('guide.done.again'), then: () => { live.send({ type: 'talk', npc: 'guide', choice: 'restart' }); } },
        { text: t('goodbye'), then: () => undefined },
      ],
    },
  }, { name: 'Marlow', role: t('guide.role'), profession: 'cartographer' });

  function accept(): void {
    live.send({ type: 'talk', npc: 'guide', choice: 'accept' });
  }

  let started = false;
  live.on('me', (me: Me) => {
    if (started) return;
    started = true;
    if (me.finished) {
      dialogue.lines.done.text = t('guide.done', { time: clock((me.finishedAt ?? me.startedAt) - me.startedAt) });
      dialogue.say('done');
    } else if (me.step > 0) {
      const goal = t('goal.' + me.steps[me.step].id);
      dialogue.lines.next.text = t('guide.next', { goal: goal.charAt(0).toLowerCase() + goal.slice(1) });
      dialogue.say('next');
    } else {
      dialogue.say('start');
    }
  });
}
