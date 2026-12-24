import type { Pose } from "./pose";

/**
 * Las animaciones. Cada una recibe la pose en reposo y la modifica según el
 * tiempo `t` (segundos desde que empezó). Son funciones puras y baratas: unas
 * pocas sumas por frame, sin archivos ni mezclador.
 */
export type Clip = (pose: Pose, t: number) => void;

const { sin, cos, max, PI } = Math;

/** Respiración: va por debajo de todas las demás. */
export function breathe(pose: Pose, t: number) {
  const b = sin(t * 1.9);
  pose.chestX += b * 0.015;
  pose.armLZ += b * 0.02;
  pose.armRZ += b * 0.02;
}

/** `phase` avanza con la distancia recorrida, así los pies no patinan. */
export function walk(pose: Pose, phase: number, amount: number) {
  const s = sin(phase);
  const c = cos(phase);
  pose.legLX = -s * 0.62 * amount;
  pose.legRX = s * 0.62 * amount;
  // La rodilla se dobla mientras la pierna vuelve hacia adelante.
  pose.kneeL = max(0, c) * 0.85 * amount;
  pose.kneeR = max(0, -c) * 0.85 * amount;
  pose.hipY += (Math.abs(c) * 0.055 - 0.01) * amount;
  pose.hipZ = c * 0.03 * amount;
  pose.chestY = s * 0.1 * amount;
  pose.chestX += 0.05 * amount;
  if (pose.book < 0.5) {
    pose.armLX = s * 0.55 * amount;
    pose.armRX = -s * 0.55 * amount;
    pose.elbowL = -0.45;
    pose.elbowR = -0.45;
  }
}

/** Brazos alrededor del libro, contra el pecho. */
export function holdBook(pose: Pose) {
  pose.book = 1;
  pose.armLX = pose.armRX = -0.62;
  pose.armLY = pose.armRY = -0.3;
  pose.armLZ = pose.armRZ = 0.1;
  pose.elbowL = pose.elbowR = -0.85;
}

const lookAround: Clip = (pose, t) => {
  pose.headY = sin(t * 0.9) * 0.55;
  pose.headX = sin(t * 0.6 + 1) * 0.1;
  pose.chestY = sin(t * 0.9 - 0.4) * 0.12;
  pose.hipZ = sin(t * 0.7) * 0.025;
};

const stretch: Clip = (pose, t) => {
  // Sube los brazos, se queda estirado y suelta.
  const up = t < 2.2 ? 1 : 0;
  pose.armLX = pose.armRX = -2.75 * up;
  pose.armLZ = pose.armRZ = 0.14 + 0.2 * up;
  pose.elbowL = pose.elbowR = -0.18 - 0.35 * up;
  pose.chestX = -0.16 * up;
  pose.chestZ = up * sin(t * 1.8) * 0.12;
  pose.headX = -0.22 * up;
};

const type: Clip = (pose, t) => {
  // Tipea a ráfagas, con pausas para mirar la pantalla.
  const burst = sin(t * 0.9) > -0.45 ? 1 : 0;
  pose.chestX = 0.12;
  pose.armLX = -2.02 + sin(t * 17) * 0.05 * burst;
  pose.armRX = -2.02 + sin(t * 14 + 1.7) * 0.05 * burst;
  pose.armLY = pose.armRY = -0.12;
  pose.armLZ = pose.armRZ = 0.02;
  pose.elbowL = -0.28 + sin(t * 17 + 0.6) * 0.09 * burst;
  pose.elbowR = -0.28 + sin(t * 14 + 2.3) * 0.09 * burst;
  pose.headX = burst ? 0.1 : -0.08;
  pose.headY = sin(t * 0.55) * 0.1;
  pose.headZ = burst ? 0 : 0.14;
};

/** Palmaditas en la cabeza del robot. */
const pat: Clip = (pose, t) => {
  const tap = sin(t * 7);
  pose.chestX = 0.12;
  pose.armLX = -2.0 + tap * 0.12;
  pose.armLY = 0.05;
  pose.armLZ = 0.02;
  pose.elbowL = -0.2 - tap * 0.1;
  pose.headX = 0.2;
  pose.headZ = sin(t * 1.6) * 0.14;
};

