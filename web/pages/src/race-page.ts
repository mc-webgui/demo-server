import { ArcadeLink, ArcadeOverlay, type Room } from './arcade';
import { onLanguage, t } from './i18n';
import { lapTime, ordinal } from './i18n-race';
import { between, COLOURS, drawMinimap, FLAG_DONE, RaceRenderer, type DrawCar, type RaceView } from './race-draw';
import { OwnCar } from './race-predict';
import { autopilot, gridSpot, LAPS, newCar, stepCar, type Car } from './race-track';

/**
 * What Neon Drift's window and its big screen share: the line to the room, the renderer, the
 * overlay, the cars that lap the circuit on their own between races, and the readouts.
 */
export function mountRace(mode: 'window' | 'screen'): { link: ArcadeLink<RaceView>; own: OwnCar | null } {
  document.body.dataset.theme = 'neon';
  const $ = (id: string) => document.getElementById(id)!;
  const link = new ArcadeLink<RaceView>('race', mode);
  const renderer = new RaceRenderer($('track') as HTMLCanvasElement, { mode, me: () => (mode === 'window' ? link.seat : -1) });

  // In a window the player's own car runs ahead of the pictures, to answer the keys at once.
  const own = mode === 'window' ? new OwnCar(link) : null;

  new ArcadeOverlay($('game'), link, {
    title: 'arcade.race',
    howTo: 'race.howto',
    colours: COLOURS,
    score: (score) => {
      if (!score) return t('race.dnf');
      const place = 4 - Math.floor(score / 100000);
      const rest = score % 100000;
      return rest ? `${ordinal(place)} · ${lapTime(99999 - rest)}` : `${ordinal(place)} · ${t('race.dnf')}`;
    },
  });

  // Cars that drive themselves while nobody races: the screen should never stand still.
  const attract = makeAttract();

  function names(): string[] {
    return link.room?.players.map((p) => p.name) ?? [];
  }

  /** The cars to draw now, and the newest picture of the race, if one is on. */
  function current(): { cars: DrawCar[]; view: RaceView | null } {
    const room = link.room;
    if (!room || room.phase === 'lobby' || !room.view) return { cars: attract.cars(), view: null };
    // When pictures stall, the others carry on a little way rather than stop dead.
    const s = link.sample(100);
    const view = link.latest();
    if (!s || !view) return { cars: [], view: null };
    const cars = between(s.a, s.b, s.t, names());
    if (own) mine(cars, view);
    return { cars, view };
  }

  /** The player's own car where the window has it, eased back to the pictures when it stops. */
  let left: { x: number; y: number; a: number; at: number } | null = null;
  let shown: DrawCar | null = null;
  function mine(cars: DrawCar[], view: RaceView): void {
    const seat = link.seat;
    const index = cars.findIndex((c) => c.seat === seat);
    if (index < 0) return;
    const ahead = own!.draw(names()[seat] ?? '', view.c[seat]);
    if (ahead) {
      cars[index] = ahead;
      shown = ahead;
      left = null;
      return;
    }
    // Running ahead stopped (the race is over, or the line went): from where it was shown,
    // over a quarter of a second, to where the pictures have it.
    const car = cars[index];
    if (shown) {
      left = { x: shown.x - car.x, y: shown.y - car.y, a: shown.a - car.a, at: performance.now() };
      shown = null;
    }
    if (!left) return;
    const k = 1 - (performance.now() - left.at) / 250;
    if (k <= 0) {
      left = null;
      return;
    }
    cars[index] = { ...car, x: car.x + left.x * k, y: car.y + left.y * k, a: car.a + left.a * k };
  }

  let phase = '';
  link.onRoom((room) => {
    if (room.phase !== phase) {
      // A new race on the grid: old tyre marks go.
      if (room.phase === 'countdown' || (room.phase === 'lobby' && phase !== '')) renderer.clear();
      phase = room.phase;
    }
  });

  const readouts = mode === 'window' ? windowReadouts(link) : screenReadouts(link);
  function frame(now: number): void {
    attract.tick(now);
    const { cars, view } = current();
    renderer.draw(cars, now);
    readouts(cars, view, link.room);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { link, own };
}

function makeAttract(): { tick: (now: number) => void; cars: () => DrawCar[] } {
  const crew = ['Nyx', 'Volt', 'Ghost'];
  const skills = [1, 0.94, 0.88];
  let cars: Car[] = [];
  let last = 0;
  let owed = 0;
  function reset(): void {
    cars = skills.map((_, i) => {
      const spot = gridSpot(i);
      return newCar(spot.x, spot.y, spot.a);
    });
  }
  reset();
  return {
    tick(now) {
      const dt = 1 / 60;
      owed = Math.min(owed + (last ? (now - last) / 1000 : 0), 0.25);
      last = now;
      while (owed >= dt) {
        owed -= dt;
        cars.forEach((car, i) => stepCar(car, autopilot(car, skills[i]), dt));
      }
    },
    cars: () =>
      cars.map((car, i) => ({
        seat: i,
        x: car.x,
        y: car.y,
        a: car.a,
        v: Math.hypot(car.vx, car.vy),
        flags: (car.drifting ? 1 : 0) | (car.boosting ? 2 : 0),
        name: crew[i],
        pos: 0,
      })),
  };
}

type Readouts = (cars: DrawCar[], view: RaceView | null, room: Room<RaceView> | null) => void;

/** The window: place, lap and time for the player, the boost meter, the map, the big moments. */
function windowReadouts(link: ArcadeLink<RaceView>): Readouts {
  const $ = (id: string) => document.getElementById(id)!;
  const minimap = $('minimap') as HTMLCanvasElement;
  const texts = () => {
    $('keys').textContent = t('race.keys');
    $('leave').textContent = t('race.leave');
    $('l-pos').textContent = t('race.pos');
    $('l-lap').textContent = t('race.lap');
    $('l-time').textContent = t('race.time');
    $('l-boost').textContent = t('race.boost');
  };
  texts();
  onLanguage(texts);
  let lastLap = 0;
  let bannerUntil = 0;
  let finishedShown = false;
  return (cars, view, room) => {
    const seat = link.seat;
    const racing = !!view && !!room && room.phase !== 'lobby';
    const row = racing && seat >= 0 ? view!.c[seat] : null;
    $('hud').hidden = !row;
    $('boost').hidden = !row;
    drawMinimap(minimap, cars, racing ? seat : -1);
    if (!row || !view) {
      lastLap = 0;
      finishedShown = false;
      $('banner').hidden = true;
      return;
    }
    const total = view.c.filter(Boolean).length;
    $('pos').innerHTML = `${row[9]}<small>/${total}</small>`;
    $('lap').innerHTML = `${Math.max(1, Math.min(row[4], view.L))}<small>/${view.L}</small>`;
    const done = (row[8] & FLAG_DONE) !== 0;
    $('time').textContent = lapTime(done ? row[7] : view.t);
    const meter = $('meter');
    meter.style.setProperty('--fill', `${row[6]}%`);
    meter.classList.toggle('ready', row[6] > 25);
    // The big moments, across the middle for a second or two.
    const now = performance.now();
    if (row[4] !== lastLap) {
      if (row[4] === view.L && lastLap > 0 && !done) show(t('race.final'), 'final');
      lastLap = row[4];
    }
    if (done && !finishedShown) {
      finishedShown = true;
      show(`${t('race.finished')} · ${ordinal(row[9])}`, 'done', 4000);
    }
    const ends = view.e && !done ? Math.max(0, Math.ceil((view.e - view.t) / 10)) : 0;
    $('ends').hidden = !ends;
    if (ends) $('ends').textContent = t('race.ends', { s: ends });
    // Once the result is up, it says it all.
    if (now > bannerUntil || room!.phase === 'over') $('banner').hidden = true;
    if (room!.phase === 'over') $('ends').hidden = true;

    function show(text: string, kind: string, ms = 2200): void {
      const el = $('banner');
      el.textContent = text;
      el.className = `banner ${kind}`;
      el.hidden = false;
      bannerUntil = performance.now() + ms;
    }
  };
}

/** The big screen: the standings along the bottom, the lap and the clock at the top. */
function screenReadouts(link: ArcadeLink<RaceView>): Readouts {
  const $ = (id: string) => document.getElementById(id)!;
  const texts = () => {
    $('title').textContent = t('arcade.race');
    $('where').textContent = t('race.where');
  };
  texts();
  onLanguage(texts);
  let lastKey = '';
  return (_cars, view, room) => {
    const racing = !!view && !!room && room.phase !== 'lobby';
    $('board').hidden = !racing;
    if (!racing || !view || !room) {
      lastKey = '';
      return;
    }
    const leader = view.c.reduce((best, r) => (r && (!best || r[9] < best[9]) ? r : best), null as RaceView['c'][number]);
    $('lap').textContent = `${t('race.lap')} ${Math.max(1, Math.min(leader?.[4] ?? 1, view.L))}/${view.L}`;
    $('clock').textContent = lapTime(view.t);
    const ends = view.e ? Math.max(0, Math.ceil((view.e - view.t) / 10)) : 0;
    $('ends').hidden = !ends || room.phase !== 'play';
    if (ends) $('ends').textContent = t('race.ends', { s: ends });
    const rows = view.c
      .map((r, seat) => ({ r, seat }))
      .filter((x): x is { r: NonNullable<RaceView['c'][number]>; seat: number } => !!x.r)
      .sort((a, b) => a.r[9] - b.r[9]);
    const key = rows.map((x) => `${x.seat}:${x.r[9]}:${x.r[4]}:${x.r[8] & FLAG_DONE}:${x.r[7]}`).join('|');
    if (key === lastKey) return;
    lastKey = key;
    $('standings').innerHTML = rows
      .map(({ r, seat }) => {
        const name = room.players[seat]?.name ?? '';
        const done = (r[8] & FLAG_DONE) !== 0;
        const right = done ? lapTime(r[7]) : `${t('race.lap')} ${Math.max(1, Math.min(r[4], LAPS))}`;
        return `<li style="--c:${COLOURS[seat % 4]}" class="${done ? 'done' : ''}"><b>${r[9]}</b><span>${escape(name)}</span><em>${right}</em></li>`;
      })
      .join('');
  };
}

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
