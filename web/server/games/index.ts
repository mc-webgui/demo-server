import type { Game } from '../arcade.ts';
import { sheep } from './sheep.ts';
import { hockey } from './hockey.ts';
import { trails } from './trails.ts';
import { race } from './race.ts';

/** The arcade's games: one in the village, two in the neon district and one on the station. */
export const GAMES: Game[] = [sheep, hockey, race, trails];
