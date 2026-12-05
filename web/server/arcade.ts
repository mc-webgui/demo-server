import type { WebSocket } from 'ws';
import type { State } from './state.ts';

/**
 * The arcade: a game in each world that players can play together once they know their way
 * about. Each game has one room. Its big screen in the world shows the match to whoever walks
 * past, and a click on it opens the game in a window, where the player takes a seat and plays.
 *
 * The backend runs the match, so everyone sees the same thing: a window sends what its player
 * does, and gets back what happened, many times a second.
 *
 * Players are anywhere, on any line. A window that loses its line keeps its seat for a while
 * and picks the match up again when it is back, or when its player clicks the screen again; a
 * game that is a duel waits for them meanwhile. Each window says how long its messages take,
 * so a game can make up for it, and each input carries a number the views echo back, so a page
 * that runs its own player ahead of the backend knows what the backend has already seen.
 */

/** What a game is, as the room runs it. The state is the game's own business. */
export interface Game<S = any> {
  id: string;
  minPlayers: number;
  maxPlayers: number;
  /** Simulation steps per second. */
  rate: number;
  /** Pictures of the match per second, to the windows and the big screen. */
  sendRate: number;
  /**
   * Whether the match stops while a player's line is down. Right for a duel against the clock,
   * where a minute alone at the table decides it; wrong for a race the others are still in.
   */
  pauseWhenAway?: boolean;
  /** A fresh match for this many players, seated 0 to players - 1. */
  create(players: number): S;
  /**
   * What one player did: whatever their window sends, checked by the game. `net.rtt` is how
   * long a message takes there and back for them, in milliseconds, as their window last said.
   */
  input(state: S, seat: number, input: any, net: Net): void;
  /** One step of the match, dt seconds long. A result once it is over. */
  step(state: S, dt: number): Result | null;
  /** A player left mid-match. A result if that ends it. */
  leave(state: S, seat: number): Result | null;
  /** A player's line went down mid-match: let go of whatever they were holding. */
  away?(state: S, seat: number): void;
  /** The match as the pages draw it: small, it goes out many times a second. */
  view(state: S): unknown;
  /** The result as the activity feed tells it, when the scores joined by a colon would not read. */
  feedScore?(result: Result): string;
}

export interface Net {
  /** There and back, in milliseconds. */
  rtt: number;
  /**
   * How long this very input took to arrive, in milliseconds, by the page's reckoning of the
   * backend's clock; null if it did not say. Truer than half the ping on a line that jitters.
   */
  late: number | null;
}

export interface Result {
  /** The winning seat, or null for a draw. */
  winner: number | null;
  /** Each seat's final score, in seat order, as the game counts it. */
  scores: number[];
}

export interface Socket extends WebSocket {
  uuid: string;
  page: string;
  /** There and back for this page, as it last said, in milliseconds. */
  rtt?: number;
}

export type Phase = 'lobby' | 'countdown' | 'play' | 'over';

interface Seat {
  uuid: string;
  name: string;
  socket: Socket;
  /** When the line went down, or 0 while it is up. */
  away: number;
  /** The number of the last input from this seat that reached the match. */
  ack: number;
}

/** Waiting for one more player before a match that could already start. */
const GATHER_MS = 6000;
const COUNTDOWN_MS = 3000;
const OVER_MS = 7000;
/** How long a seat waits for its player's line to come back. */
const GRACE_MS = 10_000;
/** How long, in all, a match that waits for the away can wait, before it stops waiting. */
const PAUSE_BUDGET_MS = 30_000;
/** After a pause, a moment for everyone to find their hands again. */
const RESUME_MS = 1500;

export class Room {
  readonly game: Game;
  private seats: Seat[] = [];
  /** Waiting for a seat, in the order they asked. */
  private queue: { uuid: string; name: string; socket: Socket }[] = [];
  /** Who played the match now on, in seat order, as it began: seats can empty during it. */
  private players: { uuid: string; name: string }[] = [];
  private phase: Phase = 'lobby';
  private match: any = null;
  /** When the lobby turns into a countdown, or the countdown into play, or the result into the lobby. */
  private next = 0;
  private result: Result | null = null;
  private timer: NodeJS.Timeout | null = null;
  private sendEvery: number;
  private steps = 0;
  /** While the match waits for someone: since when; and when it goes on once they are back. */
  private pausedSince = 0;
  private resumeAt = 0;
  private pauseSpent = 0;

