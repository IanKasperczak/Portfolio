import { MathUtils } from "three";
import { nudges, themeMotion } from "../interaction";
import { breathe, CLIPS, holdBook, walk } from "./clips";
import { Figure } from "./figure";
import { CHANNELS, createPose, resetPose } from "./pose";
import { findPath, floorHeight, type Point } from "./route";
import { CUSHION, ROUTINES, SPOTS, type Routine, type Step } from "./routines";

const WALK_SPEED = 1.35;
/** Radianes de paso por unidad caminada: la zancada coincide con el avance. */
const STRIDE = 5.6;
/** Velocidad con la que el cuerpo va hacia la pose pedida (1/s). */
const POSE_FOLLOW = 9;
const TURN_FOLLOW = 7;
/** Rutinas recientes que no se repiten, para que no se note el bucle. */
const MEMORY = 2;

const TAU = Math.PI * 2;
const angleTo = (from: number, to: number) => MathUtils.euclideanModulo(to - from + Math.PI, TAU) - Math.PI;

/** El personaje: decide qué hacer, camina hasta ahí y lo hace. Sin estado de React. */
export class Actor {
  readonly figure = new Figure();

  private readonly pose = createPose();
  private readonly target = createPose();

  private x = -0.4;
  private z = -0.6;
  private yaw = Math.PI / 4;

  private readonly recent: string[] = [];
  private steps: Step[] = [];
  private step: Step = { play: "lookAround", time: 2.5 };
  private elapsed = 0;
  private duration = 2.5;
  private nextTouch = Infinity;

  /** Por dónde salir después de arrimarse a un mueble, donde la ruta no puede arrancar. */
  private exit: Point | null = null;
  private path: Point[] = [];
  private phase = 0;
  private pace = 0;

  private frozen = false;
  private clock = 0;
  private nextBlink = 2;

  update(delta: number) {
    // Al volver de otra pestaña delta puede ser enorme: no se teletransporta.
    const dt = Math.min(delta, 1 / 20);
    this.frozen = false;
    this.clock += dt;
    this.elapsed += dt;

    resetPose(this.target);
    if ("go" in this.step) this.walkTo(this.step, dt);
    else this.perform(this.step, dt);
    breathe(this.target, this.clock);

    const k = 1 - Math.exp(-POSE_FOLLOW * dt);
    for (const channel of CHANNELS) {
      this.pose[channel] += (this.target[channel] - this.pose[channel]) * k;
    }
    this.place(this.blink());
  }

  /** Para quien pide menos movimiento: sentado leyendo, quieto. */
  freeze() {
    if (this.frozen) return;
    this.frozen = true;
    this.yaw = SPOTS.cushion.yaw;
    [this.x, this.z] = CUSHION;
    CLIPS.read(resetPose(this.pose), 2);
    this.place(1);
    // Si se reactiva el movimiento, retoma desde el almohadón.
    this.steps = [];
    this.exit = SPOTS.cushion.at;
    this.start({ play: "read", time: 3, seat: CUSHION });
  }

  dispose() {
    this.figure.dispose();
  }

  private place(eyes: number) {
    this.figure.root.position.set(this.x, floorHeight(this.x, this.z), this.z);
    this.figure.root.rotation.y = this.yaw;
    this.figure.apply(this.pose, eyes);
  }

  private start(step: Step) {
    this.step = step;
    this.elapsed = 0;
    if ("go" in step) {
      this.path = this.exit
        ? [this.exit, ...findPath(this.exit, step.go.at)]
        : findPath([this.x, this.z], step.go.at);
      this.exit = null;
      return;
    }
    this.duration = typeof step.time === "number" ? step.time : MathUtils.randFloat(...step.time);
    this.nextTouch = step.touch?.at ?? Infinity;
    if (step.seat) this.exit ??= [this.x, this.z];
  }

  private next() {
    if (this.steps.length === 0) this.steps = [...this.chooseRoutine().steps];
    this.start(this.steps.shift()!);
  }

  /** Al azar según el peso de cada una, sin repetir las últimas. */
  private chooseRoutine(): Routine {
    const night = themeMotion.night > 0.5;
    const weight = (routine: Routine) =>
      this.recent.includes(routine.name) ? 0 : night ? routine.nightWeight : routine.weight;
    let roll = Math.random() * ROUTINES.reduce((sum, routine) => sum + weight(routine), 0);
    const chosen = ROUTINES.find((routine) => weight(routine) > 0 && (roll -= weight(routine)) <= 0) ?? ROUTINES[0];

    this.recent.push(chosen.name);
    if (this.recent.length > MEMORY) this.recent.shift();
    return chosen;
  }

  private walkTo(step: Extract<Step, { go: unknown }>, dt: number) {
    if (step.carrying) holdBook(this.target);

    // Primero se incorpora: no arranca a caminar desde el piso.
    const standing = this.pose.hipY > 0.8 && this.pose.hipX > -0.25;
    const point = this.path[0];

    if (point && standing) {
      const dx = point[0] - this.x;
      const dz = point[1] - this.z;
      const distance = Math.hypot(dx, dz);
      const turn = angleTo(this.yaw, Math.atan2(dx, dz));
      this.yaw += turn * (1 - Math.exp(-TURN_FOLLOW * dt));

      // Si tiene que girar mucho, primero gira; al llegar, frena.
      const facing = MathUtils.smoothstep(Math.cos(turn), 0.2, 0.9);
      const braking = this.path.length === 1 ? MathUtils.clamp(distance / 0.35, 0.35, 1) : 1;
      this.pace = MathUtils.damp(this.pace, facing * braking, 8, dt);

      const advance = Math.min(distance, WALK_SPEED * this.pace * dt);
      if (distance > 1e-4) {
        this.x += (dx / distance) * advance;
        this.z += (dz / distance) * advance;
      }
      this.phase += advance * STRIDE;
      if (distance - advance < 0.02) this.path.shift();
    } else {
      this.pace = MathUtils.damp(this.pace, 0, 10, dt);
      if (!point) {
        const turn = angleTo(this.yaw, step.go.yaw);
        this.yaw += turn * (1 - Math.exp(-TURN_FOLLOW * dt));
        if (Math.abs(turn) < 0.06) this.next();
      }
    }
    walk(this.target, this.phase, this.pace);
  }

  private perform(step: Extract<Step, { play: unknown }>, dt: number) {
    this.pace = 0;
    CLIPS[step.play](this.target, this.elapsed);

    if (step.seat) {
      this.x = MathUtils.damp(this.x, step.seat[0], 5, dt);
      this.z = MathUtils.damp(this.z, step.seat[1], 5, dt);
    }
    if (step.touch && this.elapsed >= this.nextTouch) {
      nudges.set(step.touch.project, step.touch.strength);
      this.nextTouch += step.touch.every ?? Infinity;
    }
    if (this.elapsed >= this.duration) this.next();
  }

  private blink() {
    const since = this.clock - this.nextBlink;
    if (since < 0) return 1;
    if (since > 0.14) this.nextBlink = this.clock + MathUtils.randFloat(1.8, 5);
    return Math.abs(MathUtils.clamp(since / 0.07, 0, 2) - 1);
  }
}
