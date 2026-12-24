import { MathUtils, Vector3, type Camera } from "three";
import { attention, pointer } from "../interaction";
import type { Figure, JointName } from "./figure";
import type { Pose } from "./pose";

/** Cuánto se separa el mouse del cuerpo y todavía cuenta como "encima" (unidades del cuarto). */
const TOUCH_RADIUS = 0.5;
/** Del cuello al centro de la cabeza. */
const HEAD_CENTER = 0.34;
/** Cuánto gira la cabeza como mucho (rad). Más allá de GIVE_UP deja de intentarlo. */
const MAX_TURN = 1.15;
const MAX_NOD = 0.55;
const GIVE_UP = 2.4;
/** Mira hacia el mouse como si flotara adelante del cuarto, no pegado a la pared. */
const POINTER_DEPTH = 3;

type Flat = { x: number; y: number };

/**
 * Lo que el personaje percibe del mouse. Todo son cuentas sobre la pantalla
 * (la cámara es ortográfica): sin raycasts ni mallas invisibles.
 */
export class Senses {
  /** El mouse está sobre él y no sobre un proyecto, que siempre tiene prioridad. */
  hovered = false;
  /** Del mouse a la cabeza, en unidades del cuarto. */
  distance = Infinity;
  /** Segundos desde que se movió el mouse. */
  idle = Infinity;

  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly back = new Vector3();
  private readonly cursor = new Vector3();
  private readonly head = new Vector3();
  private readonly joint = new Vector3();
  private readonly aim = new Vector3();

  constructor(private readonly figure: Figure) {}

  update(camera: Camera) {
    camera.matrixWorld.extractBasis(this.right, this.up, this.back);
    this.figure.bones.head.getWorldPosition(this.head);
    this.idle = (performance.now() - pointer.lastMove) / 1000;

    if (!pointer.fine || !pointer.over) {
      this.hovered = false;
      this.distance = Infinity;
      return;
    }
    this.cursor.set(pointer.u * 2 - 1, pointer.v * 2 - 1, 0).unproject(camera);
    const cursor = this.flatten(this.cursor);
    const head = this.flatten(this.head);
    this.distance = Math.hypot(cursor.x - head.x, cursor.y - head.y);
    this.hovered = !attention.project && this.touches(cursor);
  }

  /** ¿Un clic en este punto de la pantalla le dio a él? */
  hit(u: number, v: number, camera: Camera) {
    return this.touches(this.flatten(this.aim.set(u * 2 - 1, v * 2 - 1, 0).unproject(camera)));
  }

  /** Gira la cabeza hacia el mouse. `weight`: 0 no lo mira, 1 del todo. */
  lookAtPointer(pose: Pose, weight: number) {
    const depth = this.head.dot(this.back) - this.cursor.dot(this.back) + POINTER_DEPTH;
    this.aim.copy(this.cursor).addScaledVector(this.back, depth);
    this.turnHead(pose, this.aim, weight);
  }

  /** Mira a quien está del otro lado de la pantalla. */
  lookAtViewer(pose: Pose, weight: number) {
    this.turnHead(pose, this.aim.copy(this.head).addScaledVector(this.back, 10), weight);
  }

  /** Mira un punto del cuarto. */
  lookAtRoom(pose: Pose, point: readonly [number, number, number], weight: number) {
    this.aim.set(...point);
    this.figure.root.parent?.localToWorld(this.aim);
    this.turnHead(pose, this.aim, weight);
  }

  /** Funciona en cualquier postura: trabaja en el espacio del pecho, del que cuelga la cabeza. */
  private turnHead(pose: Pose, world: Vector3, weight: number) {
    const { chest, head } = this.figure.bones;
    const local = chest.worldToLocal(world).sub(head.position);
    const turn = Math.atan2(local.x, local.z);
    const nod = -Math.atan2(local.y - HEAD_CENTER, Math.hypot(local.x, local.z));
    const k = weight * (1 - MathUtils.smoothstep(Math.abs(turn), MAX_TURN + 0.4, GIVE_UP));
    pose.headY = MathUtils.lerp(pose.headY, MathUtils.clamp(turn, -MAX_TURN, MAX_TURN), k);
    pose.headX = MathUtils.lerp(pose.headX, MathUtils.clamp(nod, -MAX_NOD, MAX_NOD), k);
  }

  /** Posición en el plano de la pantalla, en unidades del cuarto. */
  private flatten(world: Vector3): Flat {
    return { x: world.dot(this.right), y: world.dot(this.up) };
  }

  private place(name: JointName, lift = 0): Flat {
    const bone = this.figure.bones[name];
    return this.flatten(bone.localToWorld(this.joint.set(0, lift, 0)));
  }

  /** El cuerpo son dos segmentos: de la cabeza a la cadera y de la cadera a los pies. */
  private touches(point: Flat) {
    const hips = this.place("hips");
    return (
      toSegment(point, this.place("head", HEAD_CENTER), hips) < TOUCH_RADIUS ||
      toSegment(point, hips, this.place("shinL", -0.4)) < TOUCH_RADIUS * 0.8
    );
  }
}

function toSegment(p: Flat, a: Flat, b: Flat) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const k = length > 0 ? MathUtils.clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / length, 0, 1) : 0;
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
}