/** Se agacha sobre la pila y agarra (o deja) un libro. */
const reachBooks: Clip = (pose, t) => {
  const down = t < 1.1 ? 1 : 0;
  pose.chestX = 0.42 * down;
  pose.headX = 0.2 * down;
  pose.legLX = pose.legRX = -0.28 * down;
  pose.kneeL = pose.kneeR = 0.5 * down;
  pose.hipY += 0.03 * down;
  pose.armLX = pose.armRX = -1.05 * down;
  pose.elbowL = pose.elbowR = -0.4 * down;
};
const pickBook: Clip = (pose, t) => {
  if (t < 0.8) reachBooks(pose, t);
  else holdBook(pose);
};
const returnBook: Clip = (pose, t) => {
  if (t < 0.5) holdBook(pose);
  else reachBooks(pose, t - 0.5);
  pose.book = t < 0.9 ? 1 : 0;
};

/** Sentado en el almohadón (su parte de arriba está a 0.41). */
const read: Clip = (pose, t) => {
  holdBook(pose);
  pose.hipY = 0.6;
  pose.legLX = pose.legRX = -1.42;
  pose.legLZ = pose.legRZ = 0.16;
  pose.kneeL = 1.12;
  pose.kneeR = 1.12;
  pose.chestX = 0.1;
  pose.headX = 0.36;
  // Recorre los renglones, y cada tanto da vuelta la página.
  pose.headY = ((t * 0.55) % 1) * 0.24 - 0.12;
  const turn = max(0, sin(((t % 5) / 0.8) * PI)) * (t % 5 < 0.8 ? 1 : 0);
  pose.armRX -= turn * 0.3;
  pose.armRY += turn * 0.5;
};

/** Sentado en el piso, apoyado en las manos: paso entre estar parado y acostado. */
const sitFloor: Clip = (pose) => {
  pose.hipY = 0.24;
  pose.hipX = -0.18;
  pose.chestX = 0.1;
  pose.legLX = -1.5;
  pose.legRX = -1.75;
  pose.kneeL = 0.35;
  pose.kneeR = 1.0;
  pose.armLX = pose.armRX = 0.7;
  pose.armLZ = pose.armRZ = 0.3;
  pose.elbowL = pose.elbowR = -0.1;
};

/** Boca arriba en la alfombra, manos detrás de la cabeza y una pierna cruzada. */
const lie: Clip = (pose, t) => {
  pose.hipY = 0.28;
  pose.hipX = -PI / 2;
  pose.chestX = 0.2 + sin(t * 1.3) * 0.02;
  pose.headX = 0.34;
  pose.headY = sin(t * 0.35) * 0.22;
  pose.armLX = pose.armRX = -2.7;
  pose.armLY = pose.armRY = 0.5;
  pose.armLZ = pose.armRZ = 0.75;
  pose.elbowL = pose.elbowR = -2.1;
  pose.legRX = -0.95;
  pose.kneeR = 1.5;
  // Pierna cruzada sobre la rodilla, moviendo el pie.
  pose.legLX = -1.3;
  pose.legLY = 0.35;
  pose.legLZ = 0.05;
  pose.kneeL = 1.05 + sin(t * 2.6) * 0.12;
};

/** Sube y baja una vez (0 → 1 → 0) entre `from` y `to`. */
const bump = (t: number, from: number, to: number) => (t <= from || t >= to ? 0 : sin(((t - from) / (to - from)) * PI));

/**
 * Reacciones al mouse. Van encima de lo que esté haciendo, así que sólo tocan
 * lo que necesitan: saluda con el libro en la otra mano, o tirado en el piso.
 */
