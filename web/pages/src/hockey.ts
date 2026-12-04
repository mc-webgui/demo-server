import { ArcadeLink, ArcadeOverlay, type Frame } from './arcade';
import { blend, COLOURS, HockeyRenderer, type HockeyView } from './hockey-draw';
import { glide, half, leadFor, moveMallet, substep, RATE, SUBSTEPS, type Mallet, type Puck } from './hockey-physics';
import { onLanguage, t } from './i18n';
import './i18n-hockey';
import './neon';
import './neon.css';

// Neon Hockey's window: the player sits at the table here. The mouse drives their mallet; the
// backend runs the match and sends it back.
//
// A line takes time, both ways. So the window does not draw the match as the backend last told
// it, which would be the past: it moves its own mallet at once, the way the backend will move
// it, and runs the puck on from the backend's newest word to now, against that mallet and the
// other one, with the shared physics. When the backend's next word differs, the puck eases over
// to it rather than jumping. The backend, for its part, counts a hit where this window saw one
// (server/games/hockey.ts), so the two agree.
document.body.dataset.theme = 'neon';
const link = new ArcadeLink<HockeyView>('hockey', 'window');
const canvas = document.getElementById('table') as HTMLCanvasElement;
const renderer = new HockeyRenderer(canvas, false);
new ArcadeOverlay(document.getElementById('game')!, link, {
  title: 'arcade.hockey',
  howTo: 'hockey.how',
  colours: COLOURS,
});

const leave = document.getElementById('leave')!;
const words = () => (leave.textContent = t('hockey.leave'));
words();
onLanguage(words);

/** No further ahead than this: past it, guessing does more harm than showing the past. */
const MAX_AHEAD_MS = 600;
/** How quickly the puck eases over to the backend's word, in seconds. */
const EASE = 0.07;
/** A difference this large is a goal or a serve: jump. */
const SNAP = 0.3;

// Where the mouse is over the table, kept to the player's own half as the backend keeps it.
let mouse: [number, number] | null = null;
let sentAt = 0;
let sent: [number, number] | null = null;

function own(seat: number): [number, number] | null {
  if (!mouse || seat < 0) return null;
  const box = half(seat);
  return [Math.max(box.x0, Math.min(box.x1, mouse[0])), Math.max(box.y0, Math.min(box.y1, mouse[1]))];
}

addEventListener('mousemove', (e) => {
  mouse = renderer.toTable(e.clientX, e.clientY);
});

/** Sends the mallet's place at most sixty times a second, and only when it moved. */
function send(): void {
  const room = link.room;
  const at = own(link.seat);
  if (!at || room?.phase !== 'play') return;
  const now = performance.now();
  if (now - sentAt < 16) return;
  if (sent && Math.abs(sent[0] - at[0]) < 0.001 && Math.abs(sent[1] - at[1]) < 0.001) return;
  sentAt = now;
  sent = at;
  link.input({ x: Math.round(at[0] * 1000) / 1000, y: Math.round(at[1] * 1000) / 1000 }, true);
}

// --- The player's own mallet, moved here as the backend will move it ------------------------

let mine: Mallet | null = null;
let owed = 0;
/** Where the mallet has been, by server time, for the puck to meet it there. */
const path: { at: number; x: number; y: number; vx: number; vy: number }[] = [];

function moveMine(dt: number, seat: number, server: [number, number]): Mallet {
  if (!mine) {
    mine = { x: server[0], y: server[1], vx: 0, vy: 0, tx: server[0], ty: server[1] };
    path.length = 0;
    owed = 0;
  }
  const at = own(seat);
  if (at) [mine.tx, mine.ty] = at;
  const sub = 1 / (RATE * SUBSTEPS);
  owed = Math.min(owed + dt, 0.1);
  let moved = false;
  while (owed >= sub) {
    moveMallet(mine, sub);
    owed -= sub;
    moved = true;
  }
  if (!moved) {
    mine.vx = 0;
    mine.vy = 0;
  }
  const now = link.trueNow();
  path.push({ at: now, x: mine.x, y: mine.y, vx: mine.vx, vy: mine.vy });
  while (path.length > 2 && path[0].at < now - 1500) path.shift();
  return mine;
}

/** The mallet as it was at a server time: between the two places either side of it. */
function mineAt(at: number, out: Mallet): Mallet {
  let i = path.length - 1;
  while (i > 0 && path[i - 1].at > at) i--;
  const b = path[i];
  const a = path[Math.max(0, i - 1)];
  const f = b.at > a.at ? Math.max(0, Math.min(1, (at - a.at) / (b.at - a.at))) : 1;
  out.x = a.x + (b.x - a.x) * f;
  out.y = a.y + (b.y - a.y) * f;
  out.vx = b.vx;
  out.vy = b.vy;
  return out;
}

// --- The puck, run on from the backend's newest word to now --------------------------------

interface Ahead {
  puck: Puck;
  /** A hit of this window's mallet on the way, if any: where and how hard. */
  hit: [number, number, number] | null;
}

const ghost: Mallet = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };

/**
 * The puck from a picture on to a server time, against this window's mallet as it was when the
 * puck got there, less `beyond`: on a line longer than the backend looks back for, the puck is
 * shown that much further ahead, and meets the mallet as it was that much earlier, as the
 * backend will have it meet.
 */
