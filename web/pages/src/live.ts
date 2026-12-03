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
  step: number;
  steps: { id: string; station: string }[];
  station: Station | null;
  finished: boolean;
  deaths: number;
  startedAt: number;
  finishedAt: number | null;
}

export interface Station {
  id: string;
  name: string;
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
  notes: { at: number; name: string; text: string }[];
  feed: FeedEntry[];
  finishers: { name: string; millis: number; at: number }[];
  market: { id: string; item: string; count: number; base: number; price: number }[];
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
 * in the page's URL, and reconnects on its own if the line drops.
 */
export class Live {
  me: Me | null = null;
  world: World | null = null;
  private socket: WebSocket | null = null;
  private handlers = new Map<string, Handler[]>();
  private retry = 1000;

  private readonly page: string;

  constructor(page: string) {
    this.page = page;
    this.connect();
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
    if (!token) {
      this.emit('status', 'no-token');
      return;
    }
    const url = new URL('/live', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('webgui_token', token);
    url.searchParams.set('page', this.page);
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.onopen = () => {
      this.retry = 1000;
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
      this.emit('status', 'offline');
      setTimeout(() => this.connect(), this.retry);
      this.retry = Math.min(this.retry * 2, 15000);
    };
  }
}
