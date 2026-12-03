import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { STEPS, WARES } from './journey.ts';
import { State, type PlayerRecord, type Position, type Station } from './state.ts';
import { verifyToken } from './token.ts';

const PORT = Number(process.env.PORT ?? 8080);
const TOKEN_SECRET = Buffer.from(required('TOKEN_SECRET'), 'base64');
const BRIDGE_SECRET = required('BRIDGE_SECRET');
const PAGES_DIR = resolve(process.env.PAGES_DIR ?? 'dist');
const DATA_FILE = resolve(process.env.DATA_DIR ?? 'data', 'state.json');

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set`);
    process.exit(1);
  }
  return value;
}

const state = new State(DATA_FILE);

// --- Static pages ---------------------------------------------------------------------------

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
};

function servePage(req: IncomingMessage, res: ServerResponse): void {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
    return;
  }
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
  if (path === '' || path === '.') path = 'index.html';
  const file = join(PAGES_DIR, path);
  if (!file.startsWith(PAGES_DIR) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    return;
  }
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  // Pages change with every deploy; their hashed assets never do.
  const cache = path.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache });
  createReadStream(file).pipe(res);
}

const http = createServer(servePage);

// --- Pages: /live?webgui_token=... -------------------------------------------------------------

interface PageSocket extends WebSocket {
  uuid: string;
  page: string;
}

const pages = new Set<PageSocket>();
const live = new WebSocketServer({ noServer: true });

function send(socket: WebSocket, message: unknown): void {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(message));
}

function me(record: PlayerRecord) {
  const step = STEPS[record.step];
  return {
    type: 'me',
    uuid: record.uuid,
    name: record.name,
    language: record.language ?? 'en_us',
    coins: record.coins,
    step: record.step,
    steps: STEPS.map((s) => ({ id: s.id, station: s.station })),
    station: step ? state.stations.find((s) => s.id === step.station) ?? null : null,
    finished: state.done(record),
    deaths: record.deaths,
    startedAt: record.startedAt,
    finishedAt: record.finishedAt ?? null,
  };
}

function world() {
  return {
    type: 'world',
    now: Date.now(),
    online: [...state.online.entries()].map(([uuid, pos]) => {
      const record = state.players.get(uuid);
      return { uuid, name: record?.name ?? '?', step: record?.step ?? 0, pos };
    }),
    stations: state.stations,
    steps: STEPS.length,
    notes: state.notes,
    feed: state.feed.slice(0, 15),
    finishers: state.finishers.slice(0, 10),
    market: WARES.map((w) => ({ id: w.id, item: w.item, count: w.count, base: w.base, price: state.price(w.id) })),
  };
}

function pushMe(uuid: string, event?: unknown): void {
  const record = state.players.get(uuid);
  if (!record) return;
  const message = me(record);
  for (const socket of pages) {
    if (socket.uuid !== uuid) continue;
    send(socket, message);
    if (event) send(socket, event);
  }
}

/** The shared picture goes out at most a few times a second, however much changes. */
let worldDirty = false;
function touchWorld(): void {
  worldDirty = true;
}
setInterval(() => {
  if (!worldDirty) return;
  worldDirty = false;
  const message = JSON.stringify(world());
  for (const socket of pages) if (socket.readyState === socket.OPEN) socket.send(message);
}, 250);

setInterval(() => {
  if (state.coolPrices()) touchWorld();
}, 60_000);

const lastNote = new Map<string, number>();

function onPageMessage(socket: PageSocket, data: any): void {
  const record = state.players.get(socket.uuid);
  if (!record || typeof data?.type !== 'string') return;
  const step = STEPS[record.step];
  switch (data.type) {
    case 'talk': {
      if (data.npc === 'guide' && data.choice === 'accept' && step?.id === 'guide') advance(record);
      if (data.npc === 'guide' && data.choice === 'restart' && state.done(record)) {
        state.restart(record);
        state.log('feed.again', { name: record.name });
        game({ type: 'restart', uuid: record.uuid });
        pushMe(record.uuid);
        touchWorld();
      }
      break;
    }
    case 'sign-open': {
      // A screen in the world cannot open a GUI itself; the plugin does it for the player who clicked.
      game({ type: 'gui', uuid: record.uuid, page: 'sign.html' });
      break;
    }
    case 'sign': {
      const text = String(data.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!text) return;
      const last = lastNote.get(record.uuid) ?? 0;
      if (Date.now() - last < 20_000) {
        send(socket, { type: 'error', key: 'error.note-wait' });
        return;
      }
      lastNote.set(record.uuid, Date.now());
      state.addNote(record.name, text);
      state.log('feed.signed', { name: record.name });
      if (step?.id === 'board') advance(record);
      touchWorld();
      break;
    }
    case 'buy': {
      const ware = WARES.find((w) => w.id === data.ware);
      if (!ware) return;
      const price = state.price(ware.id);
      if (record.coins < price) {
        send(socket, { type: 'error', key: 'error.coins', params: { ware: ware.id, price, coins: record.coins } });
        return;
      }
      record.coins -= price;
      state.sold[ware.id] = (state.sold[ware.id] ?? 0) + 1;
      state.log('feed.bought', { name: record.name, ware: ware.id, price });
      game({ type: 'give', uuid: record.uuid, item: ware.item, count: ware.count });
      send(socket, { type: 'bought', ware: ware.id, price });
      if (ware.id === 'spyglass' && step?.id === 'market') advance(record);
      else pushMe(record.uuid);
      touchWorld();
      break;
    }
    case 'show': {
      // What the page saw in the player's hand is only a hint; the plugin checks the real one.
      if (step?.id === 'workshop') game({ type: 'check-hand', uuid: record.uuid, item: 'minecraft:spyglass' });
      break;
    }
  }
}

/** Moves a player to the next step, pays them and tells everyone. */
function advance(record: PlayerRecord): void {
  const done = STEPS[record.step];
  if (!done) return;
  record.coins += done.reward;
  record.step += 1;
  const next = STEPS[record.step];
  // Signing and buying are in the feed already, as they happen.
  const announcements: Record<string, string> = {
    guide: 'feed.started',
    workshop: 'feed.showed',
    observatory: 'feed.observatory',
    cliff: 'feed.leap',
  };
  if (announcements[done.id]) state.log(announcements[done.id], { name: record.name });
  if (!next) {
    const finisher = state.finish(record);
    state.log('feed.finished', { name: record.name, time: formatTime(finisher.millis) });
    game({ type: 'finish', uuid: record.uuid, millis: finisher.millis, place: state.finishers.indexOf(finisher) + 1 });
  } else {
    game({ type: 'step', uuid: record.uuid, done: done.id, next: next.id, reward: done.reward });
  }
  state.save();
  pushMe(record.uuid, { type: 'progress', done: done.id, reward: done.reward, finished: !next });
  touchWorld();
}

function formatTime(millis: number): string {
  const seconds = Math.round(millis / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// --- The plugin: /game with the bridge secret -----------------------------------------------------

let plugin: WebSocket | null = null;
const gameServer = new WebSocketServer({ noServer: true });

function game(message: unknown): void {
  if (plugin) send(plugin, message);
}

function onGameMessage(data: any): void {
  switch (data?.type) {
    case 'stations':
      state.stations = (data.stations as Station[]) ?? [];
      for (const uuid of state.online.keys()) pushMe(uuid);
      touchWorld();
      break;
    case 'join': {
      const known = state.players.has(data.uuid);
      const record = state.player(data.uuid, data.name);
      if (typeof data.locale === 'string') record.language = data.locale;
      state.online.set(data.uuid, null);
      state.log(known ? 'feed.back' : 'feed.first', { name: record.name });
      game({ type: 'player', uuid: record.uuid, step: STEPS[record.step]?.id ?? 'done' });
      pushMe(record.uuid);
      touchWorld();
      break;
    }
    case 'locale': {
      // The player switched the game's language: their pages switch with it.
      const record = state.players.get(data.uuid);
      if (!record || typeof data.locale !== 'string') break;
      record.language = data.locale;
      state.save();
      pushMe(record.uuid);
      break;
    }
    case 'quit':
      state.online.delete(data.uuid);
      touchWorld();
      break;
    case 'positions':
      for (const p of data.players as (Position & { uuid: string })[]) {
        if (state.online.has(p.uuid)) state.online.set(p.uuid, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, world: p.world });
      }
      touchWorld();
      break;
    case 'reach': {
      const record = state.players.get(data.uuid);
      const step = record && STEPS[record.step];
      if (record && step && step.station === data.station && (step.id === 'observatory' || step.id === 'finale')) advance(record);
      break;
    }
    case 'death': {
      const record = state.players.get(data.uuid);
      if (!record) break;
      record.deaths += 1;
      const step = STEPS[record.step];
      if (step?.id === 'cliff' && data.station === 'cliff') advance(record);
      else {
        state.save();
        pushMe(record.uuid);
      }
      break;
    }
    case 'hand': {
      const record = state.players.get(data.uuid);
      if (!record) break;
      if (data.ok && STEPS[record.step]?.id === 'workshop') advance(record);
      else pushMe(record.uuid, { type: 'error', key: 'error.hand' });
      break;
    }
  }
}

// --- Upgrades ---------------------------------------------------------------------------------

function secretMatches(given: string | undefined): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(`Bearer ${BRIDGE_SECRET}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

