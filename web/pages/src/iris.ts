import { closeGui, playSound } from '@webgui/client';
import { languageKnown, onLanguage, t } from './i18n';
import './i18n-orbit';
import { IrisHead } from './iris-head';
import { Live, type Me } from './live';
import { typeOut } from './orbit';

interface Choice {
  text: string;
  /** The next line, or nothing to close the window. */
  then: () => string | void;
}

// The line to the backend opens at once: it also tells the page the player's language. The
// conversation starts when that is known.
const live = new Live('iris');
languageKnown().then(start);

function start(): void {
  const $ = (id: string) => document.getElementById(id)!;

  // Laid out at 960 by 540 and scaled to the window, like the game scales its own.
  const win = $('win');
  const fit = () => (win.style.transform = `scale(${Math.min(innerWidth / 960, innerHeight / 540)})`);
  fit();
  addEventListener('resize', fit);

  const labels = () => {
    $('name').textContent = t('holo.name');
    $('role').textContent = t('iris.role');
    $('channel').textContent = t('iris.channel');
  };
  labels();
  onLanguage(labels);
  const head = new IrisHead($('head') as HTMLCanvasElement, { scale: 165, cx: 300, cy: 268, fps: 40 });

  const close = () => {
    closeGui();
    return undefined;
  };
  const accept = () => {
    live.send({ type: 'talk', npc: 'iris', choice: 'accept' });
    return 'accepted';
  };
  let name = '';
  const lines: Record<string, () => { text: string; choices: Choice[] }> = {
    hello: () => ({
      text: t('iris.hello', { name }),
      choices: [
        { text: t('iris.hello.place'), then: () => 'place' },
        { text: t('iris.hello.who'), then: () => 'who' },
      ],
    }),
    place: () => ({
      text: t('iris.place'),
      choices: [
        { text: t('iris.place.who'), then: () => 'who' },
        { text: t('iris.place.task'), then: () => 'task' },
      ],
    }),
    who: () => ({ text: t('iris.who'), choices: [{ text: t('iris.who.task'), then: () => 'task' }] }),
    task: () => ({
      text: t('iris.task'),
      choices: [
        { text: t('iris.task.accept'), then: accept },
        { text: t('iris.task.later'), then: () => 'later' },
      ],
    }),
    later: () => ({ text: t('iris.later'), choices: [{ text: t('iris.bye'), then: close }] }),
    accepted: () => ({ text: t('iris.accepted'), choices: [{ text: t('iris.bye'), then: close }] }),
    transmit: () => ({ text: t('iris.transmit'), choices: [{ text: t('iris.bye'), then: close }] }),
    cryo: () => ({
      text: t('iris.cryo'),
      choices: [{ text: t('iris.cryo.thanks'), then: () => 'farewell' }],
    }),
    farewell: () => ({ text: t('iris.cryo.bye'), choices: [{ text: t('iris.bye'), then: close }] }),
    home: () => ({ text: t('iris.home'), choices: [{ text: t('iris.bye'), then: close }] }),
    far: () => ({ text: t('iris.far'), choices: [{ text: t('iris.bye'), then: close }] }),
  };

  let finish: (() => void) | null = null;
  let choices: Choice[] = [];

  function say(id: string): void {
    const line = lines[id]();
    choices = line.choices;
    $('choices').replaceChildren();
    finish?.();
    playSound('minecraft:block.amethyst_block.chime', { volume: 0.35, pitch: 1.4 });
    finish = typeOut($('text'), line.text, (done) => (head.speaking = done < 1 ? 1 : 0), () => {
      finish = null;
      $('choices').replaceChildren(...choices.map((choice, n) => {
        const button = document.createElement('button');
        button.className = 'choice';
        button.style.animationDelay = `${n * 0.07}s`;
        const key = document.createElement('span');
        key.className = 'k';
        key.textContent = String(n + 1);
        const text = document.createElement('span');
        text.textContent = choice.text;
        button.append(key, text);
        button.addEventListener('click', () => pick(n));
        return button;
      }));
    });
  }

  function pick(n: number): void {
    const choice = choices[n];
    if (!choice) return;
    playSound('minecraft:ui.button.click', { volume: 0.25 });
    const next = choice.then();
    if (next) say(next);
  }

  // A click anywhere while she is still talking shows the whole line; number keys pick a choice.
  $('text').addEventListener('click', () => finish?.());
  addEventListener('keydown', (e) => {
    if (finish && (e.key === ' ' || e.key === 'Enter')) finish();
    else if (/^[1-9]$/.test(e.key)) pick(Number(e.key) - 1);
  });

  let started = false;
  live.on('me', (me: Me) => {
    if (started) return;
    started = true;
    name = me.name;
    const step = me.steps[me.step]?.id;
    if (me.finished || step === 'finale') say('home');
    else if (step === 'iris') say('hello');
    else if (step === 'transmit') say('transmit');
    else if (step === 'cryo') say('cryo');
    else say('far');
  });
}
