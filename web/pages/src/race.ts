import './i18n-race';
import { mountRace } from './race-page';

// Neon Drift's window: the race close behind the player's car, steered from the keyboard.
const { link, own } = mountRace('window');

// Keys by where they sit, not what they print, so any keyboard layout drives the same.
const pressed = new Set<string>();
const GAS = ['KeyW', 'ArrowUp'];
const BRAKE = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const BOOST = ['Space', 'ShiftLeft', 'ShiftRight'];
const ALL = new Set([...GAS, ...BRAKE, ...LEFT, ...RIGHT, ...BOOST]);

const any = (keys: string[]) => keys.some((k) => pressed.has(k));
let sent = '';
function send(force = false): void {
  const input = {
    t: (any(GAS) ? 1 : 0) - (any(BRAKE) ? 1 : 0),
    s: (any(RIGHT) ? 1 : 0) - (any(LEFT) ? 1 : 0),
    b: any(BOOST) ? 1 : 0,
  };
  const key = JSON.stringify(input);
  if (key === sent && !force) return;
  sent = key;
  own?.pressed(link.input(input, true), input);
}

addEventListener('keydown', (event) => {
  if (!ALL.has(event.code)) return;
  event.preventDefault();
  pressed.add(event.code);
  send();
});
addEventListener('keyup', (event) => {
  if (!ALL.has(event.code)) return;
  event.preventDefault();
  pressed.delete(event.code);
  send();
});
// Keys held when the window loses focus would otherwise stay down.
addEventListener('blur', () => {
  pressed.clear();
  send();
});
// The room ignores what comes before the start, so what is held is said again when it goes,
// and now and then while it runs.
link.onRoom((room) => {
  if (room.phase === 'play') send(true);
});
setInterval(() => {
  if (link.room?.phase === 'play') send(true);
}, 400);
