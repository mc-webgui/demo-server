import { addStrings, onLanguage, plural, lang, t } from './i18n';
import { Live } from './live';
import './arcade.css';

/**
 * The page side of the arcade (see server/arcade.ts): the line to a game's room, the match as
 * it comes in, smoothed between pictures, and the lobby, countdown and result drawn over it.
 * The same code serves a game's window, where a player sits down and plays, and its big screen
 * in the world, where everyone else watches.
 *
 * Players come on every kind of line. The link keeps a margin behind the pictures that grows
 * with how unevenly they arrive, measures the line's length with pings, numbers every input so
 * a game can run its own player ahead of the backend, and dials again when the line goes quiet.
 */

export type Phase = 'lobby' | 'countdown' | 'play' | 'over';

export interface Person {
  uuid: string;
  name: string;
}

export interface Seat extends Person {
  /** There and back for them, in milliseconds, if known. */
  ping: number | null;
  /** While their line is down: how long the seat still waits for them, in milliseconds. */
  away: number;
}

export interface Result {
  winner: number | null;
  scores: number[];
}

export interface Room<V = unknown> {
  type: 'arcade';
  game: string;
  now: number;
  phase: Phase;
  /** Server time when the phase moves on, or 0. */
  next: number;
  min: number;
  max: number;
  seats: Seat[];
  queue: Person[];
  /** The match's players in seat order, as it began. */
  players: Person[];
  result: Result | null;
  top: { name: string; wins: number; played: number }[];
  /** The match waits for someone whose line is down. */
  paused: boolean;
  /** Server time the match goes on after a pause, or 0. */
  resumeAt: number;
  view: V | null;
}

/** A picture of the match, as it arrived. */
export interface ViewMessage<V> {
  game: string;
  /** Server time it was taken. */
  now: number;
  /** For each seat, the number of its last input the match had seen by then. */
  acks: number[];
  view: V;
}

export interface Frame<V> {
  /** Server time it was taken. */
  at: number;
  view: V;
  acks: number[];
}

/**
 * How far behind the newest picture the match is drawn, so there is always one to move towards:
 * the gap between pictures, plus however late they tend to come on this line, and then some.
 */
const MIN_DELAY_MS = 50;
const MAX_DELAY_MS = 400;
/** A line with nothing on it for this long has died without saying so. */
const QUIET_MS = 4000;
const PING_EVERY_MS = 1000;

export class ArcadeLink<V = unknown> {
  readonly live: Live;
  readonly game: string;
  readonly mode: 'window' | 'screen';
  room: Room<V> | null = null;
  /** There and back to the backend, in milliseconds, smoothed; 0 until known. */
  rtt = 0;
  /** How much that varies, in milliseconds. */
  jitter = 0;
  /** Local time the room last came: the clocks in it count from then. */
  roomAt = 0;
  /** Server time minus local time, as the pictures' arrival says: for drawing them in time. */
  private offset = 0;
  private clockSet = false;
  /** Server time minus local time, as the pings work it out: the clocks' real difference. */
  private trueOffset: number | null = null;
  private pongs: { rtt: number; offset: number }[] = [];
  private frames: Frame<V>[] = [];
  private roomListeners: ((room: Room<V>) => void)[] = [];
  private viewListeners: ((view: V, message: ViewMessage<V>) => void)[] = [];
  private lineListeners: ((connected: boolean) => void)[] = [];
  private heard = Date.now();
  private seq = 0;
  private lastInput: unknown = undefined;
  /** The usual time between pictures, as seen so far. */
  private gap = 50;
  /** How late pictures come beyond the quickest, on average, and how much that varies. */
  private lateMean = 0;
  private lateDev = 0;

