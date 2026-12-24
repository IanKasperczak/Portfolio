import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  TorusGeometry,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { LOOK } from "./look";
import { STANDING_HIP, type Pose } from "./pose";

/**
 * Muñeco articulado, armado con primitivas al cargar (no hay archivo que bajar).
 *
 * Todas las piezas se funden en UNA malla con huesos y el color va en los
 * vértices: el personaje entero cuesta un solo draw call por pasada, incluido
 * el libro y el parpadeo (son huesos que se achican).
 */

/** Huesos: padre y posición de la articulación parado, con los pies en y = 0, mirando a +Z. */
const JOINTS = {
  hips: { parent: null, at: [0, STANDING_HIP, 0] },
  chest: { parent: "hips", at: [0, 1.02, 0] },
  head: { parent: "chest", at: [0, 1.64, 0.01] },
  eyes: { parent: "head", at: [0, 1.99, 0.36] },
  armL: { parent: "chest", at: [0.3, 1.5, 0] },
  foreL: { parent: "armL", at: [0.3, 1.14, 0] },
  armR: { parent: "chest", at: [-0.3, 1.5, 0] },
  foreR: { parent: "armR", at: [-0.3, 1.14, 0] },
  legL: { parent: "hips", at: [0.14, 0.9, 0] },
  shinL: { parent: "legL", at: [0.14, 0.5, 0] },
  legR: { parent: "hips", at: [-0.14, 0.9, 0] },
  shinR: { parent: "legR", at: [-0.14, 0.5, 0] },
  book: { parent: "chest", at: [0, 1.28, 0.5] },
} as const satisfies Record<string, { parent: string | null; at: readonly [number, number, number] }>;

export type JointName = keyof typeof JOINTS;
const JOINT_NAMES = Object.keys(JOINTS) as JointName[];

/** Nombre de la malla en la escena: el post-processing la busca para no desenfocarla. */
export const CHARACTER_NAME = "character";

type Triple = [number, number, number];

const tint = new Color();

/** Colorea una pieza y la pega entera a un hueso. */
function part(
  joint: JointName,
  color: string,
  geometry: BufferGeometry,
  [x, y, z]: Triple,
  { scale, rotate, matrix }: { scale?: Triple; rotate?: Triple; matrix?: Matrix4 } = {},
) {
  // RoundedBox viene sin índice y las demás con: para fundirlas, todas sin él.
  const piece = geometry.index ? geometry.toNonIndexed() : geometry;
  if (scale) piece.scale(...scale);
  if (rotate) piece.rotateX(rotate[0]).rotateY(rotate[1]).rotateZ(rotate[2]);
  if (matrix) piece.applyMatrix4(matrix);
  piece.translate(x, y, z);
  piece.deleteAttribute("uv");

  const count = piece.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const indices = new Uint16Array(count * 4);
  const weights = new Float32Array(count * 4);
  const bone = JOINT_NAMES.indexOf(joint);
  tint.set(color);
  for (let i = 0; i < count; i++) {
    tint.toArray(colors, i * 3);
    indices[i * 4] = bone;
    weights[i * 4] = 1;
  }
  piece.setAttribute("color", new BufferAttribute(colors, 3));
  piece.setAttribute("skinIndex", new Uint16BufferAttribute(indices, 4));
  piece.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  return piece;
}

const ball = (radius: number, detail = 12) => new SphereGeometry(radius, detail, Math.round(detail * 0.7));
const limb = (radius: number, length: number) => new CapsuleGeometry(radius, length, 2, 9);
const box = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 1, r);

/**
 * Cabeza: una esfera "cuadradita" (superelipse), con más cachete que una
 * esfera común. `faceZ` da la superficie en cada punto, para apoyar la cara.
 */
const HEAD: { at: Triple; size: Triple; power: number } = { at: [0, 1.98, 0], size: [0.42, 0.375, 0.39], power: 2.5 };

