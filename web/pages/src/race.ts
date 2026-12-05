import './i18n-race';
import { control, type Control } from './keys';
import { mountRace } from './race-page';

// Neon Drift's window: the race close behind the player's car, steered from the keyboard.
const { link, own } = mountRace('window');

// WASD or the arrows, and space or shift for the boost, whatever the keyboard layout: see keys.ts.
// What is held is kept by key code, so two keys for one control are two presses.
const pressed = new Map<number | string, Control>();

const any = (c: Control) => [...pressed.values()].includes(c);
let sent = '';
function send(force = false): void {
  const input = {
    t: (any('up') ? 1 : 0) - (any('down') ? 1 : 0),
    s: (any('right') ? 1 : 0) - (any('left') ? 1 : 0),
    b: any('boost') ? 1 : 0,
  };
  const key = JSON.stringify(input);
  if (key === sent && !force) return;
  sent = key;
  own?.pressed(link.input(input, true), input);
}

const held = (event: KeyboardEvent) => event.keyCode || event.code || event.key;
addEventListener('keydown', (event) => {
  const c = control(event);
  if (!c) return;
  event.preventDefault();
  pressed.set(held(event), c);
  send();
});
addEventListener('keyup', (event) => {
  if (!control(event)) return;
  event.preventDefault();
  pressed.delete(held(event));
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
