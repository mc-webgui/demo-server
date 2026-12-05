import { getToken } from '@webgui/client';
import { tellLanguage } from './i18n';

/** What the backend says about the player who has this page open. */
export interface Me {
  type: 'me';
  uuid: string;
  name: string;
  /** The game's language code, such as en_us or ru_ru, as the game server has it. */
  language: string;
  coins: number;
  /** The district's money, from the exchange. */
  credits: number;
  step: number;
  /** Which world the current step is in. */
  act: Act;
  steps: { id: string; station: string; act: Act }[];
  station: Station | null;
  finished: boolean;
  deaths: number;
  startedAt: number;
  finishedAt: number | null;
}

export type Act = 'village' | 'neon' | 'orbit';

export interface Station {
  id: string;
  name: string;
  /** The world's key: minecraft:webgui_village, minecraft:webgui_neon or minecraft:webgui_orbit. */
  world: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface OnlinePlayer {
  uuid: string;
  name: string;
  step: number;
  pos: { x: number; y: number; z: number; yaw: number; world: string } | null;
}

/** What the backend says about everyone. */
export interface World {
  type: 'world';
  now: number;
  online: OnlinePlayer[];
  stations: Station[];
  steps: number;
  route: { id: string; act: Act }[];
  /** Notes from the board, and messages sent home from the station ({@code from: 'orbit'}). */
  notes: { at: number; name: string; text: string; from?: 'board' | 'orbit' }[];
  feed: FeedEntry[];
  finishers: { name: string; millis: number; at: number }[];
  market: { id: string; act: Act; item: string; count: number; base: number; price: number }[];
  /** Credits for one coin now, and over the last few minutes. */
  exchange: { rate: number; history: { at: number; rate: number }[] };
  /** The last one through the lift gate. */
  hacked: { name: string; at: number } | null;
}

/** Something that happened, as a translation key and its values. */
export interface FeedEntry {
  at: number;
  key: string;
  params: Record<string, string | number>;
}

type Handler = (message: any) => void;

/**
 * The page's line to the demo backend. It proves who the player is with the token WebGUI put
 * in the page's URL, and reconnects on its own if the line drops. A game's big screen opened
 * outside the game, with no token, watches the game instead: it sees the match and says nothing.
 */
export class Live {
  me: Me | null = null;
  world: World | null = null;
  private socket: WebSocket | null = null;
  private handlers = new Map<string, Handler[]>();
  private retry = 1000;
  /** The longest wait between tries: a game wants its line back sooner than a sign does. */
  private readonly maxRetry: number;
  online = false;

  private readonly page: string;
  /** The game this page may watch without a token, if any. */
  private readonly watch: string | null;

  constructor(page: string, options: { maxRetry?: number; watch?: string } = {}) {
    this.page = page;
    this.maxRetry = options.maxRetry ?? 15000;
    this.watch = options.watch ?? null;
    this.connect();
  }

  /** True for a page outside the game that only watches. */
  get watching(): boolean {
    return this.watch !== null && !getToken();
  }

  /** Gives up on a line that has gone quiet without closing, and dials again. */
  reconnect(): void {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    this.retry = 0;
    socket.close();
  }

  on(type: string, handler: Handler): void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler);
    this.handlers.set(type, list);
    if (type === 'me' && this.me) handler(this.me);
    if (type === 'world' && this.world) handler(this.world);
  }

  send(message: Record<string, unknown>): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private emit(type: string, message: unknown): void {
    for (const handler of this.handlers.get(type) ?? []) handler(message);
  }

  private connect(): void {
    const token = getToken();
    if (!token && !this.watch) {
      this.emit('status', 'no-token');
      return;
    }
    const url = new URL(token ? '/live' : '/watch', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    if (token) {
      url.searchParams.set('webgui_token', token);
      url.searchParams.set('page', this.page);
    } else {
      url.searchParams.set('game', this.watch!);
    }
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.onopen = () => {
      this.retry = 1000;
      this.online = true;
      this.emit('status', 'online');
    };
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.type === 'me') {
        this.me = message;
        tellLanguage(message.language);
      }
      if (message.type === 'world') this.world = message;
      this.emit(message.type, message);
    };
    socket.onclose = () => {
      // A line given up on can close after its successor opened: that one is still good.
      if (this.socket !== socket) return;
      this.online = false;
      this.emit('status', 'offline');
      setTimeout(() => this.connect(), this.retry);
      this.retry = Math.min(Math.max(this.retry * 2, 1000), this.maxRetry);
    };
  }
}
