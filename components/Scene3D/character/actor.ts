import { MathUtils, type Camera } from "three";
import { attention, nudges, pointer, tap, themeMotion } from "../interaction";
import { breathe, CLIPS, holdBook, pointAt, REACTIONS, walk, type ReactionName } from "./clips";
import { Figure } from "./figure";
import { CHANNELS, createPose, resetPose } from "./pose";
import { findPath, floorHeight, type Point } from "./route";
import { CUSHION, ROUTINES, showcaseSteps, SHOWCASE, SPOTS, VIEWER_YAW, type Routine, type Step } from "./routines";
import { Senses } from "./senses";

const WALK_SPEED = 1.35;
/** Radianes de paso por unidad caminada: la zancada coincide con el avance. */
const STRIDE = 5.6;
/** Velocidad con la que el cuerpo va hacia la pose pedida (1/s). */
const POSE_FOLLOW = 9;
/** Las reacciones son más rápidas que lo que hace solo. */
const REACTION_FOLLOW = 17;
/** Cuánto más rápido va cuando lo llaman, y cuánto más largo es el paso. */
const HURRY = 1.8;
const HURRY_STRIDE = 1.25;
const TURN_FOLLOW = 7;
/** Rutinas recientes que no se repiten, para que no se note el bucle. */
const MEMORY = 2;

/** Segundos con el mouse sobre un proyecto antes de ir: pasar por encima no lo llama. */
const CALL_AFTER = 0.3;
/** Segundos sin saludar de nuevo, aunque el mouse le vuelva a pasar por encima. */
const WAVE_EVERY = 5;
/** Segundos con el mouse quieto hasta que se aburre y sigue con lo suyo. */
const BORED_AFTER = 3;
/** Desde qué distancia mira al mouse: paseando o concentrado en algo. */
const NOTICE = 9;
const NOTICE_BUSY = 2.4;
/** Lo que hace cuando le hacen clic, en orden, para que tres clics muestren las tres. */
const TRICKS: ReactionName[] = ["hop", "spin", "dance"];

/** Altura del hombro, desde donde señala. */
const SHOULDER = 1.5;

const TAU = Math.PI * 2;
const angleTo = (from: number, to: number) => MathUtils.euclideanModulo(to - from + Math.PI, TAU) - Math.PI;

/** El personaje: decide qué hacer, camina hasta ahí y lo hace. Sin estado de React. */
export class Actor {
  readonly figure = new Figure();
  private readonly senses = new Senses(this.figure);

  private readonly pose = createPose();
  private readonly target = createPose();

  private x = -0.4;
  private z = -0.6;
  private yaw = VIEWER_YAW;
  /** Hacia dónde mira para lo que está haciendo: vuelve ahí si se dio vuelta para atenderte. */
  private heading = this.yaw;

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

  private reaction: ReactionName | null = null;
  private reactionTime = 0;
  private trick = 0;
  private nextWave = 0;
  private wasHovered = false;
  /** Segundos que lleva el mouse sobre el proyecto, y los que lleva sin estar en el que muestra. */
  private calledFor = 0;
  private calledBy: string | null = null;
  private ignoredFor = 0;

  private frozen = false;
  private clock = 0;
  private nextBlink = 2;

  /** El mouse está sobre él. */
  get hovered() {
    return this.senses.hovered;
  }

  update(delta: number, camera: Camera) {
    // Al volver de otra pestaña delta puede ser enorme: no se teletransporta.
    const dt = Math.min(delta, 1 / 20);
    this.frozen = false;
    this.clock += dt;

    this.senses.update(camera);
    this.listen(dt, camera);

    resetPose(this.target);
    // Parado deja lo que hacía y te atiende; sentado o acostado, sin levantarse.
    const attending = this.reaction !== null || (this.hovered && this.senses.idle < BORED_AFTER);
    if (attending && !this.low && !("show" in this.step)) {
      this.pace = 0;
      if (this.holdingBook) holdBook(this.target);
      this.turnTo(VIEWER_YAW, dt);
    } else {
      this.elapsed += dt;
      if ("go" in this.step) this.walkTo(this.step, dt);
      else if ("show" in this.step) this.show(this.step.show, dt);
      else this.perform(this.step, dt);
    }
    breathe(this.target, this.clock);
    this.react(dt);

    const k = 1 - Math.exp(-(this.reaction ? REACTION_FOLLOW : POSE_FOLLOW) * dt);
    for (const channel of CHANNELS) {
      this.pose[channel] += (this.target[channel] - this.pose[channel]) * k;
    }
    this.place(this.blink());
  }

