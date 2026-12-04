/**
 * The journey every player takes, step by step. The plugin owns where things are in the world
 * (it sends the stations on connect); this file owns what a player has to do at each of them.
 *
 * It runs through three worlds: Brightwater, a village where everything is as the game has
 * always been; the neon district, a city at night in the rain; and Halcyon, a station in orbit.
 * Each crossing from one to the next is a step of its own, and the last brings the player home.
 */
export type Act = 'village' | 'neon' | 'orbit';

export interface Step {
  id: string;
  /** The station the player has to go to; the HUD points at it. */
  station: string;
  /** The world the step happens in. */
  act: Act;
  /** Coins for finishing it, or credits in the neon district. */
  reward: number;
}

export const STEPS: Step[] = [
  { id: 'guide', station: 'guide', act: 'village', reward: 0 },
  { id: 'board', station: 'board', act: 'village', reward: 10 },
  { id: 'market', station: 'market', act: 'village', reward: 5 },
  { id: 'workshop', station: 'workshop', act: 'village', reward: 10 },
  { id: 'observatory', station: 'observatory', act: 'village', reward: 10 },
  { id: 'rift', station: 'rift', act: 'village', reward: 10 },
  { id: 'fixer', station: 'fixer', act: 'neon', reward: 0 },
  { id: 'exchange', station: 'exchange', act: 'neon', reward: 0 },
  { id: 'hack', station: 'hack', act: 'neon', reward: 60 },
  { id: 'elevator', station: 'elevator', act: 'neon', reward: 0 },
  { id: 'iris', station: 'iris', act: 'orbit', reward: 0 },
  { id: 'transmit', station: 'transmit', act: 'orbit', reward: 0 },
  { id: 'cryo', station: 'cryo', act: 'orbit', reward: 0 },
  { id: 'finale', station: 'finale', act: 'village', reward: 20 },
];

export const START_COINS = 30;

export function stepIndex(id: string): number {
  return STEPS.findIndex((step) => step.id === id);
}

/** Where a player is, by the step they are on: home again once it is all done. */
export function actOf(step: number): Act {
  return STEPS[step]?.act ?? 'village';
}

/** Something sold: at the village market for coins, or at the district's kiosk for credits. */
export interface Ware {
  id: string;
  act: 'village' | 'neon';
  base: number;
  /** Minecraft item id the plugin gives. */
  item: string;
  count: number;
  /** The name the item gets in the game, as a key the plugin words in the player's language. */
  name?: string;
  /** A price that stays where it is, whatever others buy. */
  fixed?: boolean;
}

export const WARES: Ware[] = [
  { id: 'spyglass', act: 'village', base: 12, item: 'minecraft:spyglass', count: 1 },
  { id: 'bread', act: 'village', base: 2, item: 'minecraft:bread', count: 3 },
  { id: 'lantern', act: 'village', base: 4, item: 'minecraft:lantern', count: 1 },
  { id: 'map', act: 'village', base: 6, item: 'minecraft:map', count: 1 },
  { id: 'rocket', act: 'village', base: 3, item: 'minecraft:firework_rocket', count: 2 },
  { id: 'decryptor', act: 'neon', base: 150, item: 'minecraft:echo_shard', count: 1, name: 'decryptor', fixed: true },
  { id: 'noodles', act: 'neon', base: 18, item: 'minecraft:mushroom_stew', count: 1, name: 'noodles' },
  { id: 'volt', act: 'neon', base: 12, item: 'minecraft:honey_bottle', count: 1, name: 'volt' },
  { id: 'glowstick', act: 'neon', base: 9, item: 'minecraft:glow_ink_sac', count: 2, name: 'glowstick' },
];

/**
 * How many credits a coin is worth at a moment: it drifts in slow waves and twitches every few
 * seconds, the same for everyone, so the ticker and the kiosk always agree.
 */
export function rate(at: number): number {
  const s = at / 1000;
  const bucket = Math.floor(s / 4);
  const jitter = (Math.sin(bucket * 12.9898) * 43758.5453) % 1;
  const value = 6.2 + 1.6 * Math.sin(s / 97) + 0.7 * Math.sin(s / 23 + 1.3) + 0.35 * jitter;
  return Math.round(Math.max(4, value) * 100) / 100;
}

/** The rate over the last few minutes, a point every four seconds, for the ticker's chart. */
export function rateHistory(now: number, points = 60): { at: number; rate: number }[] {
  const step = 4000;
  const last = Math.floor(now / step) * step;
  return Array.from({ length: points }, (_, i) => {
    const at = last - (points - 1 - i) * step;
    return { at, rate: rate(at) };
  });
}
