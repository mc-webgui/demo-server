import { control, type Control } from './keys';
import { mountTrails } from './trails-page';

// Orbit Trails in a window: the player's seat at the game. Opening it takes a seat; WASD or the
// arrows steer, whatever the keyboard layout: see keys.ts.
const { predictor } = mountTrails('window');

const TURNS: Partial<Record<Control, number>> = { up: 0, right: 1, down: 2, left: 3 };

addEventListener('keydown', (event) => {
  const c = control(event);
  const d = c && TURNS[c];
  if (d === undefined || d === null) return;
  event.preventDefault();
  // A turn shows at once and carries the cell it was made at: see trails-predict.ts.
  if (!event.repeat) predictor!.press(d);
});

// What the prediction has had to put right, on the canvas, for anyone checking the game on a bad line.
const field = document.getElementById('field')!;
setInterval(() => {
  for (const [k, v] of Object.entries(predictor!.stats)) field.dataset[k] = String(v);
}, 500);