  private readonly state: State;
  private readonly sockets: () => Iterable<Socket>;
  private readonly onResult: (game: Game, players: { uuid: string; name: string }[], result: Result) => void;

  constructor(
    game: Game,
    state: State,
    sockets: () => Iterable<Socket>,
    onResult: (game: Game, players: { uuid: string; name: string }[], result: Result) => void,
  ) {
    this.game = game;
    this.state = state;
    this.sockets = sockets;
    this.onResult = onResult;
    this.sendEvery = Math.max(1, Math.round(game.rate / game.sendRate));
    // The lobby's clock, the scores, who is away and how long the lines are: once a second,
    // during a match too.
    setInterval(() => this.tick(), 1000);
  }

  join(socket: Socket, name: string): void {
    // Back after a dropped line or a closed window: the same seat, the same match.
    const seat = this.seats.find((s) => s.uuid === socket.uuid);
    if (seat) {
      seat.socket = socket;
      seat.name = name;
      if (seat.away) {
        seat.away = 0;
        this.backFromAway();
      }
      this.broadcast();
      return;
    }
    const queued = this.queue.find((q) => q.uuid === socket.uuid);
    if (queued) {
      queued.socket = socket;
      this.broadcast();
      return;
    }
    if (this.seats.length >= this.game.maxPlayers || this.phase === 'play' || this.phase === 'countdown') {
      // Full, or a match is on: they watch from the window and get the next free seat.
      this.queue.push({ uuid: socket.uuid, name, socket });
    } else {
      this.seats.push({ uuid: socket.uuid, name, socket, away: 0, ack: 0 });
    }
    this.lobbyChanged();
    this.broadcast();
  }

  /** The player asked to go: the seat is free at once. */
  leave(socket: Socket): void {
    if (this.seats.some((s) => s.socket === socket) || this.queue.some((s) => s.socket === socket)) {
      this.drop(socket.uuid, true);
    }
  }

  /**
   * A page's line closed. Nothing tells a dropped line from a closed window, so a seated player
   * keeps the seat for a while either way; between matches there is nothing to keep.
   */
  closed(socket: Socket): void {
    this.queue = this.queue.filter((q) => q.socket !== socket);
    const seat = this.seats.find((s) => s.socket === socket);
    if (!seat) return;
    if (this.phase === 'lobby') {
      this.drop(seat.uuid, true);
      return;
    }
    seat.away = Date.now();
    if (this.phase === 'play') {
      const index = this.players.findIndex((p) => p.uuid === seat.uuid);
      if (index >= 0) this.game.away?.(this.match, index);
      this.maybePause();
    }
    this.broadcast();
  }

  input(socket: Socket, input: unknown, n: unknown, at: unknown): void {
    if (this.phase !== 'play') return;
    const seat = this.seats.find((s) => s.socket === socket);
    const index = this.players.findIndex((p) => p.uuid === socket.uuid);
    if (!seat || index < 0) return;
    if (typeof n === 'number' && Number.isFinite(n)) {
      // Lines keep order, but a reconnect can bring an old window's last word late.
      if (n < seat.ack) return;
      seat.ack = n;
    }
    // A page's clock can be a little off: a negative lateness is just a quick one.
    const late = typeof at === 'number' && Number.isFinite(at) ? Math.max(0, Math.min(1000, Date.now() - at)) : null;
    this.game.input(this.match, index, input, { rtt: socket.rtt ?? 0, late });
  }

  /** Everything a page needs to draw the room, apart from the match itself. */
  summary(): unknown {
    const now = Date.now();
    return {
      type: 'arcade',
      game: this.game.id,
      now,
      phase: this.phase,
      next: this.next,
      min: this.game.minPlayers,
      max: this.game.maxPlayers,
      seats: this.seats.map((s) => this.person(s, now)),
      queue: this.queue.map((s) => ({ uuid: s.uuid, name: s.name })),
      players: this.players,
      result: this.result,
      top: this.state.arcadeTop(this.game.id),
      paused: this.pausedSince ? true : false,
      resumeAt: this.resumeAt,
      view: this.match ? this.game.view(this.match) : null,
    };
  }

  private person(s: Seat, now: number): unknown {
    return {
      uuid: s.uuid,
      name: s.name,
      ping: s.away ? null : Math.round(s.socket.rtt ?? 0) || null,
      // How long the seat still waits for them, while they are away.
      away: s.away ? Math.max(0, s.away + GRACE_MS - now) : 0,
    };
  }

