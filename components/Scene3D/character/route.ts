/**
 * Por dónde se puede caminar. Los muebles no se mueven, así que alcanza con
 * unos pocos puntos de paso: las conexiones se calculan una sola vez al cargar
 * y buscar un camino es recorrer una decena de puntos.
 *
 * Todo en el plano del piso (x, z), en unidades del cuarto.
 */
export type Point = readonly [x: number, z: number];

/** Lo que ocupa el cuerpo: cuánto se agranda cada mueble al esquivarlo. */
const BODY = 0.3;

/** Rectángulos [xMin, zMin, xMax, zMax] y círculos [x, z, radio]. Medidos de los .glb. */
const BOXES: [number, number, number, number][] = [
  [-1.8, -4.2, 2.6, -2.2], // escritorio
  [-4.2, -3.2, -3.36, -1.1], // biblioteca
  [-3.3, 0.15, -1.75, 1.65], // pila de libros
];
const CIRCLES: [number, number, number][] = [
  [-2.35, 2.35, 0.62], // almohadón
  [-3.5, 3.35, 0.55], // planta
  [2.0, 1.6, 0.7], // robot
];

/** La alfombra: elipse [x, z, radio x, radio z] y su espesor. */
const RUG = [0.3, 0.9, 2.2, 1.7] as const;
const RUG_HEIGHT = 0.045;

/** Altura del piso: sube un poquito arriba de la alfombra. */
export function floorHeight(x: number, z: number) {
  const edge = Math.hypot((x - RUG[0]) / RUG[2], (z - RUG[1]) / RUG[3]);
  return RUG_HEIGHT * Math.min(1, Math.max(0, (1.06 - edge) / 0.12));
}

const WAYPOINTS: Point[] = [
  [-1.2, -0.7],
  [0, -1.2],
  [2.4, -1.1],
  [-1, 1.6],
  [0.3, 2.9],
];

/** ¿Se puede ir derecho de `a` a `b`? Prueba puntos a lo largo del segmento. */
export function isClear(a: Point, b: Point) {
  const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
  for (let i = 0; i <= steps; i++) {
    const k = steps === 0 ? 0 : i / steps;
    const x = a[0] + (b[0] - a[0]) * k;
    const z = a[1] + (b[1] - a[1]) * k;
    if (BOXES.some(([x0, z0, x1, z1]) => x > x0 - BODY && x < x1 + BODY && z > z0 - BODY && z < z1 + BODY)) return false;
    if (CIRCLES.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + BODY)) return false;
  }
  return true;
}

/** Camino más corto esquivando los muebles (Dijkstra), sin incluir el punto de partida. */
export function findPath(from: Point, to: Point): Point[] {
  const nodes = [from, ...WAYPOINTS, to];
  const goal = nodes.length - 1;
  const cost = nodes.map((_, i) => (i === 0 ? 0 : Infinity));
  const previous = nodes.map(() => -1);
  const pending = new Set(nodes.keys());

  while (pending.size > 0) {
    let current = -1;
    for (const i of pending) if (current < 0 || cost[i] < cost[current]) current = i;
    pending.delete(current);
    if (current === goal || cost[current] === Infinity) break;
    for (const i of pending) {
      const total = cost[current] + Math.hypot(nodes[i][0] - nodes[current][0], nodes[i][1] - nodes[current][1]);
      if (total < cost[i] && isClear(nodes[current], nodes[i])) {
        cost[i] = total;
        previous[i] = current;
      }
    }
  }

  // Sin camino posible va derecho: mejor rozar un mueble que quedarse trabado.
  if (previous[goal] < 0) return [to];
  const path: Point[] = [];
  for (let i = goal; i > 0; i = previous[i]) path.unshift(nodes[i]);
  return path;
}
