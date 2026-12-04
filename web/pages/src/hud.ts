import { clientStore, playSound } from '@webgui/client';
import { message, onLanguage, t } from './i18n';
import './cinema';
import { h, item, setUp } from './kit';
import { Live, type Act, type FeedEntry, type Me, type Station } from './live';

setUp({ zoomTo: 960 });
const live = new Live('hud');
const $ = (id: string) => document.getElementById(id)!;

/** Which world the player is in, from the game; the step's world until the game says. */
const WORLDS: Record<string, Act> = { 'minecraft:webgui_neon': 'neon', 'minecraft:webgui_orbit': 'orbit' };
function act(): Act {
  const dimension = clientStore.get()?.dimension;
  return dimension ? (WORLDS[dimension] ?? 'village') : (me?.act ?? 'village');
}

/** Each world dresses the HUD its own way: the village's game look, the district's neon, the station's glass. */
function theme(): void {
  const now = act();
  if (document.body.dataset.act === now) return;
  document.body.dataset.act = now;
  showMe();
}
$('status').textContent = t('reconnecting');

let me: Me | null = null;

function showMe(): void {
  const m = me;
  if (!m) return;
  $('quest').hidden = false;
  // Money is the world's: coins at home, credits in the district and beyond.
  const credits = act() !== 'village';
  ($('coin-icon') as HTMLImageElement).src = item(credits ? 'amethyst_shard' : 'gold_nugget');
  $('coins').textContent = String(credits ? m.credits : m.coins);
  if (m.finished) {
    $('step').textContent = t('journey.complete');
    // Done: the HUD now leads to the game in whichever world the player is in.
    $('goal').textContent = t('games.' + act());
  } else {
    $('step').textContent = t('step.of', { n: m.step + 1, total: m.steps.length });
    $('goal').textContent = t('goal.' + m.steps[m.step].id);
  }
  $('dots').replaceChildren(...m.steps.map((_, i) => h('i', { class: i < m.step ? 'done' : i === m.step ? 'now' : '' })));
  $('hint').replaceChildren(h('b', {}, 'F6'), ' ' + t('hud.hint'));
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

live.on('progress', (p: { done: string; reward: number; currency?: string; finished: boolean }) => {
  playSound(p.finished ? 'minecraft:ui.toast.challenge_complete' : 'minecraft:entity.player.levelup', { volume: 0.6 });
  $('banner-title').textContent = p.finished ? t('journey.complete.banner') : t('step.complete');
  $('banner-text').textContent = p.reward ? t(p.currency === 'credits' ? 'credits.plus' : 'coins.plus', { n: p.reward }) : '';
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
  const target = me?.finished ? gameStation() : me?.station;
  // Only toward a place in the world the player is in.
  if (!c || !target || (target.world && c.dimension && target.world !== c.dimension)) {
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

/** Once the journey is done, the arcade's game in the world the player is in. */
function gameStation(): Station | null {
  return live.world?.stations.find((s) => s.id === 'games-' + act()) ?? null;
}

clientStore.subscribe(() => {
  theme();
  point();
});
theme();