  constructor(game: string, mode: 'window' | 'screen') {
    this.game = game;
    this.mode = mode;
    this.live = new Live(mode === 'window' ? game : `${game}-screen`, {
      maxRetry: 2000,
      watch: mode === 'screen' ? game : undefined,
    });
    this.live.on('arcade', (room: Room<V>) => {
      if (room.game !== game) return;
      this.hear();
      this.clock(room.now);
      this.room = room;
      this.roomAt = Date.now();
      // During a match the pictures come on their own; the room's copy would only repeat one.
      if (room.view && room.phase !== 'play') this.push(room.now, room.view, this.frames.at(-1)?.acks ?? []);
      if (room.phase !== 'play' && room.phase !== 'over') this.frames = room.view ? this.frames.slice(-1) : [];
      for (const fn of this.roomListeners) fn(room);
    });
    this.live.on('arcade-view', (message: ViewMessage<V>) => {
      if (message.game !== game) return;
      this.hear();
      this.clock(message.now);
      this.push(message.now, message.view, message.acks ?? []);
      for (const fn of this.viewListeners) fn(message.view, message);
    });
    this.live.on('arcade-pong', (message: { game: string; c: number; s: number }) => {
      if (message.game !== game) return;
      this.hear();
      this.pong(message.c, message.s);
    });
    this.live.on('status', (status: string) => {
      if (status === 'online') {
        this.heard = Date.now();
        this.ping();
        // Opening a game's window is asking to play: take a seat, and again after a dropped
        // line, and pick up with whatever the player is holding now.
        if (mode === 'window') {
          this.live.send({ type: 'arcade-join', game });
          if (this.lastInput !== undefined) this.input(this.lastInput, true);
        }
      }
      for (const fn of this.lineListeners) fn(status === 'online');
    });
    setInterval(() => {
      this.ping();
      // Mobile lines and some proxies leave a dead line open: nothing comes, and nothing says so.
      if (this.live.online && Date.now() - this.heard > QUIET_MS) {
        this.heard = Date.now();
        this.live.reconnect();
      }
    }, PING_EVERY_MS);
  }

  onRoom(fn: (room: Room<V>) => void): void {
    this.roomListeners.push(fn);
    if (this.room) fn(this.room);
  }

  /** Every picture of the match as it arrives, for sounds and other things that happen once. */
  onView(fn: (view: V, message: ViewMessage<V>) => void): void {
    this.viewListeners.push(fn);
  }

  /** The line going down and coming back. */
  onLine(fn: (connected: boolean) => void): void {
    this.lineListeners.push(fn);
  }

  /**
   * Sends what the player does, numbered: the pictures say which number the match had seen.
   * The room drops it unless they are playing. Returns the number. A `held` input is a state
   * (the keys down now, where the mouse is), sent again when a dropped line comes back; an
   * event, such as a turn, is not.
   */
  input(input: unknown, held = false): number {
    if (held) this.lastInput = input;
    this.seq++;
    // When it left, on the backend's clock: the backend sees how late this one input came.
    this.live.send({ type: 'arcade-input', game: this.game, input, n: this.seq, at: Math.round(this.trueNow()) });
    return this.seq;
  }

  /** The number the last input carried. */
  get sent(): number {
    return this.seq;
  }

  leave(): void {
    this.lastInput = undefined;
    this.live.send({ type: 'arcade-leave', game: this.game });
  }

  /** The player's own uuid, once the backend has said who they are. */
  get me(): string | null {
    return this.live.me?.uuid ?? null;
  }

  /** The player's seat in the match being played or just played, or -1 for a watcher. */
  get seat(): number {
    const me = this.me;
    if (!me || !this.room) return -1;
    return this.room.players.findIndex((p) => p.uuid === me);
  }

  /**
   * Whether the line is up and talking. A second's hush is a lost packet being sent again, not
   * a lost line: only a longer one counts.
   */
  get connected(): boolean {
    return this.live.online && Date.now() - this.heard < 2500;
  }

  /** How long since anything came from the backend, in milliseconds. */
  get quiet(): number {
    return Date.now() - this.heard;
  }

  /** Server time on the pictures' clock: what the newest picture would say, had it come at once. */
  serverNow(): number {
    return Date.now() + this.offset;
  }

  /** Server time as near as the pings can tell: for running the player's own part ahead. */
  trueNow(): number {
    return Date.now() + (this.trueOffset ?? this.offset);
  }