  /** Para quien pide menos movimiento: sentado leyendo, quieto. */
  freeze() {
    // Un clic de ahora no tiene que hacerlo saltar cuando se reactive.
    tap.pending = false;
    if (this.frozen) return;
    this.frozen = true;
    this.senses.hovered = false;
    this.reaction = null;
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

  /** Sentado o acostado. */
  private get low() {
    return "play" in this.step && (this.step.play === "read" || this.step.play === "lie" || this.step.play === "sitFloor");
  }

  private get holdingBook() {
    return this.pose.book > 0.5;
  }

  /** Atiende al mouse: un proyecto señalado, un clic, o que le pasen por encima. */
  private listen(dt: number, camera: Camera) {
    // En una pantalla táctil no hay hover: tocar un proyecto abre su ficha y listo.
    const project = pointer.fine && pointer.over ? attention.project : null;
    this.calledFor = project && project === this.calledBy ? this.calledFor + dt : 0;
    this.calledBy = project;
    if (project && this.calledFor > CALL_AFTER) this.answer(project);

    if (tap.pending) {
      tap.pending = false;
      if (this.senses.hit(tap.u, tap.v, camera)) {
        this.startReaction(this.low ? "giggle" : TRICKS[this.trick++ % TRICKS.length]);
      }
    }

    if (this.hovered && !this.wasHovered && !this.reaction && this.clock > this.nextWave) {
      this.startReaction("play" in this.step && this.step.play === "lie" ? "waveLying" : "wave");
    }
    this.wasHovered = this.hovered;
  }

  /** Va a mostrar un proyecto, si no lo está haciendo ya. */
  private answer(project: string) {
    const showcase = SHOWCASE.get(project);
    if (!showcase) return;
    if ([this.step, ...this.steps].some((step) => "show" in step && step.show === project)) return;

    this.endReaction();
    const lying = "play" in this.step && this.step.play === "lie";
    this.steps = showcaseSteps(project, showcase.spot, { lying, holdingBook: this.holdingBook });
    this.next();
  }

  private startReaction(name: ReactionName) {
    this.endReaction();
    this.reaction = name;
    this.reactionTime = 0;
    this.nextWave = this.clock + WAVE_EVERY;
  }

  private endReaction() {
    this.reaction = null;
    // Después de una vuelta entera queda como estaba, sin desenroscarse.
    this.pose.turn = angleTo(0, this.pose.turn);
  }

  /** Lo que el mouse le agrega a la pose: la reacción y hacia dónde mira. */
  private react(dt: number) {
    if (this.reaction) {
      const { clip, time } = REACTIONS[this.reaction];
      this.reactionTime += dt;
      if (this.reaction !== "spin") this.senses.lookAtViewer(this.target, 0.85);
      clip(this.target, this.reactionTime);
      if (this.reactionTime >= time) this.endReaction();
      return;
    }
    if ("show" in this.step || this.senses.idle > BORED_AFTER) return;

    const free = "go" in this.step || ("play" in this.step && this.step.play === "lookAround");
    const reach = free ? NOTICE : NOTICE_BUSY;
    const near = 1 - MathUtils.smoothstep(this.senses.distance, reach * 0.6, reach);
    if (near > 0) this.senses.lookAtPointer(this.target, near);
  }

  private turnTo(yaw: number, dt: number) {
    const turn = angleTo(this.yaw, yaw);
    this.yaw += turn * (1 - Math.exp(-TURN_FOLLOW * dt));
    return Math.abs(turn);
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
      return;
    }
    if ("show" in step) {
      this.ignoredFor = 0;
      return;
    }
    this.heading = this.yaw;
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

      const advance = Math.min(distance, WALK_SPEED * (step.hurry ? HURRY : 1) * this.pace * dt);
      if (distance > 1e-4) {
        this.x += (dx / distance) * advance;
        this.z += (dz / distance) * advance;
      }
      this.phase += (advance * STRIDE) / (step.hurry ? HURRY_STRIDE : 1);
      if (distance - advance < 0.02) {
        this.path.shift();
        // Recién ahora está lejos del mueble: si lo llaman antes, sale por el mismo lado.
        this.exit = null;
      }
    } else {
      this.pace = MathUtils.damp(this.pace, 0, 10, dt);
      if (!point && this.turnTo(step.go.yaw, dt) < 0.06) this.next();
    }
    walk(this.target, this.phase, this.pace * (step.hurry ? HURRY_STRIDE : 1));
  }

  /** Señala el proyecto y va mirando de a ratos al objeto y a vos, hasta que el mouse se va. */
  private show(project: string, dt: number) {
    const { spot, target } = SHOWCASE.get(project)!;
    this.pace = 0;
    this.turnTo(spot.yaw, dt);

    if (this.holdingBook) holdBook(this.target);
    const dx = target[0] - this.x;
    const dy = target[1] - SHOULDER;
    const dz = target[2] - this.z;
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    pointAt(this.target, dx * c - dz * s, dy, dx * s + dz * c);
    if (this.elapsed % 3 < 1.1) this.senses.lookAtRoom(this.target, target, 0.9);
    else this.senses.lookAtViewer(this.target, 0.9);

    this.ignoredFor = attention.project === project && pointer.over ? 0 : this.ignoredFor + dt;
    if (this.elapsed > 1.6 && this.ignoredFor > 0.7) this.next();
  }

  private perform(step: Extract<Step, { play: unknown }>, dt: number) {
    this.pace = 0;
    this.turnTo(this.heading, dt);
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
