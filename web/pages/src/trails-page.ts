import { ArcadeLink, ArcadeOverlay, type Room } from './arcade';
import { onLanguage, t } from './i18n';
import { Attract, COLOURS, TrailsRenderer, WINS, type TrailsView } from './trails-draw';
import { Predictor } from './trails-predict';

/**
 * What Orbit Trails' window and its big screen share: the line to the room, the arena, the
 * strip of players along the top, the overlay, and crafts flying themselves while nobody plays.
 */
export function mountTrails(mode: 'window' | 'screen'): { link: ArcadeLink<TrailsView>; predictor: Predictor | null } {
  document.body.dataset.theme = 'orbit';
  const $ = (id: string) => document.getElementById(id)!;
  const link = new ArcadeLink<TrailsView>('trails', mode);
  // Only the player's own window runs their craft ahead; the big screen shows what happened.
  const predictor = mode === 'window' ? new Predictor(link) : null;
  let attract: Attract | null = null;
  const renderer = new TrailsRenderer($('field') as HTMLCanvasElement, {
    me: () => (mode === 'window' ? link.seat : -1),
    names: () => link.room?.players.map((p) => p.name) ?? [],
    big: mode === 'screen',
    own: () => (predictor && !attract?.running ? predictor.own() : null),
  });
  attract = new Attract((view) => renderer.feed(view));
  const overlay = new ArcadeOverlay($('arena'), link, { title: 'arcade.trails', howTo: 'trails.howto', colours: COLOURS });
  // The player's ping sits in the strip along the bottom, between the keys and the way out.
  if (overlay.netElement) $('net').appendChild(overlay.netElement);

  function texts(): void {
    $('title').textContent = t('arcade.trails');
    $('deck').textContent = t('trails.deck');
    if (mode === 'window') {
      $('keys').textContent = t('trails.keys');
      $('leave').textContent = t('trails.leave');
    }
  }

  function strip(room: Room<TrailsView> | null): void {
    const el = $('strip');
    if (!room) {
      el.replaceChildren();
      return;
    }
    const people = room.phase === 'lobby' ? room.seats : room.players;
    const view = attract!.running ? null : renderer.latest();
    const me = link.me;
    el.innerHTML = people
      .map((p, i) => {
        const colour = COLOURS[i % COLOURS.length];
        const wins = view?.w[i] ?? 0;
        // Down for good: a crash a late turn may still undo is not one yet.
        const down = view && room.phase === 'play' && view.c[i] && !view.c[i][3] && !view.c[i][5];
        const pips = Array.from({ length: WINS }, (_, n) => `<b class="${n < wins ? 'on' : ''}"></b>`).join('');
        return `<div class="chip${down ? ' down' : ''}${mode === 'window' && p.uuid === me ? ' you' : ''}" style="--c:${colour}">
          <i></i><span class="name">${escape(p.name)}</span><span class="pips">${pips}</span></div>`;
      })
      .join('');
  }

  link.onRoom((room) => {
    const match = room.phase !== 'lobby' && room.view;
    if (match) {
      if (attract!.running) {
        attract!.stop();
        renderer.clear();
      }
      renderer.feed(room.view!);
    } else if (!attract!.running) {
      renderer.clear();
      attract!.start();
    }
    strip(room);
  });
  let lastStrip = '';
  link.onView((view) => {
    if (attract!.running) return;
    renderer.feed(view);
    // The strip changes only when someone goes down or scores.
    const key = view.w.join() + view.c.map((c) => `${c[3]}${c[5] ?? 0}`).join();
    if (key !== lastStrip) {
      lastStrip = key;
      strip(link.room);
    }
  });
  attract!.start();
  texts();
  onLanguage(() => {
    texts();
    strip(link.room);
  });
  return { link, predictor };
}

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