http.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === '/live') {
    const owner = verifyToken(url.searchParams.get('webgui_token'), TOKEN_SECRET);
    if (!owner) {
      socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return;
    }
    live.handleUpgrade(req, socket, head, (ws) => {
      const page = ws as PageSocket;
      page.uuid = owner.uuid;
      page.page = url.searchParams.get('page') ?? 'unknown';
      pages.add(page);
      const record = state.player(owner.uuid);
      send(page, me(record));
      send(page, world());
      page.on('message', (raw) => {
        try {
          onPageMessage(page, JSON.parse(String(raw)));
        } catch {
          // A malformed message from a page is dropped.
        }
      });
      page.on('close', () => pages.delete(page));
    });
  } else if (url.pathname === '/game') {
    if (!secretMatches(req.headers.authorization)) {
      socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return;
    }
    gameServer.handleUpgrade(req, socket, head, (ws) => {
      plugin?.close();
      plugin = ws;
      console.log('Game server connected');
      ws.on('message', (raw) => {
        try {
          onGameMessage(JSON.parse(String(raw)));
        } catch (error) {
          console.warn('Bad message from the game server', error);
        }
      });
      ws.on('close', () => {
        if (plugin === ws) {
          plugin = null;
          state.online.clear();
          touchWorld();
          console.log('Game server disconnected');
        }
      });
    });
  } else {
    socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
  }
});

// Keeps idle sockets from being cut by proxies, and drops the dead ones.
setInterval(() => {
  for (const socket of [...pages, ...(plugin ? [plugin] : [])]) socket.ping();
}, 25_000);

http.listen(PORT, () => console.log(`Listening on ${PORT}, pages from ${PAGES_DIR}`));
