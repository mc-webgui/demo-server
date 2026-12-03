import { clientStore, playSound } from '@webgui/client';
import { message, onLanguage, t } from './i18n';
import { h, item, setUp } from './kit';
import { Live, type FeedEntry, type Me } from './live';

setUp({ zoomTo: 960 });
const live = new Live('hud');
const $ = (id: string) => document.getElementById(id)!;
($('coin-icon') as HTMLImageElement).src = item('gold_nugget');
$('status').textContent = t('reconnecting');

let me: Me | null = null;

function showMe(): void {
  const m = me;
  if (!m) return;
  $('quest').hidden = false;
  $('coins').textContent = String(m.coins);
  if (m.finished) {
    $('step').textContent = t('journey.complete');
    $('goal').textContent = t('journey.again');
  } else {
    $('step').textContent = t('step.of', { n: m.step + 1, total: m.steps.length });
    $('goal').textContent = t('goal.' + m.steps[m.step].id);
  }
  $('dots').replaceChildren(...m.steps.map((_, i) => h('i', { class: i < m.step ? 'done' : i === m.step ? 'now' : '' })));
  point();
}

live.on('me', (m: Me) => {
  me = m;
  showMe();
});
onLanguage(() => {
  showMe();
  $('status').textContent = t('reconnecting');
});

// What happens to everyone else, as it happens, in this player's language.
let seen = 0;
live.on('world', (w) => {
  if (seen === 0) {
    seen = w.feed[0]?.at ?? Date.now();
    return;
  }
  const fresh = (w.feed as FeedEntry[]).filter((e) => e.at > seen).reverse();
  for (const entry of fresh) {
    seen = Math.max(seen, entry.at);
    const el = h('div', { class: 'entry glass mc' }, message(entry));
    $('feed').prepend(el);
    setTimeout(() => el.classList.add('old'), 7000);
    setTimeout(() => el.remove(), 7700);
  }
  while ($('feed').children.length > 4) $('feed').lastElementChild!.remove();
});

live.on('progress', (p: { done: string; reward: number; finished: boolean }) => {
  playSound(p.finished ? 'minecraft:ui.toast.challenge_complete' : 'minecraft:entity.player.levelup', { volume: 0.6 });
  $('banner-title').textContent = p.finished ? t('journey.complete.banner') : t('step.complete');
  $('banner-text').textContent = p.reward ? t('coins.plus', { n: p.reward }) : '';
  $('banner').hidden = false;
  $('banner').style.animation = 'none';
  void $('banner').offsetWidth;
  $('banner').style.animation = '';
  setTimeout(() => ($('banner').hidden = true), 2600);
});

live.on('error', (e: { key: string; params?: Record<string, string | number> }) => {
  playSound('minecraft:block.note_block.bass', { volume: 0.5 });
  const el = h('div', { class: 'entry glass mc c-red' }, message(e));
  $('feed').prepend(el);
  setTimeout(() => el.remove(), 6000);
});

live.on('status', (s: string) => {
  $('status').hidden = s !== 'offline';
});

/** Turns the arrow toward the station of the current step, from where the player looks. */
function point(): void {
  const c = clientStore.get();
  const target = me?.station;
  if (!c || !target || me?.finished) {
    $('pointer').hidden = true;
    return;
  }
  const dx = target.x - c.pos.x;
  const dz = target.z - c.pos.z;
  const distance = Math.hypot(dx, dz);
  if (distance < target.radius) {
    $('pointer').hidden = true;
    return;
  }
  // Minecraft yaw: 0 faces +z (south), 90 faces -x (west).
  const bearing = (Math.atan2(-dx, dz) * 180) / Math.PI;
  const turn = ((((bearing - c.look.yaw) % 360) + 540) % 360) - 180;
  $('pointer').hidden = false;
  $('arrow').style.transform = `rotate(${turn}deg)`;
  $('distance').textContent = t('metres', { name: t('station.' + target.id), n: Math.round(distance) });
}

clientStore.subscribe(point);
