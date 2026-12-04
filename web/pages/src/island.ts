// Brightwater's island as the map draws it. The game server's plugin generates the island from a
// plan (plugin/src/main/java/space/webgui/demo/Island.java); the shapes here follow that plan and
// have to be changed with it.

/** Half the island's length east to west, and its depth north to south, in blocks. */
const A = 125;
const B = 110;
/** Where the rim is kept smooth: the pier's tip, due north, and the cliff under the rift. */
const CALM = [-Math.PI / 2, Math.atan2(12.5 / B, 1)];

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};
const remainder = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

function calm(angle: number): number {
  let c = 1;
  for (const keep of CALM) c = Math.min(c, smooth((Math.abs(remainder(angle - keep)) - 0.04) / 0.3));
  return c;
}

/** How far out the rim is in a direction, as a share of the plain oval. */
function edge(angle: number): number {
  const wobble = 0.075 * Math.sin(3 * angle + 1.3) + 0.045 * Math.sin(5 * angle + 0.4)
    + 0.025 * Math.sin(11 * angle + 2.1) + 0.012 * Math.sin(17 * angle + 0.7);
  return 1 + wobble * calm(angle);
}

/** The rim, as points in blocks, all the way round. */
export function rim(steps = 240): [number, number][] {
  const points: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * 2 * Math.PI - Math.PI;
    const r = edge(a);
    points.push([A * r * Math.cos(a), B * r * Math.sin(a)]);
  }
  return points;
}

/** The roads, through their points, and the stream from the pond over the west rim. */
export const ROADS: [number, number][][] = [
  [[0.5, -108], [0.5, -90], [-2.5, -72], [-0.5, -54], [0.5, -38], [0.5, -30]],
  [[13.5, -27.5], [30, -29], [48, -24], [64, -15], [78, -9], [90, -7], [97, -4.5], [100, -3]],
  [[108.5, 4.5], [112, 8], [116, 11], [119.5, 12.5]],
  [[0.5, -6], [1.5, 12], [0.5, 30], [-0.5, 50], [0.5, 72], [0.5, 96]],
  [[10, -9], [20, -4], [30.5, 0], [30.5, 3]],
  [[-13.5, -27.5], [-30, -24], [-44, -14], [-52, -9]],
];
export const STREAM: [number, number][] = [[-62, -8], [-74, -6], [-86, -1], [-99, -5], [-112, -2], [-132, 0]];
export const POND = { x: -62, z: -8, r: 8 };
export const SQUARE = { x: 0.5, z: -19.5, r: 16 };
export const HILL = { x: 104.5, z: 0.5 };
/** The fields, as boxes from corner to corner. */
export const FIELDS: [number, number, number, number][] = [[-44, 24, -20, 68], [38, 30, 60, 70]];
/** The pier off the north tip. */
export const PIER: [number, number, number, number] = [-2, -125, 2, -111];
/** The little islands round the big one: where, and how wide. */
export const ISLETS: [number, number, number][] = [
  [-162, -38, 9], [152, -78, 7], [-122, 130, 8], [166, 72, 6], [40, -152, 5], [-72, -142, 6], [96, 136, 5], [-178, 60, 4],
];