  /** How far behind the newest picture the match is drawn now, in milliseconds. */
  get delay(): number {
    return Math.max(MIN_DELAY_MS, Math.min(MAX_DELAY_MS, this.gap + this.lateMean + 2 * this.lateDev + 10));
  }

  /**
   * The match a little in the past, as the two pictures either side of that moment and how far
   * it is from the first to the second, 0 to 1. Games draw `a` moved `t` of the way towards `b`.
   * When the pictures run out, `t` goes past 1 by up to `extrapolate` milliseconds' worth, for
   * a game that would rather guess on than stop.
   */
  sample(extrapolate = 0): { a: V; b: V; t: number; acks: number[] } | null {
    const frames = this.frames;
    if (!frames.length) return null;
    const at = this.serverNow() - this.delay;
    let i = frames.length - 1;
    while (i > 0 && frames[i - 1].at > at) i--;
    if (i === 0) return { a: frames[0].view, b: frames[0].view, t: 0, acks: frames[0].acks };
    const a = frames[i - 1];
    const b = frames[i];
    const span = b.at - a.at;
    const most = span > 0 ? 1 + extrapolate / span : 1;
    return { a: a.view, b: b.view, t: span > 0 ? Math.max(0, Math.min(most, (at - a.at) / span)) : 1, acks: b.acks };
  }

  /** The newest picture, for things that should not lag: whose turn, the score. */
  latest(): V | null {
    return this.frames.length ? this.frames[this.frames.length - 1].view : this.room?.view ?? null;
  }

  /** The newest picture with the inputs it had seen and when it was taken. */
  latestFrame(): Frame<V> | null {
    return this.frames.at(-1) ?? null;
  }

  private hear(): void {
    this.heard = Date.now();
  }

  private ping(): void {
    this.live.send({ type: 'arcade-ping', game: this.game, c: Date.now(), rtt: this.rtt ? Math.round(this.rtt) : undefined });
  }

  private pong(c: number, s: number): void {
    const now = Date.now();
    const rtt = now - c;
    if (!(rtt >= 0 && rtt < 30_000)) return;
    this.jitter = this.rtt ? this.jitter + (Math.abs(rtt - this.rtt) - this.jitter) * 0.2 : rtt / 4;
    this.rtt = this.rtt ? this.rtt + (rtt - this.rtt) * 0.2 : rtt;
    // The quickest of the last few says the clocks' difference best: the least time to be wrong in.
    this.pongs.push({ rtt, offset: s - (c + rtt / 2) });
    if (this.pongs.length > 10) this.pongs.shift();
    this.trueOffset = this.pongs.reduce((best, p) => (p.rtt < best.rtt ? p : best)).offset;
  }

  private push(at: number, view: V, acks: number[]): void {
    const last = this.frames[this.frames.length - 1];
    if (last && at > last.at) this.gap += (Math.min(at - last.at, 500) - this.gap) * 0.1;
    // How much later than the quickest this one came: lines that bunch and stall need more room.
    const late = Math.max(0, Math.min(1000, this.serverNow() - at));
    this.lateMean += (late - this.lateMean) * 0.05;
    this.lateDev += (Math.abs(late - this.lateMean) - this.lateDev) * 0.05;
    this.frames.push({ at, view, acks });
    // Two seconds of pictures is more than enough to draw from.
    const cut = at - 2000;
    while (this.frames.length > 2 && this.frames[0].at < cut) this.frames.shift();
  }

  /** The smallest gap seen is the closest guess: messages are only ever late, never early. */
  private clock(serverNow: number): void {
    const offset = serverNow - Date.now();
    if (!this.clockSet || offset > this.offset) {
      this.offset = offset;
      this.clockSet = true;
    }
    // Drift: let the guess slip back slowly, so one lucky message does not stay forever.
    this.offset -= 0.5;
  }
}

/** Linear blend, and the same for angles the short way round. */
export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function mixAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// --- The overlay: lobby, countdown, result, scores, the line ----------------------------------

export interface OverlayOptions {
  /** The game's name, as a translation key. */
  title: string;
  /** One line on how to play, as a translation key: shown in the lobby. */
  howTo: string;
  /** Each seat's colour, in seat order. */
  colours: string[];
  /** How a seat's final score reads, if not just the number. */
  score?: (score: number) => string;
}

