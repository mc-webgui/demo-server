import { addStrings, lang, plural, t } from './i18n';

// The arcade, live: the four games' big screens as they are in the worlds, for a page outside
// the game such as the docs. The screens watch their games without a token; this page only
// asks the backend now and then how many are online and what each game is doing.

addStrings({
  en: {
    'watch.live': 'Live',
    'watch.quiet': 'Arcade',
    'watch.online': '{n} online',
    'watch.nobody': 'Nobody online right now',
    'watch.playing': 'Match on · {n}',
    'watch.over': 'Match over',
    'watch.waiting': '{n} waiting',
    'watch.free': 'Waiting for players',
    'watch.village': 'Brightwater',
    'watch.neon': 'Neon district',
    'watch.orbit': 'Halcyon station',
  },
  ru: {
    'watch.live': 'В эфире',
    'watch.quiet': 'Аркада',
    'watch.online': '{n} онлайн',
    'watch.nobody': 'Сейчас никого нет',
    'watch.playing': 'Идёт матч · {n}',
    'watch.over': 'Матч окончен',
    'watch.waiting': 'Ждут: {n}',
    'watch.free': 'Ждём игроков',
    'watch.village': 'Брайтуотер',
    'watch.neon': 'Неоновый район',
    'watch.orbit': 'Станция Халкион',
  },
});

interface Status {
  online: number;
  games: Record<string, { phase: 'lobby' | 'countdown' | 'play' | 'over'; players: number }>;
}

/** Each game's screen at the size it has in the world, so it draws exactly as players see it. */
const GAMES = [
  { id: 'sheep', world: 'watch.village', width: 864, height: 486 },
  { id: 'hockey', world: 'watch.neon', width: 768, height: 432 },
  { id: 'race', world: 'watch.neon', width: 768, height: 432 },
  { id: 'trails', world: 'watch.orbit', width: 768, height: 432 },
];

function players(n: number): string {
  if (lang() === 'ru') return `${n} ${plural(n, 'игрок', 'игрока', 'игроков')}`;
  return `${n} ${n === 1 ? 'player' : 'players'}`;
}

document.documentElement.lang = lang();
document.getElementById('address')!.textContent = location.hostname;
const grid = document.getElementById('grid')!;
const cells = new Map<string, { cell: HTMLElement; state: HTMLElement }>();

for (const game of GAMES) {
  const cell = document.createElement('section');
  cell.className = 'cell';
  cell.innerHTML = '<div class="label"><div class="row"><b></b><span class="state"></span></div><span class="where"></span></div>'
    + '<div class="screen"><iframe loading="lazy" tabindex="-1"></iframe></div>';
  cell.querySelector('b')!.textContent = t(`arcade.${game.id}`);
  cell.querySelector('.where')!.textContent = t(game.world);
  const frame = cell.querySelector('iframe')!;
  frame.title = t(`arcade.${game.id}`);
  frame.width = String(game.width);
  frame.height = String(game.height);
  frame.src = `./${game.id}-screen.html?lang=${lang()}`;
  const screen = cell.querySelector<HTMLElement>('.screen')!;
  new ResizeObserver(() => {
    frame.style.transform = `scale(${screen.clientWidth / game.width})`;
  }).observe(screen);
  grid.append(cell);
  cells.set(game.id, { cell, state: cell.querySelector<HTMLElement>('.state')! });
}

function show(status: Status): void {
  let anyMatch = false;
  for (const [id, { cell, state }] of cells) {
    const game = status.games[id];
    const playing = game?.phase === 'play' || game?.phase === 'countdown';
    anyMatch ||= playing;
    cell.classList.toggle('playing', playing);
    if (!game) state.textContent = '';
    else if (playing) state.textContent = t('watch.playing', { n: players(game.players) });
    else if (game.phase === 'over') state.textContent = t('watch.over');
    else if (game.players > 0) state.textContent = t('watch.waiting', { n: game.players });
    else state.textContent = t('watch.free');
  }
  document.getElementById('live')!.classList.toggle('on', anyMatch);
  document.getElementById('live-text')!.textContent = t(anyMatch ? 'watch.live' : 'watch.quiet');
  document.getElementById('online')!.textContent =
    status.online > 0 ? t('watch.online', { n: players(status.online) }) : t('watch.nobody');
}

async function poll(): Promise<void> {
  try {
    const response = await fetch('/status', { cache: 'no-store' });
    if (response.ok) show(await response.json());
  } catch {
    // The next poll tries again.
  }
}
poll();
setInterval(poll, 5000);

// A page that shows this one in a frame cannot see how tall it is: it is told, and grows to fit.
new ResizeObserver(() => {
  if (parent !== window) parent.postMessage({ type: 'webgui-watch', height: document.body.scrollHeight }, '*');
}).observe(document.body);
