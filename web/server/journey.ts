/**
 * The journey every player takes, step by step. The plugin owns where things are in the world
 * (it sends the stations on connect); this file owns what a player has to do at each of them.
 */
export interface Step {
  id: string;
  /** The station the player has to go to; the HUD points at it. */
  station: string;
  /** Coins for finishing it. */
  reward: number;
}

export const STEPS: Step[] = [
  { id: 'guide', station: 'guide', reward: 0 },
  { id: 'board', station: 'board', reward: 10 },
  { id: 'market', station: 'market', reward: 5 },
  { id: 'workshop', station: 'workshop', reward: 10 },
  { id: 'observatory', station: 'observatory', reward: 10 },
  { id: 'cliff', station: 'cliff', reward: 10 },
  { id: 'finale', station: 'finale', reward: 20 },
];

export const START_COINS = 30;

export function stepIndex(id: string): number {
  return STEPS.findIndex((step) => step.id === id);
}

/** Items the market sells. Prices start at `base` and move with what everyone buys. */
export interface Ware {
  id: string;
  base: number;
  /** Minecraft item id the plugin gives. */
  item: string;
  count: number;
}

export const WARES: Ware[] = [
  { id: 'spyglass', base: 12, item: 'minecraft:spyglass', count: 1 },
  { id: 'bread', base: 2, item: 'minecraft:bread', count: 3 },
  { id: 'lantern', base: 4, item: 'minecraft:lantern', count: 1 },
  { id: 'map', base: 6, item: 'minecraft:map', count: 1 },
  { id: 'rocket', base: 3, item: 'minecraft:firework_rocket', count: 2 },
];
