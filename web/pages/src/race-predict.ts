import type { ArcadeLink, ViewMessage } from './arcade';
import { FLAG_DONE, type DrawCar, type RaceView } from './race-draw';
import { autopilot, newCar, stepCar, type Car, type Controls } from './race-track';

/**
 * The player's own car, run in the window ahead of the backend, so it answers the keys at once
 * however long the line is.
 *
 * Every picture of the race says where the backend had the car, and which of the player's
 * inputs it had seen by then. The window takes that car and drives it on with the same physics
 * the backend runs, through everything the player has pressed since, to where the backend will
 * have it once what was pressed just now reaches it. What it had shown and what it works out
 * then rarely agree exactly, since the other cars are not run here and bumps cannot be
 * foreseen: the difference is worked off over a few frames, unless it is too big to hide.
 *
 * Only the car moves early. Gates, laps, places and the finish are the backend's alone, and
 * the window shows them as the pictures say.
 */

const DT = 1 / 60;
const TICK = 1000 / 60;
/** A correction bigger than this, in world units, is a jump rather than a drift: shown at once. */
const SNAP = 8;
/** How quickly a correction is worked off: the time it takes to shrink to a third, in ms. */
const EASE_MS = 120;
/** The furthest ahead the car is ever run, in ms: past this the line is too far gone to guess. */
const MOST_AHEAD = 1000;
/** Inputs kept for driving the car on: well past the longest line worth playing on. */
const KEEP_MS = 3000;

const STILL: Controls = { t: 0, s: 0, b: 0 };

interface Sent {
  n: number;
  /** Local time it went, from performance.now(). */
  at: number;
  c: Controls;
}

export class OwnCar {
  /** Set false to draw the car from the pictures alone, as everyone else's is. */
  enabled = true;
  /** The last correction, in world units: how far the car shown was from the car worked out. */
  lastError = 0;
  private readonly link: ArcadeLink<RaceView>;
  private sent: Sent[] = [];
  /** The car as worked out, and the step before, at local time `at`. */
  private car: Car | null = null;
  private prev: { x: number; y: number; a: number } | null = null;
  private at = 0;
  private done = false;
  /** What is still to be worked off, added to the car where it is drawn. */
  private off = { x: 0, y: 0, a: 0 };
  private drawnAt = 0;
  /** The newest picture not yet taken in: after a stall they come in a heap, and one will do. */
  private pending: ViewMessage<RaceView> | null = null;

  constructor(link: ArcadeLink<RaceView>) {
    this.link = link;
    link.onView((_view, message) => (this.pending = message));
    // A new race starts from the grid: nothing pressed before it counts.
    link.onRoom((room) => {
      if (room.phase !== 'play') this.reset();
    });
  }

  /** The player pressed something: input number `n`. */
  pressed(n: number, c: Controls): void {
    this.sent.push({ n, at: performance.now(), c: { ...c } });
    const cut = performance.now() - KEEP_MS;
    while (this.sent.length > 1 && this.sent[1].at < cut) this.sent.shift();
  }

  /** The car to draw now, or null to draw it from the pictures. */
  draw(name: string, row: RaceView['c'][number]): DrawCar | null {
    // With the line down there is nothing to correct against, and the backend has let go of
    // the car: start again from the first picture once it is back.
    if (!this.link.connected) {
      this.reset();
      return null;
    }
    if (this.pending) {
      const message = this.pending;
      this.pending = null;
      this.picture(message.view, message);
    }
    if (!this.enabled || !this.car || !this.prev || !row) return null;
    const now = performance.now();
    this.run(now);
    // Between steps: part of the way from the last one to the next.
    const k = Math.max(0, Math.min(1, 1 - (this.at - now) / TICK));
    const ease = this.drawnAt ? Math.exp(-(now - this.drawnAt) / EASE_MS) : 1;
    this.drawnAt = now;
    this.off.x *= ease;
    this.off.y *= ease;
    this.off.a *= ease;
    const car = this.car;
    const p = this.prev;
    return {
      seat: this.link.seat,
      x: p.x + (car.x - p.x) * k + this.off.x,
      y: p.y + (car.y - p.y) * k + this.off.y,
      a: p.a + (car.a - p.a) * k + this.off.a,
      v: Math.hypot(car.vx, car.vy),
      flags: (car.drifting ? 1 : 0) | (car.boosting ? 2 : 0) | (car.off ? 4 : 0) | (row[8] & FLAG_DONE),
      name,
      pos: row[9],
    };
  }

