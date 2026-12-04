import { mountTrails } from './trails-page';

// Orbit Trails in a window: the player's seat at the game. Opening it takes a seat; the keys
// steer, by where they are on the keyboard, so any layout works.
const { predictor } = mountTrails('window');

const KEYS: Record<string, number> = {
  KeyW: 0, ArrowUp: 0,
  KeyD: 1, ArrowRight: 1,
  KeyS: 2, ArrowDown: 2,
  KeyA: 3, ArrowLeft: 3,
};

addEventListener('keydown', (event) => {
  const d = KEYS[event.code];
  if (d === undefined) return;
  event.preventDefault();
  // A turn shows at once and carries the cell it was made at: see trails-predict.ts.
  if (!event.repeat) predictor!.press(d);
});

// What the prediction has had to put right, on the canvas, for anyone checking the game on a bad line.
const field = document.getElementById('field')!;
setInterval(() => {
  for (const [k, v] of Object.entries(predictor!.stats)) field.dataset[k] = String(v);
}, 500);
