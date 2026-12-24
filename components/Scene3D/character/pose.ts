/**
 * Una pose son estos números y nada más. Cada animación (clips.ts) escribe la
 * pose que quiere y el personaje va hacia ella con un suavizado, así cualquier
 * animación engancha con cualquier otra sin transiciones escritas a mano.
 *
 * Ángulos en radianes. En brazos y piernas: X negativo = hacia adelante,
 * Z positivo = hacia afuera, Y positivo = girar hacia afuera (los dos lados
 * usan el mismo signo; figure.ts espeja el derecho).
 */
export const CHANNELS = [
  "hipY", // altura de la cadera respecto del piso
  "hipX", // cuerpo entero hacia adelante (+) o acostado hacia atrás (-)
  "hipZ",
  "turn", // giro del cuerpo entero sobre sí mismo
  "chestX", "chestY", "chestZ",
  "headX", "headY", "headZ",
  "armLX", "armLY", "armLZ", "elbowL",
  "armRX", "armRY", "armRZ", "elbowR",
  "legLX", "legLY", "legLZ", "kneeL",
  "legRX", "legRY", "legRZ", "kneeR",
  "book", // 0 = sin libro, 1 = libro en las manos
] as const;

export type Pose = Record<(typeof CHANNELS)[number], number>;

/** Altura de la cadera parado. */
export const STANDING_HIP = 0.92;

/** Parado, con los brazos sueltos. Todas las animaciones parten de acá. */
const REST: Partial<Pose> = {
  hipY: STANDING_HIP,
  armLZ: 0.14,
  armRZ: 0.14,
  elbowL: -0.18,
  elbowR: -0.18,
  legLZ: 0.04,
  legRZ: 0.04,
};

export function createPose(): Pose {
  return resetPose({} as Pose);
}

export function resetPose(pose: Pose): Pose {
  for (const channel of CHANNELS) pose[channel] = REST[channel] ?? 0;
  return pose;
}