const wave: Clip = (pose, t) => {
  pose.armRX = -2.65;
  pose.armRY = 0;
  pose.armRZ = 0.42 + sin(t * 11) * 0.3;
  pose.elbowR = -0.35;
  pose.chestZ += 0.06;
};
/** Acostado, el brazo va hacia el techo. */
const waveLying: Clip = (pose, t) => {
  wave(pose, t);
  pose.armRX = -1.5;
};

/** Se agacha los `amount` que haga falta sin despegar ni hundir los pies. */
function crouch(pose: Pose, amount: number) {
  const angle = amount * 0.7;
  pose.legLX -= angle;
  pose.legRX -= angle;
  pose.kneeL += angle * 2;
  pose.kneeR += angle * 2;
  pose.hipY -= 0.82 * (1 - cos(angle));
}

const hop: Clip = (pose, t) => {
  const air = bump(t, 0.18, 0.68);
  crouch(pose, bump(t, 0, 0.3) + bump(t, 0.6, 0.95));
  pose.hipY += air * 0.55;
  pose.kneeL += air * 0.7;
  pose.kneeR += air * 0.4;
  pose.armLZ += air * 2;
  pose.armRZ += air * 2;
};

/** Una vuelta entera y queda mareado. */
const spin: Clip = (pose, t) => {
  const k = Math.min(max(t - 0.1, 0) / 0.8, 1);
  pose.turn = k * k * (3 - 2 * k) * 2 * PI;
  const air = bump(t, 0.1, 0.9);
  pose.hipY += air * 0.12;
  pose.armLZ += air * 1.1;
  pose.armRZ += air * 1.1;
  const dizzy = t > 0.9 ? max(0, 1 - (t - 0.9) / 1.5) : 0;
  pose.chestZ = sin(t * 6) * 0.2 * dizzy;
  pose.headZ = sin(t * 6 - 0.8) * 0.3 * dizzy;
  pose.headX = 0.15 * dizzy;
};

const dance: Clip = (pose, t) => {
  const beat = sin(t * 8.5);
  crouch(pose, 0.55 * Math.abs(beat));
  pose.hipZ = beat * 0.09;
  pose.chestZ = -beat * 0.16;
  pose.chestY = beat * 0.25;
  pose.headZ = beat * 0.14;
  pose.armLX = -1.5 - beat * 0.7;
  pose.armRX = -1.5 + beat * 0.7;
  pose.elbowL = pose.elbowR = -1.2;
};

/** Cosquillas: se ríe y patalea. Para cuando está sentado o acostado. */
const giggle: Clip = (pose, t) => {
  const fade = max(0, 1 - t / 1.5);
  pose.chestX += sin(t * 26) * 0.07 * fade;
  pose.headZ += sin(t * 13) * 0.16 * fade;
  pose.kneeL += sin(t * 17) * 0.4 * fade;
  pose.kneeR -= sin(t * 17) * 0.4 * fade;
};

/** Con cuánto dura cada una (segundos). */
export const REACTIONS = {
  wave: { clip: wave, time: 1.7 },
  waveLying: { clip: waveLying, time: 1.7 },
  hop: { clip: hop, time: 1 },
  spin: { clip: spin, time: 2.3 },
  dance: { clip: dance, time: 2.9 },
  giggle: { clip: giggle, time: 1.5 },
};
export type ReactionName = keyof typeof REACTIONS;

/** Estira un brazo en la dirección (x, y, z), medida desde el pecho. Usa el del lado que toca. */
export function pointAt(pose: Pose, x: number, y: number, z: number) {
  const length = Math.hypot(x, y, z) || 1;
  const side = Math.asin(x / length);
  const lift = Math.atan2(-z, -y);
  if (x > 0) {
    pose.armLX = lift;
    pose.armLY = 0;
    pose.armLZ = side;
    pose.elbowL = -0.08;
  } else {
    pose.armRX = lift;
    pose.armRY = 0;
    pose.armRZ = -side;
    pose.elbowR = -0.08;
  }
}

export const CLIPS = { lookAround, stretch, type, pat, pickBook, returnBook, read, sitFloor, lie };
export type ClipName = keyof typeof CLIPS;