  /** A newly opened page gets the room straight away. */
  greet(socket: Socket): void {
    send(socket, this.summary());
  }

  /** Whether a match is on, and how many are in it or waiting for one. */
  status(): { phase: Phase; players: number } {
    return { phase: this.phase, players: this.seats.length };
  }

  private drop(uuid: string, announce: boolean): void {
    this.queue = this.queue.filter((q) => q.uuid !== uuid);
    const index = this.seats.findIndex((s) => s.uuid === uuid);
    if (index < 0) {
      if (announce) this.broadcast();
      return;
    }
    this.seats.splice(index, 1);
    if (this.phase === 'play') {
      const seat = this.players.findIndex((p) => p.uuid === uuid);
      const result = seat >= 0 ? this.game.leave(this.match, seat) : null;
      // Alone at the table, the one left wins.
      if (result) this.finish(result);
      else if (this.seats.length === 0) this.finish({ winner: null, scores: this.players.map(() => 0) });
      else this.backFromAway();
    } else {
      // A seat emptied before the start: the match is set up again for whoever is left.
      if (this.phase === 'countdown') {
        this.phase = 'lobby';
        this.next = 0;
        this.match = null;
      }
      this.lobbyChanged();
    }
    if (announce) this.broadcast();
  }

  /** Seats changed while no match is on: start counting, or stop. */
  private lobbyChanged(): void {
    if (this.phase === 'play' || this.phase === 'over') return;
    this.fill();
    const now = Date.now();
    if (this.seats.length < this.game.minPlayers) {
      this.phase = 'lobby';
      this.next = 0;
    } else if (this.phase === 'lobby') {
      const full = this.seats.length >= this.game.maxPlayers;
      const at = now + (full ? 0 : GATHER_MS);
      this.next = this.next ? Math.min(this.next, at) : at;
    }
    this.schedule();
  }

  /** Moves whoever waits into the free seats. */
  private fill(): void {
    while (this.seats.length < this.game.maxPlayers && this.queue.length) {
      const q = this.queue.shift()!;
      this.seats.push({ ...q, away: 0, ack: 0 });
    }
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.phase === 'play' || !this.next) return;
    this.timer = setTimeout(() => this.advance(), Math.max(0, this.next - Date.now()));
  }

  private advance(): void {
    const now = Date.now();
    if (this.phase === 'lobby') {
      // Nobody starts a match for someone who is not there.
      for (const s of [...this.seats]) if (s.away) this.drop(s.uuid, false);
      if (this.seats.length < this.game.minPlayers) {
        this.broadcast();
        return;
      }
      this.phase = 'countdown';
      this.next = now + COUNTDOWN_MS;
      this.players = this.seats.map((s) => ({ uuid: s.uuid, name: s.name }));
      for (const s of this.seats) s.ack = 0;
      this.result = null;
      this.pausedSince = 0;
      this.resumeAt = 0;
      this.pauseSpent = 0;
      this.match = this.game.create(this.players.length);
    } else if (this.phase === 'countdown') {
      this.play();
      return;
    } else if (this.phase === 'over') {
      this.phase = 'lobby';
      this.next = 0;
      this.match = null;
      // Whoever is still away after the result has had their chance.
      for (const s of [...this.seats]) if (s.away) this.drop(s.uuid, false);
      this.lobbyChanged();
    }
    this.schedule();
    this.broadcast();
  }

  private play(): void {
    this.phase = 'play';
    this.next = 0;
    this.steps = 0;
    // Someone may have gone during the countdown.
    this.seats.forEach((s) => {
      if (!s.away) return;
      const index = this.players.findIndex((p) => p.uuid === s.uuid);
      if (index >= 0) this.game.away?.(this.match, index);
    });
    this.maybePause();
    this.broadcast();
    const dt = 1 / this.game.rate;
    let last = performance.now();
    let owed = 0;
    let sent = 0;
    // A timer is late as often as not: the match catches up in whole steps, never more than a few.
    this.timer = setInterval(() => {
      const now = performance.now();
      owed = Math.min(owed + (now - last) / 1000, dt * 5);
      last = now;
      if (this.pausedSince || Date.now() < this.resumeAt) {
        owed = 0;
        return;
      }
      while (owed >= dt && this.phase === 'play') {
        owed -= dt;
        const result = this.game.step(this.match, dt);
        this.steps++;
        if (result) {
          this.finish(result);
          return;
        }
      }
      if (this.phase === 'play' && this.steps - sent >= this.sendEvery) {
        sent = this.steps;
        this.sendView();
      }
    }, 1000 / this.game.rate);
  }

  /** A duel stops while one of its players is away, as long as it has waiting left. */
  private maybePause(): void {
    if (!this.game.pauseWhenAway || this.phase !== 'play' || this.pausedSince) return;
    if (this.pauseSpent >= PAUSE_BUDGET_MS) return;
    if (this.seats.some((s) => s.away)) {
      this.pausedSince = Date.now();
      this.resumeAt = 0;
    }
  }

  /** Someone came back, or their seat was given up: the match goes on once nobody is away. */
  private backFromAway(): void {
    if (!this.pausedSince || this.seats.some((s) => s.away)) return;
    const now = Date.now();
    this.pauseSpent += now - this.pausedSince;
    this.pausedSince = 0;
    this.resumeAt = now + RESUME_MS;
  }

  private finish(result: Result): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.phase = 'over';
    this.result = result;
    this.pausedSince = 0;
    this.resumeAt = 0;
    this.next = Date.now() + OVER_MS;
    this.onResult(this.game, this.players, result);
    this.schedule();
    this.broadcast();
  }

  private sendView(): void {
    const acks = this.players.map((p) => this.seats.find((s) => s.uuid === p.uuid)?.ack ?? 0);
    const message = JSON.stringify({ type: 'arcade-view', game: this.game.id, now: Date.now(), acks, view: this.game.view(this.match) });
    for (const socket of this.audience()) if (socket.readyState === socket.OPEN) socket.send(message);
  }

  private tick(): void {
    const now = Date.now();
    // Seats whose players did not come back in time.
    for (const s of [...this.seats]) if (s.away && now - s.away > GRACE_MS) this.drop(s.uuid, false);
    // A pause that has used up the match's waiting stops waiting.
    if (this.pausedSince && this.pauseSpent + now - this.pausedSince > PAUSE_BUDGET_MS) {
      for (const s of [...this.seats]) if (s.away) this.drop(s.uuid, false);
    }
    this.broadcast();
  }

  private broadcast(): void {
    const message = JSON.stringify(this.summary());
    for (const socket of this.audience()) if (socket.readyState === socket.OPEN) socket.send(message);
  }

  /** The game's windows and its big screen. */
  private *audience(): Iterable<Socket> {
    for (const socket of this.sockets()) {
      if (socket.page === this.game.id || socket.page === `${this.game.id}-screen`) yield socket;
    }
  }
}