  private reset(): void {
    this.car = null;
    this.prev = null;
    this.sent = [];
    this.off = { x: 0, y: 0, a: 0 };
    this.drawnAt = 0;
    this.done = false;
    this.pending = null;
  }

  /** What the player held at local time `t`: the last input sent by then. */
  private held(t: number): Controls {
    let c = STILL;
    for (const s of this.sent) {
      if (s.at > t) break;
      c = s.c;
    }
    return c;
  }

  private controls(car: Car, t: number): Controls {
    // Over the line, the backend takes the car round itself: so does the window.
    return this.done ? autopilot(car, 0.6) : this.held(t);
  }

  /** Drives the car on, a step at a time, up to local time `until`. */
  private run(until: number): void {
    const car = this.car;
    if (!car) return;
    let steps = 0;
    while (this.at + TICK <= until && steps < 30) {
      this.prev = { x: car.x, y: car.y, a: car.a };
      stepCar(car, this.controls(car, this.at + TICK), DT);
      this.at += TICK;
      steps++;
    }
    // Far behind (a hidden tab, a long stall): start the clock again from here.
    if (this.at + TICK <= until) this.at = until;
  }

  private picture(view: RaceView, message: ViewMessage<RaceView>): void {
    const link = this.link;
    const seat = link.seat;
    const exact = view.k?.[seat];
    const row = view.c[seat];
    if (!this.enabled || link.room?.phase !== 'play' || seat < 0 || !exact || !row) {
      if (this.car) this.reset();
      return;
    }
    this.done = (row[8] & FLAG_DONE) !== 0;
    const now = performance.now();
    // The backend's car, when the picture was taken.
    const car = newCar(exact[0] / 100, exact[1] / 100, exact[2] / 1000);
    car.vx = exact[3] / 100;
    car.vy = exact[4] / 100;
    car.spin = exact[5] / 1000;
    car.charge = exact[6] / 1000;
    car.pad = exact[7] / 1000;
    // That moment on the local clock, less the time for a key pressed then to reach the
    // backend: from there on, what the player pressed had not yet reached it.
    const taken = now - (link.trueNow() - message.now);
    let from = taken - link.rtt / 2;
    // The backend says which input it had seen: it was pressed before that point, and the
    // next one after. A wrong guess at the line's length is put right by this.
    const ack = message.acks?.[seat] ?? 0;
    const seen = this.sent.findIndex((s) => s.n === ack);
    if (seen >= 0) {
      from = Math.max(from, this.sent[seen].at);
      const next = this.sent[seen + 1];
      if (next) from = Math.min(from, next.at - 0.5);
    }
    // Driven on to the same moment as the car on show, so the two can be compared.
    const target = this.car ? this.at : now;
    from = Math.max(from, target - MOST_AHEAD);
    const steps = Math.max(0, Math.round((target - from) / TICK));
    let prev = { x: car.x, y: car.y, a: car.a };
    let t = target - steps * TICK;
    for (let i = 0; i < steps; i++) {
      prev = { x: car.x, y: car.y, a: car.a };
      t += TICK;
      stepCar(car, this.controls(car, t), DT);
    }
    if (this.car && this.prev) {
      const dx = this.car.x - car.x;
      const dy = this.car.y - car.y;
      let da = this.car.a - car.a;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      this.lastError = Math.hypot(dx, dy);
      if (this.lastError > SNAP) {
        this.off = { x: 0, y: 0, a: 0 };
      } else {
        this.off.x += dx;
        this.off.y += dy;
        this.off.a += da;
      }
    } else {
      this.lastError = 0;
    }
    this.car = car;
    this.prev = prev;
    this.at = target;
  }
}
