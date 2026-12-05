import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { actOf, rate, rateHistory, STEPS, WARES } from './journey.ts';
import { connected, makePuzzle, type Puzzle } from './hack.ts';
import { State, type PlayerRecord, type Position, type Station } from './state.ts';
import { verifyToken } from './token.ts';
import { Arcade } from './arcade.ts';
import { GAMES } from './games/index.ts';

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
  if (url.pathname === '/status') {
    // For the arcade's page on the docs: how many are on the server and what the games are doing.
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify({ online: state.online.size, games: arcade.status() }));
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

// --- Watching: /watch?game=... -----------------------------------------------------------------

// Anyone may watch a game's big screen from outside the game, as the docs do: no token, nothing
// to send but the clock pings, and only so many at once, in all and from one address. The page
// on the docs watches all four games, so each visitor there takes four.
const WATCHERS_MAX = 400;
const WATCHERS_PER_ADDRESS = 12;
const watchers = new Set<PageSocket>();
const watcherAddresses = new Map<string, number>();
const watch = new WebSocketServer({ noServer: true, maxPayload: 1024 });

/** Where a watcher connects from: the first address the proxy in front gives, or the socket's own. */
function addressOf(req: IncomingMessage): string {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return forwarded || req.socket.remoteAddress || '?';
}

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
    credits: record.credits ?? 0,
    step: record.step,
    act: actOf(record.step),
    steps: STEPS.map((s) => ({ id: s.id, station: s.station, act: s.act })),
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
    route: STEPS.map((s) => ({ id: s.id, act: s.act })),
    notes: state.notes,
    feed: state.feed.slice(0, 15),
    finishers: state.finishers.slice(0, 10),
    market: WARES.map((w) => ({ id: w.id, act: w.act, item: w.item, count: w.count, base: w.base, price: state.price(w.id) })),
    exchange: { rate: rate(Date.now()), history: rateHistory(Date.now()) },
    hacked: lastHack,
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
const puzzles = new Map<string, Puzzle>();
/** The last one through the elevator gate, for the terminal beside it. */
let lastHack: { name: string; at: number } | null = null;

// The exchange rate moves on its own: the ticker hears of it every few seconds.
setInterval(touchWorld, 4000);

/** Notes from the board and transmissions from orbit share one rule: one every 20 seconds. */
function noteAllowed(socket: PageSocket, uuid: string): boolean {
  const last = lastNote.get(uuid) ?? 0;
  if (Date.now() - last < 20_000) {
    send(socket, { type: 'error', key: 'error.note-wait' });
    return false;
  }
  lastNote.set(uuid, Date.now());
  return true;
}

/** Pages on screens in the world cannot open a window themselves: the plugin does, for whoever clicked. */
const SCREEN_GUIS: Record<string, string> = {
  'sign-open': 'sign.html',
  'terminal-open': 'hack.html',
  'console-open': 'transmit.html',
  'iris-open': 'iris.html',
  'kiosk-open': 'exchange.html',
};

/** The games in each world, for whoever wants to play once they know their way about. */
const arcade = new Arcade(GAMES, state, function* () {
  yield* pages;
  yield* watchers;
}, (game, players, result) => {
  const winner = result.winner === null ? null : players[result.winner];
  state.arcadeResult(game.id, players, winner?.uuid ?? null);
  if (winner && players.length > 1) {
    const score = game.feedScore?.(result) ?? result.scores.join(':');
    state.log(score ? 'feed.arcade-won' : 'feed.arcade-won-bare', { name: winner.name, game: game.id, score });
    touchWorld();
  }
});

/** Back to the gate at the start of the journey, with the purse it starts with. */
function restart(record: PlayerRecord): void {
  const began = record.step > 0;
  state.restart(record);
  if (began) state.log('feed.again', { name: record.name });
  game({ type: 'restart', uuid: record.uuid });
  pushMe(record.uuid);
  touchWorld();
}