function send(socket: WebSocket, message: unknown): void {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
}

/** Every game's room, and the messages pages send them. */
export class Arcade {
  private rooms = new Map<string, Room>();

  constructor(
    games: Game[],
    state: State,
    sockets: () => Iterable<Socket>,
    onResult: (game: Game, players: { uuid: string; name: string }[], result: Result) => void,
  ) {
    for (const game of games) this.rooms.set(game.id, new Room(game, state, sockets, onResult));
  }

  has(game: unknown): game is string {
    return typeof game === 'string' && this.rooms.has(game);
  }

  /** A page of one of the games opened: it gets the room at once. */
  opened(socket: Socket): void {
    const id = socket.page.replace(/-screen$/, '');
    this.rooms.get(id)?.greet(socket);
  }

  closed(socket: Socket): void {
    for (const room of this.rooms.values()) room.closed(socket);
  }

  /** Every game's phase and players, for the status anyone may read. */
  status(): Record<string, { phase: Phase; players: number }> {
    return Object.fromEntries([...this.rooms].map(([id, room]) => [id, room.status()]));
  }

  /** Handles an arcade message from a page; false if it was not one. */
  message(socket: Socket, name: string, data: any): boolean {
    if (!this.has(data.game)) return false;
    const room = this.rooms.get(data.game)!;
    switch (data.type) {
      case 'arcade-join':
        // Only from the game's own window: the big screen is for watching.
        if (socket.page === data.game) room.join(socket, name);
        return true;
      case 'arcade-leave':
        room.leave(socket);
        return true;
      case 'arcade-input':
        room.input(socket, data.input, data.n, data.at);
        return true;
      case 'arcade-ping':
        // Straight back, with the backend's clock: the page works out the line's length and the
        // clocks' difference, and says the length next time.
        if (typeof data.rtt === 'number' && data.rtt >= 0 && data.rtt < 10_000) socket.rtt = data.rtt;
        send(socket, { type: 'arcade-pong', game: data.game, c: data.c, s: Date.now() });
        return true;
    }
    return false;
  }
}
