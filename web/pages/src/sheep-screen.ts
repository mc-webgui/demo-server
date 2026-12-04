import { loadGameFont } from '@webgui/client';
import { ArcadeLink, ArcadeOverlay } from './arcade';
import './i18n-sheep';
import { COLOURS, Field, type SheepView } from './sheep-draw';

// Sheepdog Trials' big screen on the village green: the match for everyone walking past, a flock
// grazing and the best herders between matches. A screen cannot open a window, so a click asks
// the backend, which asks the game to open the game's window for whoever clicked.
loadGameFont().catch(() => {});
const link = new ArcadeLink<SheepView>('sheep', 'screen');
const field = new Field(document.getElementById('field') as HTMLCanvasElement);
new ArcadeOverlay(document.getElementById('stage')!, link, { title: 'arcade.sheep', howTo: 'sheep.how', colours: COLOURS });
document.body.addEventListener('click', () => link.live.send({ type: 'arcade-open', game: 'sheep' }));

function frame(): void {
  const room = link.room;
  const live = room?.phase === 'countdown' || room?.phase === 'play' || room?.phase === 'over';
  field.draw(live ? link.sample() : null, { names: room?.players.map((p) => p.name) ?? [], me: -1 });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
