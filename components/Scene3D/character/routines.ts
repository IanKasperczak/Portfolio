import type { ClipName } from "./clips";
import type { Point } from "./route";

/** Un lugar donde hace algo: dónde se para y hacia dónde mira (radianes, 0 = +Z). */
type Spot = { at: Point; yaw: number };

export const SPOTS = {
  laptop: { at: [0.72, -1.87], yaw: -2.757 },
  books: { at: [-2.3, -0.42], yaw: 0 },
  robot: { at: [1.45, 0.42], yaw: 0.42 },
  cushion: { at: [-1.6, 3.1], yaw: Math.PI / 4 },
  rug: { at: [-0.5, 0.8], yaw: (Math.PI * 3) / 4 },
  center: { at: [-0.4, -0.6], yaw: Math.PI / 4 },
} satisfies Record<string, Spot>;

export type Step =
  | { go: Spot; carrying?: boolean }
  | {
      play: ClipName;
      /** Segundos. Con dos valores, un tiempo al azar entre ellos. */
      time: number | [number, number];
      /** Se corre hasta acá mientras dura: para sentarse sobre algo o arrimarse a un mueble. */
      seat?: Point;
      /** Toca un proyecto: su objeto se tambalea. `every` lo repite. */
      touch?: { project: string; at: number; every?: number; strength: number };
    };

export type Routine = { name: string; weight: number; nightWeight: number; steps: Step[] };

/** Centro del almohadón. */
export const CUSHION: Point = [-2.35, 2.35];

/** Lo que hace en el cuarto. De noche duerme más y se mueve menos. */
export const ROUTINES: Routine[] = [
  {
    name: "code",
    weight: 3,
    nightWeight: 2,
    steps: [
      { go: SPOTS.laptop },
      { play: "type", time: [8, 14], seat: [0.7, -1.98], touch: { project: "gimnasio", at: 0.6, every: 2.6, strength: 0.25 } },
    ],
  },
  {
    name: "read",
    weight: 3,
    nightWeight: 2,
    steps: [
      { go: SPOTS.books },
      { play: "pickBook", time: 1.5, touch: { project: "study-ai", at: 0.6, strength: 1 } },
      { go: SPOTS.cushion, carrying: true },
      { play: "read", time: [10, 16], seat: CUSHION },
      { go: SPOTS.books, carrying: true },
      { play: "returnBook", time: 1.9, touch: { project: "study-ai", at: 0.9, strength: 1 } },
    ],
  },
  {
    name: "robot",
    weight: 3,
    nightWeight: 1,
    steps: [
      { go: SPOTS.robot },
      { play: "pat", time: [3.5, 5], seat: [1.55, 0.7], touch: { project: "bot", at: 0.5, every: 0.9, strength: 0.7 } },
    ],
  },
  {
    name: "rest",
    weight: 2,
    nightWeight: 5,
    steps: [
      { go: SPOTS.rug },
      { play: "sitFloor", time: 1.1 },
      { play: "lie", time: [9, 15] },
      { play: "sitFloor", time: 0.9 },
    ],
  },
  {
    name: "stretch",
    weight: 1.5,
    nightWeight: 1,
    steps: [{ go: SPOTS.center }, { play: "stretch", time: 3 }, { play: "lookAround", time: [3, 5] }],
  },
];