function headShape() {
  const geometry = new SphereGeometry(1, 18, 13);
  const position = geometry.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    const { power } = HEAD;
    const reach = (Math.abs(v.x) ** power + Math.abs(v.y) ** power + Math.abs(v.z) ** power) ** (-1 / power);
    v.multiplyScalar(reach);
    position.setXYZ(i, v.x * HEAD.size[0], v.y * HEAD.size[1], v.z * HEAD.size[2]);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function faceZ(x: number, y: number) {
  const { at, size, power } = HEAD;
  const rest = 1 - Math.abs((x - at[0]) / size[0]) ** power - Math.abs((y - at[1]) / size[1]) ** power;
  return at[2] + size[2] * Math.max(rest, 0) ** (1 / power);
}

/** Un rulo: gota que se afina y se levanta en la punta. A lo largo de +X, hacia afuera +Y. */
function curl(length: number, width: number) {
  const geometry = new SphereGeometry(1, 6, 4);
  geometry.rotateZ(Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const taper = 1 - 0.45 * Math.max(0, x) ** 2;
    position.setXYZ(
      i,
      x * length,
      position.getY(i) * width * 0.85 * taper + 0.6 * length * Math.max(0, x) ** 2,
      position.getZ(i) * width * taper,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

const HAIR: { at: Triple; size: Triple } = { at: [0, 2.09, -0.07], size: [0.47, 0.42, 0.44] };

/** Pelo: una base lisa que tapa la cabeza y rulos repartidos encima. */
function hairParts() {
  const parts = [part("head", LOOK.hair, new SphereGeometry(1, 14, 10), HAIR.at, { scale: HAIR.size })];
  const normal = new Vector3();
  const along = new Vector3();
  const across = new Vector3();

  const addCurl = (x: number, y: number, z: number, swirl: number, length: number, width: number) => {
    normal.set(x, y, z).normalize();
    // La punta cae siguiendo la cabeza, torcida hacia un lado.
    along.set(0, -1, 0).addScaledVector(normal, normal.y);
    if (along.lengthSq() < 0.05) along.set(1, 0, 0.4);
    along.normalize().applyAxisAngle(normal, swirl);
    across.crossVectors(along, normal);
    parts.push(
      part(
        "head",
        LOOK.hair,
        curl(length, width),
        [
          HAIR.at[0] + normal.x * HAIR.size[0],
          HAIR.at[1] + normal.y * HAIR.size[1],
          HAIR.at[2] + normal.z * HAIR.size[2],
        ],
        { matrix: new Matrix4().makeBasis(along, normal, across) },
      ),
    );
  };

  // Repartidos parejo (espiral de Fibonacci), salteando la cara y las orejas.
  const COUNT = 40;
  for (let i = 0; i < COUNT; i++) {
    const y = 1 - ((i + 0.5) / COUNT) * 1.72;
    const ring = Math.sqrt(1 - y * y);
    const angle = i * 2.39996;
    const x = Math.cos(angle) * ring;
    const z = Math.sin(angle) * ring;
    const overFace = z > 0.15 && y < 0.5;
    const overEar = Math.abs(x) > 0.55 && y < -0.12 && z > -0.35;
    if (!overFace && !overEar) addCurl(x, y, z, Math.sin(i * 1.7) * 1.4, 0.155, 0.15);
  }
  // Flequillo: cae sobre la frente, desparejo.
  addCurl(-0.62, 0.42, 0.7, -0.7, 0.14, 0.12);
  addCurl(-0.32, 0.5, 0.82, 0.9, 0.15, 0.13);
  addCurl(0.02, 0.46, 0.88, -0.6, 0.16, 0.13);
  addCurl(0.34, 0.51, 0.81, 0.8, 0.15, 0.13);
  addCurl(0.64, 0.42, 0.7, 0.6, 0.14, 0.12);
  // Patillas, por delante de las orejas.
  addCurl(-0.9, 0.02, 0.38, 0.25, 0.15, 0.09);
  addCurl(0.9, 0.02, 0.38, -0.25, 0.15, 0.09);
  return parts;
}

function buildGeometry() {
  const parts = [
    // Buzo con capucha, bolsillo canguro y cordones
    part("chest", LOOK.hoodie, box(0.62, 0.62, 0.42, 0.17), [0, 1.27, 0]),
    part("chest", LOOK.hoodieTrim, box(0.61, 0.11, 0.42, 0.05), [0, 0.98, 0]),
    part("chest", LOOK.hoodieTrim, box(0.38, 0.17, 0.05, 0.025), [0, 1.13, 0.2]),
    part("chest", LOOK.hoodieTrim, new TorusGeometry(0.2, 0.085, 6, 14), [0, 1.57, -0.04], {
      rotate: [Math.PI / 2 + 0.22, 0, 0],
    }),
    part("chest", LOOK.skin, new CylinderGeometry(0.12, 0.13, 0.16, 9), [0, 1.6, 0]),
    part("hips", LOOK.shorts, box(0.57, 0.26, 0.4, 0.1), [0, 0.9, 0]),

    // Cabeza
    part("head", LOOK.skin, headShape(), HEAD.at),
    part("head", LOOK.skin, ball(0.032, 6), [0, 1.885, faceZ(0, 1.885) + 0.004]),
    part("head", LOOK.mouth, new TorusGeometry(0.2, 0.011, 4, 6, 0.72), [0, 1.988, faceZ(0, 1.79)], {
      rotate: [0, 0, -Math.PI / 2 - 0.36],
    }),
    // Arito en la oreja izquierda
    part("head", LOOK.earring, new TorusGeometry(0.036, 0.013, 5, 10), [0.475, 1.8, 0.02], {
      rotate: [0, Math.PI / 2, 0],
    }),
    ...hairParts(),

    // Libro abierto: dos tapas en V con sus páginas
    ...[1, -1].flatMap((side) => [
      part("book", LOOK.bookCover, box(0.28, 0.38, 0.03, 0.01), [side * 0.135, 1.28, 0.5], { rotate: [0, side * 0.3, 0] }),
      part("book", LOOK.bookPages, box(0.25, 0.34, 0.04, 0.01), [side * 0.13, 1.28, 0.475], { rotate: [0, side * 0.3, 0] }),
    ]),
  ];

  for (const [side, x] of [["L", 1], ["R", -1]] as const) {
    const arm = `arm${side}` as const;
    const fore = `fore${side}` as const;
    const leg = `leg${side}` as const;
    const shin = `shin${side}` as const;
    const eyeZ = faceZ(0.18, 1.99);
    parts.push(
      part("head", LOOK.skin, ball(0.115, 8), [x * 0.435, 1.9, -0.02], { scale: [0.65, 1, 0.8] }),
      part("eyes", LOOK.eyes, ball(1, 10), [x * 0.18, 1.99, eyeZ - 0.012], { scale: [0.056, 0.118, 0.035] }),
      part("eyes", LOOK.eyeShine, ball(0.019, 6), [x * 0.18 + 0.012, 2.05, eyeZ + 0.014], { scale: [1, 1.3, 0.6] }),
      part("head", LOOK.brows, new TorusGeometry(0.125, 0.021, 5, 6, 1.45), [x * 0.19, 2.045, faceZ(0.19, 2.15) + 0.005], {
        rotate: [0, x * 0.25, Math.PI / 2 - 0.725 + x * 0.06],
      }),
      part("chest", LOOK.strings, limb(0.014, 0.2), [x * 0.085, 1.4, 0.215]),
      part("chest", LOOK.strings, ball(0.026, 6), [x * 0.085, 1.28, 0.22], { scale: [1, 1.4, 1] }),

      part(arm, LOOK.hoodie, limb(0.13, 0.3), [x * 0.3, 1.33, 0]),
      part(fore, LOOK.hoodie, limb(0.125, 0.14), [x * 0.3, 1.04, 0]),
      part(fore, LOOK.hoodieTrim, new CylinderGeometry(0.115, 0.115, 0.09, 10), [x * 0.3, 0.9, 0]),
      // Mano de manopla, con el pulgar
      part(fore, LOOK.skin, ball(0.1, 9), [x * 0.3, 0.79, 0.01], { scale: [0.7, 1.2, 0.95] }),
      part(fore, LOOK.skin, ball(0.045, 6), [x * 0.275, 0.82, 0.095], { scale: [0.9, 1.4, 1] }),

      part(leg, LOOK.shorts, new CylinderGeometry(0.16, 0.185, 0.34, 11), [x * 0.145, 0.74, 0]),
      part(leg, LOOK.skin, limb(0.095, 0.14), [x * 0.14, 0.55, 0]),
      part(shin, LOOK.skin, limb(0.092, 0.24), [x * 0.14, 0.35, 0]),

      // Zapatillas: suela blanca, cordones y franja al costado
      part(shin, LOOK.shoes, box(0.25, 0.22, 0.44, 0.07), [x * 0.145, 0.165, 0.07]),
      part(shin, LOOK.shoes, new CylinderGeometry(0.115, 0.12, 0.1, 9), [x * 0.14, 0.24, -0.01]),
      part(shin, LOOK.shoeDetail, box(0.265, 0.1, 0.45, 0.045), [x * 0.145, 0.05, 0.07]),
      part(shin, LOOK.shoeDetail, limb(0.014, 0.1), [x * 0.145, 0.28, 0.14], { rotate: [0, 0, Math.PI / 2] }),
      part(shin, LOOK.shoeDetail, limb(0.014, 0.1), [x * 0.145, 0.27, 0.205], { rotate: [0, 0, Math.PI / 2] }),
      part(shin, LOOK.shoeDetail, limb(0.016, 0.2), [x * 0.268, 0.155, 0.04], { rotate: [Math.PI / 2 - 0.3, 0, 0] }),
    );
  }

  // Con índice otra vez: cada vértice compartido se calcula una sola vez.
  return mergeVertices(mergeGeometries(parts));
}

export class Figure {
  /** Se mueve y gira con esto: el origen está en el piso, entre los pies. */
  readonly root = new Group();
  readonly bones = {} as Record<JointName, Bone>;
  private readonly mesh: SkinnedMesh;

  constructor() {
    for (const name of JOINT_NAMES) {
      const { parent, at } = JOINTS[name];
      const bone = new Bone();
      bone.name = name;
      const origin = parent ? JOINTS[parent as JointName].at : [0, 0, 0];
      bone.position.set(at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]);
      if (parent) this.bones[parent as JointName].add(bone);
      this.bones[name] = bone;
    }

    const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
    this.mesh = new SkinnedMesh(buildGeometry(), material);
    this.mesh.name = CHARACTER_NAME;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    // Siempre está dentro del cuarto: calcular si se ve costaría más que dibujarlo.
    this.mesh.frustumCulled = false;
    // No le tapa el mouse a los proyectos que tiene atrás. Si el mouse está
    // sobre él lo calcula senses.ts, mucho más barato que un raycast.
    this.mesh.raycast = () => {};
    this.mesh.add(this.bones.hips);
    // Primero gira y después inclina: así apuntar la cabeza es exacto.
    this.bones.head.rotation.order = "YXZ";
    this.root.add(this.mesh);
    this.root.updateMatrixWorld(true);
    this.mesh.bind(new Skeleton(JOINT_NAMES.map((name) => this.bones[name])));
  }

  /** `eyes`: 1 abiertos, 0 cerrados. */
  apply(pose: Pose, eyes: number) {
    const b = this.bones;
    b.hips.position.y = pose.hipY;
    b.hips.rotation.set(pose.hipX, pose.turn, pose.hipZ);
    b.chest.rotation.set(pose.chestX, pose.chestY, pose.chestZ);
    b.head.rotation.set(pose.headX, pose.headY, pose.headZ);
    b.armL.rotation.set(pose.armLX, pose.armLY, pose.armLZ);
    b.armR.rotation.set(pose.armRX, -pose.armRY, -pose.armRZ);
    b.foreL.rotation.x = pose.elbowL;
    b.foreR.rotation.x = pose.elbowR;
    b.legL.rotation.set(pose.legLX, pose.legLY, pose.legLZ);
    b.legR.rotation.set(pose.legRX, -pose.legRY, -pose.legRZ);
    b.shinL.rotation.x = pose.kneeL;
    b.shinR.rotation.x = pose.kneeR;
    b.eyes.scale.y = Math.max(eyes, 0.08);
    // Escala 0 daría una matriz que no se puede invertir.
    b.book.scale.setScalar(Math.max(pose.book, 0.001));
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshStandardMaterial).dispose();
    this.mesh.skeleton.dispose();
  }
}
