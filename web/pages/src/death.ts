import { deathStore, playSound, respawn } from '@webgui/client';
import { languageKnown, t } from './i18n';
import { h, setUp } from './kit';
import { Live, type Me } from './live';

// The page writes its words once, so it starts when it knows the player's language.
languageKnown().then(start);

function start(): void {
  // The death screen: what the game says about the death, plus what the backend knows about the
  // journey. A fall from the cliff is a step, so it reads as one.
  setUp({ zoomTo: 960 });
  const live = new Live('death');
  const $ = (id: string) => document.getElementById(id)!;

  $('respawn').textContent = t('death.respawn');
  $('respawn').addEventListener('click', () => respawn());

  let leap = false;
  function showDeath(): void {
    const death = deathStore.get();
    $('cause').textContent = leap ? t('death.leap.sub') : death?.deathMessage ?? '';
    ($('respawn') as HTMLButtonElement).disabled = death ? !death.canRespawn : false;
  }
  showDeath();
  deathStore.subscribe(showDeath);

  // The backend may hear of the fall before this page is open, so the journey itself tells:
  // right after the leap, the next step is the way back to the square.
  function showMe(me: Me): void {
    if (me.steps[me.step]?.id === 'finale') leap = true;
    $('title').textContent = leap ? t('death.leap') : t('death.title');
    showDeath();
    document.body.classList.toggle('leap', leap);
    $('score').textContent = t('death.score', { n: Math.min(me.step + 1, me.steps.length), total: me.steps.length, coins: me.coins });
    $('steps').replaceChildren(...me.steps.map((_, i) => h('i', { class: i < me.step ? 'done' : '' })));
    $('deaths').textContent = t('death.deaths', { n: me.deaths });
  }

  $('title').textContent = t('death.title');
  live.on('progress', (p: { done: string }) => {
    if (p.done === 'cliff') {
      leap = true;
      playSound('minecraft:ui.toast.challenge_complete', { volume: 0.5 });
      if (live.me) showMe(live.me);
    }
  });
  live.on('me', showMe);
}