/**
 * Draws the room's state over the game: who is seated and how soon the match starts, the 3-2-1,
 * the winner, and on the big screen between matches the best players. During a match it says
 * when a line is down: the player's own, or someone the match is waiting for. In a window it
 * also shows the player's own ping, in an element the game may place where it fits its layout
 * (`.arcade-net`). The game draws the match underneath and takes no notice of any of this.
 */
export class ArcadeOverlay {
  private readonly root: HTMLElement;
  private readonly card: HTMLElement;
  private readonly net: HTMLElement | null;
  private readonly link: ArcadeLink<any>;
  private readonly options: OverlayOptions;
  private html = '';

  constructor(parent: HTMLElement, link: ArcadeLink<any>, options: OverlayOptions) {
    this.link = link;
    this.options = options;
    this.root = document.createElement('div');
    this.root.className = `arcade-overlay ${link.mode}`;
    this.card = document.createElement('div');
    this.card.className = 'arcade-centre';
    this.root.appendChild(this.card);
    this.net = link.mode === 'window' ? document.createElement('div') : null;
    if (this.net) {
      this.net.className = 'arcade-net';
      this.root.appendChild(this.net);
    }
    parent.appendChild(this.root);
    link.onRoom(() => this.render());
    link.onLine(() => this.render());
    onLanguage(() => this.render());
    // Countdowns tick between messages, and a line can go quiet between them too.
    setInterval(() => this.render(), 250);
  }

  /** The element with the player's ping, for a game that wants it somewhere of its own. */
  get netElement(): HTMLElement | null {
    return this.net;
  }

  private render(): void {
    this.renderNet();
    const room = this.link.room;
    let html: string;
    if (!room) {
      this.root.dataset.phase = 'connecting';
      html = `<div class="arcade-card"><div class="arcade-title">${esc(t(this.options.title))}</div><div class="arcade-sub">${esc(t('arcade.connecting'))}</div></div>`;
    } else {
      this.root.dataset.phase = room.phase;
      html = this.phaseHtml(room);
    }
    // Rebuilt only when it changed: four times a second would otherwise restart its animations.
    if (html !== this.html) {
      this.html = html;
      this.card.innerHTML = html;
    }
  }

  private phaseHtml(room: Room): string {
    const now = this.link.serverNow();
    const left = room.next ? Math.max(0, Math.ceil((room.next - now) / 1000)) : 0;
    const me = this.link.me;
    const mine = this.link.mode === 'window' && room.seats.some((s) => s.uuid === me);
    // The player's own line is down mid-match: the seat is kept, and the page is dialling.
    if (mine && !this.link.connected && (room.phase === 'play' || room.phase === 'countdown')) {
      return this.banner(t('arcade.lost'), t('arcade.lost-hint'), 'lost');
    }
    switch (room.phase) {
      case 'play':
        return this.playHtml(room, now);
      case 'countdown':
        return `<div class="arcade-count" data-n="${left}">${left > 0 ? left : esc(t('arcade.go'))}</div>`;
      case 'over':
        return this.resultCard(room, left);
      default:
        return this.lobbyCard(room, left, me);
    }
  }

  /** During a match: nothing, unless someone's line is down. */
  private playHtml(room: Room, now: number): string {
    const since = Date.now() - this.link.roomAt;
    const away = room.seats.filter((s) => s.away > 0);
    if (room.paused && away.length) {
      const wait = Math.max(0, Math.ceil((Math.max(...away.map((s) => s.away)) - since) / 1000));
      return this.banner(t('arcade.waiting', { name: away.map((s) => s.name).join(', ') }), t('arcade.waiting-hint', { s: wait }), 'wait');
    }
    if (room.resumeAt > now) {
      return `<div class="arcade-count resume">${Math.ceil((room.resumeAt - now) / 1000)}</div>`;
    }
    if (away.length) {
      // The match goes on without them: a quiet line at the top, not a card in the way.
      return `<div class="arcade-toast">${esc(t('arcade.away', { name: away.map((s) => s.name).join(', ') }))}</div>`;
    }
    return '';
  }

