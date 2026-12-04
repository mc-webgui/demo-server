import { ArcadeLink, ArcadeOverlay } from './arcade';
import { onLanguage, t } from './i18n';
import './i18n-sheep';
import { setUp } from './kit';
import { COLOURS, Field, type SheepView } from './sheep-draw';
import { H, stepDog, W, type Dog, type Pen } from './sheep-dog';
import './sheep.css';

// Sheepdog Trials in the player's own window: they take a seat as it opens, and their dog runs
// wherever they point on the meadow.
setUp();
const $ = (id: string) => document.getElementById(id)!;
const link = new ArcadeLink<SheepView>('sheep', 'window');
const field = new Field($('field') as HTMLCanvasElement);
const overlay = new ArcadeOverlay($('stage'), link, { title: 'arcade.sheep', howTo: 'sheep.how', colours: COLOURS });
// The ping sits in the header beside the way out, not over a pen on the meadow.
if (overlay.netElement) $('esc').before(overlay.netElement);

function words(): void {
  $('title').textContent = t('arcade.sheep');
  $('goal').textContent = t('sheep.goal');
  $('esc').textContent = t('sheep.esc');
  $('how').textContent = t('sheep.how');
}
words();
onLanguage(words);

/** Where the player points, in blocks of the meadow. */
let cursor: [number, number] | null = null;
let sent: [number, number] | null = null;
let lastSend = 0;

addEventListener('mousemove', (e) => {
  cursor = field.toField(e.clientX, e.clientY);
});
addEventListener('mouseleave', () => {
  cursor = null;
});

/** Sends the pointer about thirty times a second, and only when it has moved. */
function sendCursor(now: number): void {
  if (!cursor || now - lastSend < 33) return;
  if (sent && Math.abs(sent[0] - cursor[0]) < 0.05 && Math.abs(sent[1] - cursor[1]) < 0.05) return;
  sent = [cursor[0], cursor[1]];
  lastSend = now;
  link.input({ x: Math.round(cursor[0] * 100) / 100, y: Math.round(cursor[1] * 100) / 100 }, true);
}

/**
 * The player's own dog runs here, with the backend's own rules (pages/src/sheep-dog.ts), so it
 * answers the mouse at once. The backend's word of it is always old by the time it arrives: it
 * is set against where this dog was that long ago, not where it is now, and only the difference
 * is taken up, a little at a time. So a long line does not drag the dog back.
 */
const STEP = 1 / 30;
/** A difference this large means the two have parted ways: start again from the backend's. */
const SNAP = 4;
/** Differences smaller than the backend's rounding are not differences. */
const DEADZONE = 0.12;

let dog: Dog | null = null;
let before: [number, number] = [0, 0];
let owed = 0;
let pens: Pen[] = [];
/** Where the dog was, by server time, after each step. */
const path: { at: number; x: number; y: number }[] = [];

function pensOf(view: SheepView): Pen[] {
  return view.pens.map((p) => ({ x0: p[0], y0: p[1], x1: p[2], y1: p[3], side: p[4] as 1 | -1, g0: p[5], g1: p[6] }));
}

link.onView((view, message) => {
  const seat = link.seat;
  const d = view.dogs[seat];
  if (!dog || !d || link.room?.phase !== 'play') return;
  // The backend's dog at the time of this picture moved on what this window sent half a line
  // before: that is the moment to compare with.
  const then = message.now - Math.min(400, link.rtt / 2);
  let i = path.length - 1;
  while (i > 0 && path[i].at > then) i--;
  const was = path[i];
  if (!was) return;
  const ex = d[0] / 10 - was.x;
  const ey = d[1] / 10 - was.y;
  const err = Math.hypot(ex, ey);
  if (err < DEADZONE) return;
  const k = err > SNAP ? 1 : 0.25;
  dog.x += ex * k;
  dog.y += ey * k;
  before = [before[0] + ex * k, before[1] + ey * k];
  for (const p of path) {
    p.x += ex * k;
    p.y += ey * k;
  }
});

function predict(dt: number, seat: number): { at: [number, number]; left: boolean; moving: boolean } | null {
  const view = link.latest();
  const d = view?.dogs[seat];
  if (!view || !d) {
    dog = null;
    return null;
  }
  if (!dog) {
    const x = d[0] / 10;
    const y = d[1] / 10;
    dog = { x, y, vx: 0, vy: 0, tx: x, ty: y, left: d[2] === 1 };
    before = [x, y];
    path.length = 0;
    owed = 0;
    pens = pensOf(view);
  }
  if (cursor) {
    // As the backend keeps the target: anywhere on the field.
    dog.tx = Math.max(0, Math.min(W, cursor[0]));
    dog.ty = Math.max(0, Math.min(H, cursor[1]));
  }
  owed = Math.min(owed + dt, 0.25);
  while (owed >= STEP) {
    before = [dog.x, dog.y];
    stepDog(dog, pens, STEP);
    owed -= STEP;
    path.push({ at: link.trueNow(), x: dog.x, y: dog.y });
    while (path.length > 2 && path[0].at < link.trueNow() - 1500) path.shift();
  }
  // Drawn between its last two steps, so it moves smoothly at any frame rate.
  const f = owed / STEP;
  return {
    at: [before[0] + (dog.x - before[0]) * f, before[1] + (dog.y - before[1]) * f],
    left: dog.left,
    moving: Math.hypot(dog.vx, dog.vy) > 1.2,
  };
}

let lastFrame = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  const room = link.room;
  const phase = room?.phase;
  const seat = link.seat;
  const live = phase === 'countdown' || phase === 'play' || phase === 'over';
  const playing = phase === 'play' && seat >= 0;
  if (playing) sendCursor(now);
  // Paused for someone's line, the dog waits with everything else.
  const held = playing && (room!.paused || room!.resumeAt > link.serverNow());
  const mine = playing && !held ? predict(dt, seat) : null;
  if (!playing) dog = null;
  field.draw(live ? link.sample() : null, {
    names: room?.players.map((p) => p.name) ?? [],
    me: live ? seat : -1,
    myDog: mine?.at ?? null,
    myGait: mine ? { left: mine.left, moving: mine.moving } : null,
    cursor: playing ? cursor : null,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
