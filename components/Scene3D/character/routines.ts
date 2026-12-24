import { getRoomProjects } from "@/lib/projects";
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
  | { go: Spot; carrying?: boolean; hurry?: boolean }
  /** Muestra un proyecto (su id) hasta que el mouse se va. */
  | { show: string }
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

/** Hacia dónde mira para quedar de frente a la cámara. */
export const VIEWER_YAW = Math.PI / 4;

/**
 * Desde dónde muestra cada proyecto: al costado, sin taparlo. Uno que no esté
 * acá simplemente no se muestra.
 */
const SHOW_FROM: Record<string, Point> = {
  gimnasio: [-0.95, -1.86],
  "study-ai": [-2.0, -0.45],
  bot: [0.35, 1.75],
};

export const SHOWCASE = new Map(
  getRoomProjects("es").flatMap(({ id, room }) => {
    const at = SHOW_FROM[id];
    if (!at) return [];
    const [x, y, z] = room.position;
    // Medio de frente a quien mira, medio girado hacia el objeto.
    const toObject = Math.atan2(x - at[0], z - at[1]) - VIEWER_YAW;
    const yaw = VIEWER_YAW + Math.atan2(Math.sin(toObject), Math.cos(toObject)) * 0.35;
    return [[id, { spot: { at, yaw }, target: [x, y + room.size[1] * 0.5, z] as const }] as const];
  }),
);

const RETURN_BOOK: Step[] = [
  { go: SPOTS.books, carrying: true },
  { play: "returnBook", time: 1.9, touch: { project: "study-ai", at: 0.9, strength: 1 } },
];

/** Deja lo que estaba haciendo y va corriendo a mostrar un proyecto. */
export function showcaseSteps(project: string, spot: Spot, from: { lying: boolean; holdingBook: boolean }): Step[] {
  return [
    ...(from.lying ? [{ play: "sitFloor", time: 0.45 } as const] : []),
    { go: spot, carrying: from.holdingBook, hurry: true },
    { show: project },
    ...(from.holdingBook ? RETURN_BOOK : []),
  ];
}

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
      ...RETURN_BOOK,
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