  private banner(title: string, hint: string, kind: string): string {
    return `<div class="arcade-card arcade-banner arcade-banner-${kind}"><div class="arcade-spinner"></div><div class="arcade-status">${esc(title)}</div><div class="arcade-hint">${esc(hint)}</div></div>`;
  }

  /** The player's own line: green, amber, red, by how long a message takes there and back. */
  private renderNet(): void {
    if (!this.net) return;
    const link = this.link;
    let level: string;
    let text: string;
    if (!link.connected) {
      level = 'down';
      text = t('arcade.offline');
    } else if (!link.rtt) {
      level = 'unknown';
      text = '…';
    } else {
      const ms = Math.round(link.rtt);
      level = ms < 120 ? 'good' : ms < 250 ? 'fair' : 'poor';
      text = `${ms} ${t('arcade.ms')}`;
    }
    const html = `<i></i><span>${esc(text)}</span>`;
    if (this.net.dataset.level !== level || this.net.innerHTML !== html) {
      this.net.dataset.level = level;
      this.net.innerHTML = html;
      this.net.title = t('arcade.ping');
    }
  }

  private lobbyCard(room: Room, left: number, me: string | null): string {
    const o = this.options;
    const seated = room.seats.findIndex((s) => s.uuid === me);
    const queued = room.queue.findIndex((s) => s.uuid === me);
    const seats = Array.from({ length: room.max }, (_, i) => {
      const person = room.seats[i];
      const colour = o.colours[i % o.colours.length];
      const ping = person?.away ? `<b class="ping away">${esc(t('arcade.reconnecting'))}</b>`
        : person?.ping ? `<b class="ping ${pingLevel(person.ping)}">${person.ping} ${esc(t('arcade.ms'))}</b>` : '';
      return `<li class="${person ? 'taken' : 'free'}${person?.uuid === me ? ' you' : ''}" style="--seat:${colour}">
        <i></i><span>${person ? esc(person.name) : esc(t('arcade.free'))}</span>${ping}</li>`;
    }).join('');
    let status: string;
    if (room.seats.length < room.min) {
      const n = room.min - room.seats.length;
      status = t('arcade.need', { n, players: playersWord(n) });
    } else {
      status = t('arcade.starts', { s: left });
    }
    let hint = '';
    if (this.link.live.watching) hint = t('arcade.join', { address: location.hostname });
    else if (this.link.mode === 'screen') hint = t('arcade.click');
    else if (queued >= 0) hint = t('arcade.queued', { n: queued + 1 });
    else if (seated >= 0) hint = t(o.howTo);
    const top = this.link.mode === 'screen' ? this.topList(room) : '';
    return `<div class="arcade-card lobby${top ? ' has-top' : ''}">
      <div class="arcade-title">${esc(t(o.title))}</div>
      <ul class="arcade-seats">${seats}</ul>
      <div class="arcade-status">${esc(status)}</div>
      ${hint ? `<div class="arcade-hint">${esc(hint)}</div>` : ''}
      ${top}
    </div>`;
  }

  private resultCard(room: Room, left: number): string {
    const o = this.options;
    const result = room.result;
    const winner = result && result.winner !== null ? room.players[result.winner] : null;
    const me = this.link.me;
    const headline = winner
      ? winner.uuid === me ? t('arcade.you-won') : t('arcade.won', { name: winner.name })
      : t('arcade.draw');
    const rows = room.players
      .map((p, i) => ({ p, i, score: result?.scores[i] ?? 0 }))
      .sort((a, b) => (b.i === result?.winner ? 1 : 0) - (a.i === result?.winner ? 1 : 0) || b.score - a.score)
      .map(({ p, i, score }) => `<li class="${i === result?.winner ? 'winner' : ''}${p.uuid === me ? ' you' : ''}" style="--seat:${o.colours[i % o.colours.length]}">
        <i></i><span>${esc(p.name)}</span><b>${esc(o.score ? o.score(score) : String(score))}</b></li>`)
      .join('');
    return `<div class="arcade-card result">
      <div class="arcade-headline" style="--seat:${winner ? o.colours[result!.winner! % o.colours.length] : 'currentColor'}">${esc(headline)}</div>
      <ul class="arcade-scores">${rows}</ul>
      <div class="arcade-status">${esc(t('arcade.next', { s: left }))}</div>
    </div>`;
  }