function onPageMessage(socket: PageSocket, data: any): void {
  const record = state.players.get(socket.uuid);
  if (!record || typeof data?.type !== 'string') return;
  const step = STEPS[record.step];
  if (data.type.startsWith('arcade-') && arcade.message(socket, record.name, data)) return;
  switch (data.type) {
    case 'arcade-open': {
      // A click on a game's big screen: the plugin opens the game's window for whoever clicked.
      if (arcade.has(data.game)) game({ type: 'gui', uuid: record.uuid, page: `${data.game}.html` });
      break;
    }
    case 'talk': {
      if (data.choice === 'accept' && step && step.id === data.npc && ['guide', 'fixer', 'iris'].includes(step.id)) {
        advance(record);
      }
      if (data.npc === 'guide' && data.choice === 'restart' && state.done(record)) restart(record);
      break;
    }
    case 'restart': {
      // From the main menu, at any point: for whoever is stuck, or wants to see it all again.
      restart(record);
      break;
    }
    case 'sign-open':
    case 'terminal-open':
    case 'console-open':
    case 'iris-open':
    case 'kiosk-open': {
      game({ type: 'gui', uuid: record.uuid, page: SCREEN_GUIS[data.type] });
      break;
    }
    case 'transmit': {
      const text = String(data.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!text || actOf(record.step) !== 'orbit' || !noteAllowed(socket, record.uuid)) return;
      state.addNote(record.name, text, 'orbit');
      state.log('feed.transmitted', { name: record.name });
      send(socket, { type: 'sent' });
      if (step?.id === 'transmit') advance(record);
      touchWorld();
      break;
    }
    case 'exchange': {
      if (actOf(record.step) !== 'neon' || record.coins <= 0) {
        send(socket, { type: 'error', key: record.coins <= 0 ? 'error.no-coins' : 'error.not-here' });
        return;
      }
      const at = rate(Date.now());
      const coins = record.coins;
      const credits = Math.floor(coins * at);
      record.coins = 0;
      record.credits = (record.credits ?? 0) + credits;
      state.log('feed.exchanged', { name: record.name, coins, credits });
      send(socket, { type: 'exchanged', coins, credits, rate: at });
      state.save();
      pushMe(record.uuid);
      touchWorld();
      break;
    }
    case 'hack-start': {
      if (step?.id !== 'hack') {
        send(socket, { type: 'error', key: 'error.not-yet' });
        return;
      }
      // The decryptor has to be in the player's pocket, as the game server sees it.
      game({ type: 'check-item', uuid: record.uuid, item: 'decryptor' });
      break;
    }
    case 'hack-solve': {
      const puzzle = puzzles.get(record.uuid);
      if (!puzzle || step?.id !== 'hack') return;
      if (!Array.isArray(data.turns) || !connected(puzzle, data.turns)) {
        send(socket, { type: 'error', key: 'error.hack' });
        return;
      }
      puzzles.delete(record.uuid);
      lastHack = { name: record.name, at: Date.now() };
      send(socket, { type: 'hacked' });
      advance(record);
      break;
    }
    case 'sign': {
      const text = String(data.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!text || !noteAllowed(socket, record.uuid)) return;
      state.addNote(record.name, text);
      state.log('feed.signed', { name: record.name });
      if (step?.id === 'board') advance(record);
      touchWorld();
      break;
    }
    case 'buy': {
      const ware = WARES.find((w) => w.id === data.ware);
      if (!ware) return;
      const act = actOf(record.step);
      if (ware.act !== act) {
        send(socket, { type: 'error', key: 'error.not-here' });
        return;
      }
      const neon = ware.act === 'neon';
      const purse = neon ? (record.credits ?? 0) : record.coins;
      let price = state.price(ware.id);
      // Whoever is short for the decryptor gets it for what they have: the journey must go on.
      if (ware.id === 'decryptor' && step?.id === 'exchange' && purse > 0) price = Math.min(price, purse);
      if (purse < price) {
        const key = neon ? (purse === 0 && record.coins > 0 ? 'error.exchange-first' : 'error.credits') : 'error.coins';
        send(socket, { type: 'error', key, params: { ware: ware.id, price, coins: purse } });
        return;
      }
      if (neon) record.credits = purse - price;
      else record.coins -= price;
      if (!ware.fixed) state.sold[ware.id] = (state.sold[ware.id] ?? 0) + 1;
      state.log(neon ? 'feed.bought.cr' : 'feed.bought', { name: record.name, ware: ware.id, price });
      game({ type: 'give', uuid: record.uuid, item: ware.item, count: ware.count, name: ware.name ?? null });
      send(socket, { type: 'bought', ware: ware.id, price });
      if ((ware.id === 'spyglass' && step?.id === 'market') || (ware.id === 'decryptor' && step?.id === 'exchange')) {
        advance(record);
      }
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
  if (done.act === 'neon') record.credits = (record.credits ?? 0) + done.reward;
  else record.coins += done.reward;
  record.step += 1;
  const next = STEPS[record.step];
  // Signing and buying are in the feed already, as they happen.
  const announcements: Record<string, string> = {
    guide: 'feed.started',
    workshop: 'feed.showed',
    observatory: 'feed.observatory',
    rift: 'feed.rift',
    fixer: 'feed.fixer',
    hack: 'feed.hacked',
    elevator: 'feed.ascended',
    iris: 'feed.iris',
    cryo: 'feed.home',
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
  pushMe(record.uuid, {
    type: 'progress',
    done: done.id,
    reward: done.reward,
    currency: done.act === 'neon' ? 'credits' : 'coins',
    finished: !next,
  });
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
    case 'travelled': {
      // A crossing to the next world is done: the rift, the elevator or the cryo pod.
      const record = state.players.get(data.uuid);
      const step = record && STEPS[record.step];
      if (record && step && step.id === data.via) advance(record);
      break;
    }
    case 'item': {
      const record = state.players.get(data.uuid);
      if (!record || data.item !== 'decryptor') break;
      if (!data.ok) {
        pushMe(record.uuid, { type: 'error', key: 'error.decryptor' });
        break;
      }
      const puzzle = makePuzzle();
      puzzles.set(record.uuid, puzzle);
      pushMe(record.uuid, {
        type: 'puzzle',
        width: puzzle.width,
        height: puzzle.height,
        tiles: puzzle.tiles,
        entry: puzzle.entry,
        exit: puzzle.exit,
      });
      break;
    }
    case 'set-step': {
      // An operator moving someone along the journey, to try a part of it.
      const record = state.players.get(data.uuid);
      const index = STEPS.findIndex((s) => s.id === data.step);
      if (!record || index < 0) break;
      record.step = index;
      record.finishedAt = undefined;
      if (STEPS[index].act === 'neon' && index > STEPS.findIndex((s) => s.id === 'exchange')) {
        record.coins = 0;
        record.credits = Math.max(record.credits ?? 0, 120);
      }
      state.save();
      game({ type: 'player', uuid: record.uuid, step: STEPS[index].id });
      pushMe(record.uuid);
      touchWorld();
      break;
    }
    case 'death': {
      const record = state.players.get(data.uuid);
      if (!record) break;
      record.deaths += 1;
      state.save();
      pushMe(record.uuid);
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
      arcade.opened(page);
      page.on('message', (raw) => {
        try {
          onPageMessage(page, JSON.parse(String(raw)));
        } catch {
          // A malformed message from a page is dropped.
        }
      });
      page.on('close', () => {
        pages.delete(page);
        arcade.closed(page);
      });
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
  } else if (url.pathname === '/watch') {
    const game = url.searchParams.get('game');
    if (!arcade.has(game)) {
      socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
      return;
    }
    const address = addressOf(req);
    if (watchers.size >= WATCHERS_MAX || (watcherAddresses.get(address) ?? 0) >= WATCHERS_PER_ADDRESS) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n');
      return;
    }
    watch.handleUpgrade(req, socket, head, (ws) => {
      const watcher = ws as PageSocket;
      watcher.uuid = '';
      watcher.page = `${game}-screen`;
      watchers.add(watcher);
      watcherAddresses.set(address, (watcherAddresses.get(address) ?? 0) + 1);
      arcade.opened(watcher);
      watcher.on('message', (raw) => {
        try {
          const data = JSON.parse(String(raw));
          if (data?.type === 'arcade-ping') arcade.message(watcher, '', data);
        } catch {
          // Anything else from a watcher is dropped.
        }
      });
      watcher.on('close', () => {
        watchers.delete(watcher);
        const left = (watcherAddresses.get(address) ?? 1) - 1;
        if (left > 0) watcherAddresses.set(address, left);
        else watcherAddresses.delete(address);
      });
    });
  } else {
    socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
  }
});

// Keeps idle sockets from being cut by proxies, and drops the dead ones.
setInterval(() => {
  for (const socket of [...pages, ...watchers, ...(plugin ? [plugin] : [])]) socket.ping();
}, 25_000);

http.listen(PORT, () => console.log(`Listening on ${PORT}, pages from ${PAGES_DIR}`));
