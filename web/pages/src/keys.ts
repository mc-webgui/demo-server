/**
 * Which of the games' controls a key press is. The key code comes first: it names the key the
 * same way on every layout and in every game version, while the in-game browser does not
 * always fill in `code` (on some versions the arrows arrive as the keypad's keys, or with no
 * code at all). `code` and `key` are checked after it, for whatever the key code leaves out.
 */
export type Control = 'up' | 'down' | 'left' | 'right' | 'boost';

const BY_KEY_CODE: Record<number, Control> = {
  87: 'up', 38: 'up', 104: 'up', // W, arrow up, keypad 8
  83: 'down', 40: 'down', 98: 'down', // S, arrow down, keypad 2
  65: 'left', 37: 'left', 100: 'left', // A, arrow left, keypad 4
  68: 'right', 39: 'right', 102: 'right', // D, arrow right, keypad 6
  32: 'boost', 16: 'boost', // space, shift
};

const BY_CODE: Record<string, Control> = {
  KeyW: 'up', ArrowUp: 'up', Numpad8: 'up',
  KeyS: 'down', ArrowDown: 'down', Numpad2: 'down',
  KeyA: 'left', ArrowLeft: 'left', Numpad4: 'left',
  KeyD: 'right', ArrowRight: 'right', Numpad6: 'right',
  Space: 'boost', ShiftLeft: 'boost', ShiftRight: 'boost',
};

// What the keys print, on an English and a Russian layout.
const BY_KEY: Record<string, Control> = {
  w: 'up', ц: 'up', arrowup: 'up',
  s: 'down', ы: 'down', arrowdown: 'down',
  a: 'left', ф: 'left', arrowleft: 'left',
  d: 'right', в: 'right', arrowright: 'right',
  ' ': 'boost', shift: 'boost',
};

export function control(event: KeyboardEvent): Control | null {
  return BY_KEY_CODE[event.keyCode] ?? BY_CODE[event.code] ?? BY_KEY[event.key?.toLowerCase()] ?? null;
}
