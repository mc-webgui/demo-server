import { ArcadeLink, ArcadeOverlay } from './arcade';
import { blend, COLOURS, HockeyRenderer, type HockeyView } from './hockey-draw';
import './i18n-hockey';
import './neon';
import './neon.css';

// Neon Hockey's big screen in the district: the match for whoever walks past, and the empty
// table glowing between matches. A screen cannot open a window, so a click asks the backend,
// and the backend asks the game server to open the game for whoever clicked.
document.body.dataset.theme = 'neon';
const link = new ArcadeLink<HockeyView>('hockey', 'screen');
const renderer = new HockeyRenderer(document.getElementById('table') as HTMLCanvasElement, true);
new ArcadeOverlay(document.getElementById('game')!, link, {
  title: 'arcade.hockey',
  howTo: 'hockey.how',
  colours: COLOURS,
});

document.body.addEventListener('click', () => link.live.send({ type: 'arcade-open', game: 'hockey' }));

function frame(): void {
  const sample = link.sample();
  const view = sample ? blend(sample.a, sample.b, sample.t) : link.room?.view ?? null;
  renderer.draw({ room: link.room, view, latest: link.latest(), seat: -1, own: null });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
