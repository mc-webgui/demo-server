import { mountTrails } from './trails-page';

// Orbit Trails on the big screen in the rec room: the match for everyone in the room to watch.
// A screen cannot open a window, so a click asks the backend, which asks the game to open one.
const { link } = mountTrails('screen');
document.body.addEventListener('click', () => link.live.send({ type: 'arcade-open', game: 'trails' }));
