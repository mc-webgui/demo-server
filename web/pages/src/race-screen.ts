import './i18n-race';
import { mountRace } from './race-page';

// Neon Drift's big screen in the arcade: the whole circuit for everyone passing. A screen
// cannot open a window itself, so a click asks the backend to have the game open one.
const { link } = mountRace('screen');
document.body.addEventListener('click', () => link.live.send({ type: 'arcade-open', game: 'race' }));