  private topList(room: Room): string {
    if (!room.top.length) return '';
    const rows = room.top
      .slice(0, 5)
      .map((s, i) => `<li><em>${i + 1}</em><span>${esc(s.name)}</span><b>${esc(t('arcade.wins', { n: s.wins, word: winsWord(s.wins) }))}</b></li>`)
      .join('');
    return `<div class="arcade-top"><div class="arcade-top-title">${esc(t('arcade.top'))}</div><ol>${rows}</ol></div>`;
  }
}

function pingLevel(ms: number): string {
  return ms < 120 ? 'good' : ms < 250 ? 'fair' : 'poor';
}

function playersWord(n: number): string {
  if (lang() !== 'ru') return n === 1 ? 'player' : 'players';
  // "Ждём ещё 1 игрока, 2 игроков, 5 игроков": whom we wait for, so never the nominative.
  return plural(n, 'игрока', 'игроков', 'игроков');
}

function winsWord(n: number): string {
  if (lang() !== 'ru') return n === 1 ? 'win' : 'wins';
  return plural(n, 'победа', 'победы', 'побед');
}

function esc(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

addStrings({
  en: {
    'arcade.connecting': 'Connecting…',
    'arcade.free': 'Free seat',
    'arcade.need': 'Waiting for {n} more {players}',
    'arcade.starts': 'Starting in {s}',
    'arcade.go': 'Go!',
    'arcade.click': 'Click the screen to play',
    'arcade.join': 'Join {address} to play',
    'arcade.queued': 'A match is on. You are next in line: {n}',
    'arcade.won': '{name} wins!',
    'arcade.you-won': 'You win!',
    'arcade.draw': 'A draw',
    'arcade.next': 'Next match in {s}',
    'arcade.top': 'Best players',
    'arcade.wins': '{n} {word}',
    'arcade.leave': 'Leave',
    'arcade.lost': 'Connection lost',
    'arcade.lost-hint': 'Reconnecting. Your seat is kept for a few seconds',
    'arcade.waiting': 'Waiting for {name}',
    'arcade.waiting-hint': 'Their connection dropped. The match goes on when they are back, or in {s} s without them',
    'arcade.away': '{name}: connection lost',
    'arcade.reconnecting': 'reconnecting',
    'arcade.offline': 'offline',
    'arcade.ms': 'ms',
    'arcade.ping': 'Ping: how long the game takes to answer',
  },
  ru: {
    'arcade.connecting': 'Подключение…',
    'arcade.free': 'Свободно',
    'arcade.need': 'Ждём ещё {n} {players}',
    'arcade.starts': 'Старт через {s}',
    'arcade.go': 'Старт!',
    'arcade.click': 'Кликните по экрану, чтобы сыграть',
    'arcade.join': 'Заходите на {address}, чтобы сыграть',
    'arcade.queued': 'Идёт матч. Вы в очереди: {n}',
    'arcade.won': 'Победа: {name}!',
    'arcade.you-won': 'Вы победили!',
    'arcade.draw': 'Ничья',
    'arcade.next': 'Следующий матч через {s}',
    'arcade.top': 'Лучшие игроки',
    'arcade.wins': '{n} {word}',
    'arcade.leave': 'Выйти',
    'arcade.lost': 'Связь потеряна',
    'arcade.lost-hint': 'Переподключаемся. Ваше место держится несколько секунд',
    'arcade.waiting': 'Ждём: {name}',
    'arcade.waiting-hint': 'Пропала связь. Матч продолжится, как только она вернётся, или через {s} с без этого игрока',
    'arcade.away': '{name}: пропала связь',
    'arcade.reconnecting': 'переподключение',
    'arcade.offline': 'нет связи',
    'arcade.ms': 'мс',
    'arcade.ping': 'Пинг: за сколько игра отвечает',
  },
});
