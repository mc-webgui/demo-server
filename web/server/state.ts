import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { START_COINS, STEPS, WARES } from './journey.ts';

/** A player as the backend knows them, online or not. Kept across restarts. */
export interface PlayerRecord {
  uuid: string;
  name: string;
  /** Index into STEPS of what they are doing now; STEPS.length once they are done. */
  step: number;
  coins: number;
  /** The neon district's money: coins changed at the kiosk, and the pay for the hack. */
  credits?: number;
  startedAt: number;
  finishedAt?: number;
  deaths: number;
  /** The game's language code, such as en_us, as the game server last said. */
  language?: string;
}

/** Where an online player is, as the plugin last said. Not kept. */
export interface Position {
  x: number;
  y: number;
  z: number;
  yaw: number;
  world: string;
}

export interface Station {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

/** Something that happened, as a key and its values: each page words it in its player's language. */
export interface FeedEntry {
  at: number;
  key: string;
  params: Record<string, string | number>;
}

export interface Note {
  at: number;
  name: string;
  text: string;
  /** Written on the board itself, or sent down from the station's comms console. */
  from?: 'board' | 'orbit';
}

/** One player's record at one of the arcade games. */
export interface ArcadeScore {
  name: string;
  wins: number;
  played: number;
}

export interface Finisher {
  name: string;
  millis: number;
  at: number;
}

interface Saved {
  players: Record<string, PlayerRecord>;
  notes: Note[];
  feed: FeedEntry[];
  finishers: Finisher[];
  sold: Record<string, number>;
  arcade: Record<string, Record<string, ArcadeScore>>;
}

const MAX_NOTES = 30;
const MAX_FEED = 40;
const MAX_FINISHERS = 50;

/** Everything shared between players, with a JSON file behind it. */
export class State {
  players = new Map<string, PlayerRecord>();
  online = new Map<string, Position | null>();
  stations: Station[] = [];
  notes: Note[] = [];
  feed: FeedEntry[] = [];
  finishers: Finisher[] = [];
  /** Purchases of each ware that still push its price up; they wear off over time. */
  sold: Record<string, number> = {};
  /** Wins and games played at each arcade game, by game and then by player. */
  arcade: Record<string, Record<string, ArcadeScore>> = {};
  private saveTimer: NodeJS.Timeout | null = null;

  private readonly file: string;

  constructor(file: string) {
    this.file = file;
    if (existsSync(file)) {
      const saved = JSON.parse(readFileSync(file, 'utf8')) as Partial<Saved>;
      for (const record of Object.values(saved.players ?? {})) this.players.set(record.uuid, record);
      this.notes = saved.notes ?? [];
      this.feed = (saved.feed ?? []).filter((e) => typeof e.key === 'string');
      this.finishers = saved.finishers ?? [];
      this.sold = saved.sold ?? {};
      this.arcade = saved.arcade ?? {};
    }
  }

  player(uuid: string, name?: string): PlayerRecord {
    let record = this.players.get(uuid);
    if (!record) {
      record = { uuid, name: name ?? 'Player', step: 0, coins: START_COINS, startedAt: Date.now(), deaths: 0 };
      this.players.set(uuid, record);
      this.save();
    } else if (name && record.name !== name) {
      record.name = name;
      this.save();
    }
    return record;
  }

  /** Every sale still remembered adds about a tenth of the base price, and at least a coin. */
  price(wareId: string): number {
    const ware = WARES.find((w) => w.id === wareId);
    if (!ware) return Infinity;
    if (ware.fixed) return ware.base;
    return ware.base + Math.ceil(((this.sold[wareId] ?? 0) * ware.base) / 10);
  }

  /** Lets demand cool down: called once a minute. */
  coolPrices(): boolean {
    let changed = false;
    for (const id of Object.keys(this.sold)) {
      if (this.sold[id] > 0) {
        this.sold[id] -= 1;
        changed = true;
      }
    }
    if (changed) this.save();
    return changed;
  }

  log(key: string, params: Record<string, string | number> = {}): void {
    this.feed.unshift({ at: Date.now(), key, params });
    this.feed.length = Math.min(this.feed.length, MAX_FEED);
    this.save();
  }

  addNote(name: string, text: string, from: 'board' | 'orbit' = 'board'): void {
    this.notes.unshift({ at: Date.now(), name, text, from });
    this.notes.length = Math.min(this.notes.length, MAX_NOTES);
    this.save();
  }

  finish(record: PlayerRecord): Finisher {
    record.finishedAt = Date.now();
    const finisher = { name: record.name, millis: record.finishedAt - record.startedAt, at: record.finishedAt };
    this.finishers.push(finisher);
    this.finishers.sort((a, b) => a.millis - b.millis);
    this.finishers.length = Math.min(this.finishers.length, MAX_FINISHERS);
    this.save();
    return finisher;
  }

  /** Starts a player over, for the guide's "once more" choice. */
  restart(record: PlayerRecord): void {
    record.step = 0;
    record.coins = START_COINS;
    record.credits = 0;
    record.startedAt = Date.now();
    record.finishedAt = undefined;
    this.save();
  }

  /** Counts a finished match: everyone in it played, and the winner, if any, won. */
  arcadeResult(game: string, players: { uuid: string; name: string }[], winner: string | null): void {
    const table = (this.arcade[game] ??= {});
    for (const p of players) {
      const score = (table[p.uuid] ??= { name: p.name, wins: 0, played: 0 });
      score.name = p.name;
      score.played += 1;
      if (p.uuid === winner) score.wins += 1;
    }
    this.save();
  }

  /** The best at a game, most wins first. */
  arcadeTop(game: string, count = 8): ArcadeScore[] {
    return Object.values(this.arcade[game] ?? {})
      .sort((a, b) => b.wins - a.wins || a.played - b.played)
      .slice(0, count);
  }

  done(record: PlayerRecord): boolean {
    return record.step >= STEPS.length;
  }

  /** Writes the file a moment later, so a burst of changes is one write. */
  save(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      const saved: Saved = {
        players: Object.fromEntries(this.players),
        notes: this.notes,
        feed: this.feed,
        finishers: this.finishers,
        sold: this.sold,
        arcade: this.arcade,
      };
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file + '.tmp', JSON.stringify(saved, null, 1));
      renameSync(this.file + '.tmp', this.file);
    }, 1000);
  }
}