function runOn(frame: Frame<HockeyView>, until: number, seat: number, beyond: number): Ahead {
  const v = frame.view;
  const puck: Puck = { px: v.p[0], py: v.p[1], pvx: v.p[2], pvy: v.p[3], hit: [...v.h], wall: [...v.b], hitCooldown: [0, 0] };
  const o = v.m[1 - seat];
  // The other mallet stays where it was last seen: its player is as far away as the backend.
  const other: Mallet = { x: o[0], y: o[1], vx: 0, vy: 0, tx: o[0], ty: o[1] };
  const mallets: (Mallet | null)[] = [null, null];
  mallets[1 - seat] = other;
  const ahead = Math.min(MAX_AHEAD_MS, Math.max(0, until - frame.at)) / 1000;
  const dt = 1 / RATE;
  let done = 0;
  let at = frame.at;
  let hit: [number, number, number] | null = null;
  while (done < ahead - 1e-6) {
    const step = Math.min(dt, ahead - done);
    done += step;
    glide(puck, step);
    const subs = Math.max(1, Math.round((step / dt) * SUBSTEPS));
    for (let i = 0; i < subs; i++) {
      at += (step * 1000) / subs;
      mallets[seat] = mineAt(at - beyond, ghost);
      const before = puck.hit[0];
      const { scorer } = substep(puck, mallets, step / subs, false);
      // A hit on this window's own half can only be its own mallet's.
      const onMySide = seat === 0 ? puck.hit[1] < 1 : puck.hit[1] >= 1;
      if (puck.hit[0] !== before && !hit && onMySide) hit = [puck.hit[1], puck.hit[2], puck.hit[3]];
      // In the goal: it stays there until the backend says what happened.
      if (scorer >= 0) return { puck, hit };
    }
  }
  return { puck, hit };
}

/** The last second of pictures, to start the puck from one old enough. */
const recent: Frame<HockeyView>[] = [];
link.onView((view, message) => {
  recent.push({ at: message.now, view, acks: message.acks });
  while (recent.length > 2 && recent[0].at < message.now - 1000) recent.shift();
});

/**
 * The picture to run the puck on from. On the other half, the newest. On this window's half, one
 * taken before the backend's look back: newer ones may show the puck going where this mallet
 * was, the hit not yet looked back for, and running on from there would miss it.
 */
function startFrom(latest: Frame<HockeyView>, seat: number): Frame<HockeyView> {
  const x = latest.view.p[0];
  const mySide = seat === 0 ? x < 1.1 : x > 0.9;
  if (!mySide) return latest;
  const before = latest.at - leadFor(link.rtt / 2) * 1000 - 1;
  for (let i = recent.length - 1; i >= 0; i--) {
    if (recent[i].at <= before) return recent[i].view.w > 0 ? latest : recent[i];
  }
  return latest;
}

let base: Frame<HockeyView> | null = null;
let shown: [number, number] | null = null;
let ease: [number, number] = [0, 0];
let lastHitShown = -1e9;

/**
 * Where the puck is drawn: run on to now, plus whatever is left of easing over from the last
 * guess. Null while it waits in the middle after a goal, when the backend's word is drawn.
 */
function puckNow(dt: number, seat: number): [number, number] | null {
  const latest = link.latestFrame();
  if (!latest || latest.view.w > 0 || !mine) {
    base = null;
    return null;
  }
  // Beyond what the backend looks back for, the puck is shown that much further on.
  const beyond = Math.max(0, link.rtt / 2 - leadFor(link.rtt / 2) * 1000);
  const now = link.trueNow() + beyond;
  const frame = startFrom(latest, seat);
  const next = runOn(frame, now, seat, beyond);
  if (frame !== base) {
    // A newer word: the guess from it differs from the guess from the last one. The difference
    // is taken up gently, unless it is too big to be anything but a jump.
    const from = shown ?? [next.puck.px, next.puck.py];
    ease = [from[0] - next.puck.px, from[1] - next.puck.py];
    if (Math.hypot(ease[0], ease[1]) > SNAP) ease = [0, 0];
    base = frame;
  }
  const k = Math.exp(-dt / EASE);
  ease = [ease[0] * k, ease[1] * k];
  if (next.hit && performance.now() - lastHitShown > 300) {
    lastHitShown = performance.now();
    renderer.predictedHit(next.hit[0], next.hit[1], next.hit[2], seat);
  }
  return [next.puck.px + ease[0], next.puck.py + ease[1]];
}

let last = performance.now();

function frame(): void {
  const t0 = performance.now();
  const dt = Math.min(0.1, (t0 - last) / 1000);
  last = t0;
  send();
  const sample = link.sample();
  let view = sample ? blend(sample.a, sample.b, sample.t) : link.room?.view ?? null;
  const room = link.room;
  const seat = link.seat;
  const playing = room?.phase === 'play' && seat >= 0 && !!view;
  let mallet: [number, number] | null = null;
  if (playing) {
    const m = moveMine(dt, seat, view!.m[seat]);
    mallet = [m.x, m.y];
    // Paused for someone's line: everything stands still, as it does at the backend.
    const held = room!.paused || room!.resumeAt > link.serverNow();
    const puck = held ? null : puckNow(dt, seat);
    if (puck) view = { ...view!, p: [puck[0], puck[1], view!.p[2], view!.p[3]] };
    // What was drawn, for the next guess to ease over from.
    shown = view ? [view.p[0], view.p[1]] : null;
  } else {
    mine = null;
    shown = null;
    base = null;
  }
  renderer.draw({
    room,
    view,
    latest: link.latest(),
    seat: room && room.phase !== 'lobby' ? seat : -1,
    own: mallet,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
