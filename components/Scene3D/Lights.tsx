"use client";

import { useMemo, useRef, useState } from "react";
import { useFrame, type RootState } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  MathUtils,
  Object3D,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  type AmbientLight,
  type DirectionalLight,
  type HemisphereLight,
  type PointLight,
  type SpotLight,
} from "three";
import { MAIN_CAMERA_LAYER, motionPrefs, ROOM_PIVOT, sun, themeMotion, viewLayout } from "./interaction";

/*
 * Todas las luces tienen versión de día y de noche, y se mezclan según
 * `themeMotion.night` (0 = día, 1 = noche). De noche: luz de luna fría, menos
 * relleno y la lámpara del escritorio prendida.
 */

/** Interpola un color de día a uno de noche sin crear objetos por frame. */
function lerpColor(target: Color, day: Color, night: Color, t: number) {
  target.lerpColors(day, night, t);
}

const right = new Vector3();
const up = new Vector3();
const upFlat = new Vector3();
const azimuth = new Vector3();

/**
 * Hacia dónde está el sol (vector unitario en el mundo, desde el cuarto).
 * La sacan del mouse, igual que la sombra del fondo (Backdrop):
 *
 * - De qué lado viene: la dirección del sol en pantalla, llevada al piso. Con
 *   el mouse arriba a la derecha el sol queda detrás de la pared azul (la de
 *   la ventana); arriba a la izquierda, detrás de la pared crema; abajo,
 *   del lado abierto del cuarto. Las sombras de adentro caen así para el
 *   mismo lado que la sombra del cuarto sobre el fondo.
 * - Qué tan alto: casi encima con el mouse sobre el cuarto (sombras cortas),
 *   más bajo cuanto más lejos (sombras largas, como la del fondo).
 *
 * Es una función pura del estado: la llaman la luz principal y la de la
 * ventana en su frame, sin depender del orden.
 */
export const sunDirection = new Vector3(0, 1, 0);

/** Altura del sol con el mouse sobre el cuarto y con el mouse lejos. */
const SUN_ELEVATION_HIGH = MathUtils.degToRad(80);
const SUN_ELEVATION_LOW = MathUtils.degToRad(44);
/** A qué distancia del cuarto (en pantalla) el sol llega a su altura más baja. */
const SUN_LOW_AT = 0.95;

function updateSunDirection(state: RootState) {
  const m = state.camera.matrixWorld;
  right.setFromMatrixColumn(m, 0).normalize();
  up.setFromMatrixColumn(m, 1).normalize();

  const aspect = state.size.width / Math.max(1, state.size.height);
  const sx = (sun.u - viewLayout.cx) * aspect;
  const sy = sun.v - viewLayout.cy;

  // De pantalla al piso: "derecha" ya es horizontal; "arriba" en pantalla es
  // hacia el fondo del cuarto, pero visto en escorzo (más corto). Dividir por
  // su largo al cuadrado deshace ese escorzo: la dirección resultante, vista
  // desde la cámara, apunta exactamente hacia el mouse.
  right.y = 0;
  upFlat.copy(up).setY(0);
  azimuth.copy(right).multiplyScalar(sx).addScaledVector(upFlat, sy / Math.max(1e-4, upFlat.lengthSq()));

  const spread = Math.hypot(sx, sy);
  const elevation = MathUtils.lerp(SUN_ELEVATION_HIGH, SUN_ELEVATION_LOW, MathUtils.smoothstep(spread, 0, SUN_LOW_AT));
  const horizontal = azimuth.length();
  if (horizontal > 1e-4) azimuth.divideScalar(horizontal);
  sunDirection.copy(azimuth).multiplyScalar(Math.cos(elevation)).setY(Math.sin(elevation)).normalize();
}

/* -------------------------------------------------------------------------- */
/*  Luz principal: el sol                                                      */
/* -------------------------------------------------------------------------- */

/** Distancia de la luz al cuarto. Sólo importa para la cámara de sombras. */
const KEY_DISTANCE = 18;
const KEY = {
  day: { color: new Color("#fff1d8"), intensity: 2.3 },
  night: { color: new Color("#8fa6e6"), intensity: 0.75 },
};

/**
 * Luz direccional que arma las sombras del cuarto, desde `sunDirection`.
 * Las paredes también proyectan sombra: si el sol está detrás de una, esa
 * pared tapa el sol y adentro sólo entra por la ventana.
 */
export function KeyLight() {
  const light = useRef<DirectionalLight>(null);

  useFrame((state) => {
    const node = light.current;
    if (!node) return;

    updateSunDirection(state);
    node.position.copy(ROOM_PIVOT).addScaledVector(sunDirection, KEY_DISTANCE);
    node.target.position.copy(ROOM_PIVOT);
    node.target.updateMatrixWorld();

    const night = themeMotion.night;
    lerpColor(node.color, KEY.day.color, KEY.night.color, night);
    node.intensity = MathUtils.lerp(KEY.day.intensity, KEY.night.intensity, night);
  });

  return (
    <directionalLight
      ref={light}
      castShadow
      // Caja ajustada al cuarto (unos 9 × 9 × 5): más resolución por unidad,
      // sombras más definidas.
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.02}
      shadow-camera-near={1}
      shadow-camera-far={40}
      shadow-camera-left={-7.5}
      shadow-camera-right={7.5}
      shadow-camera-top={7.5}
      shadow-camera-bottom={-7.5}
    />
  );
}

/* -------------------------------------------------------------------------- */
/*  Relleno: cielo, ambiente y contraluz                                       */
/* -------------------------------------------------------------------------- */

const FILL = {
  day: {
    sky: new Color("#fff3e0"),
    ground: new Color("#c98a5a"),
    hemisphere: 0.8,
    ambient: new Color("#ffe9cf"),
    ambientIntensity: 0.4,
    rim: 0.6,
    environment: 0.55,
  },
  night: {
    sky: new Color("#6d7cb0"),
    ground: new Color("#3b2a1f"),
    hemisphere: 0.38,
    ambient: new Color("#8a93c4"),
    ambientIntensity: 0.16,
    rim: 0.4,
    environment: 0.18,
  },
};

/** Luz suave de todos lados. Fuera del TiltRig: el cuarto se inclina bajo ellas. */
export function FillLights() {
  const hemisphere = useRef<HemisphereLight>(null);
  const ambient = useRef<AmbientLight>(null);
  const rim = useRef<DirectionalLight>(null);

  useFrame((state) => {
    const night = themeMotion.night;
    const { day, night: dark } = FILL;
    if (hemisphere.current) {
      lerpColor(hemisphere.current.color, day.sky, dark.sky, night);
      lerpColor(hemisphere.current.groundColor, day.ground, dark.ground, night);
      hemisphere.current.intensity = MathUtils.lerp(day.hemisphere, dark.hemisphere, night);
    }
    if (ambient.current) {
      lerpColor(ambient.current.color, day.ambient, dark.ambient, night);
      ambient.current.intensity = MathUtils.lerp(day.ambientIntensity, dark.ambientIntensity, night);
    }
    if (rim.current) rim.current.intensity = MathUtils.lerp(day.rim, dark.rim, night);
    // Reflejos del entorno (Environment de Room): de noche casi no hay.
    state.scene.environmentIntensity = MathUtils.lerp(day.environment, dark.environment, night);
  });

  return (
    <>
      <hemisphereLight ref={hemisphere} />
      <ambientLight ref={ambient} />
      {/* Contraluz fría para despegar los objetos de las paredes. */}
      <directionalLight ref={rim} position={[-7, 4.5, -6]} color="#bcd4ff" />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*  Lámpara del escritorio                                                     */
/* -------------------------------------------------------------------------- */

/** Justo debajo de la lamparita (Lamp_Bulb en room.glb). */
const LAMP_POSITION = new Vector3(-1.2, 2.5, -3.3);
const LAMP_INTENSITY = 5;

/** Se prende de noche. Va dentro del TiltRig: se mueve con el escritorio. */
export function DeskLamp() {
  const light = useRef<PointLight>(null);

  useFrame(() => {
    const node = light.current;
    if (!node) return;
    // Se prende cuando la noche ya avanzó un poco, no a la par del atardecer.
    const on = MathUtils.smoothstep(themeMotion.night, 0.35, 1);
    node.intensity = on * LAMP_INTENSITY;
    node.visible = on > 0.001;
  });

  return <pointLight ref={light} position={LAMP_POSITION} color="#ffb766" distance={7} decay={1.3} />;
}

/* -------------------------------------------------------------------------- */
/*  Luz de la ventana                                                          */
/* -------------------------------------------------------------------------- */

/**
 * La ventana del cuarto (Window_Sky en room.glb) está pintada sobre la pared
 * azul, no es un hueco. La luz igual viene "de afuera": el spot está lejos,
 * en la dirección del sol, y su sombra empieza recién pasando la pared (near),
 * así que la pared no la tapa. Desde lejos los rayos llegan casi paralelos,
 * como los del sol, y la forma de la ventana (con su cruz) cae donde caerían
 * los rayos de verdad: sobre el escritorio con el sol alto, en el piso con el
 * sol más bajo. Si se mueve la ventana en Blender, actualizar estos números.
 */
const WINDOW = {
  /** Centro del vidrio, sobre el plano de la pared. */
  center: new Vector3(0.405, 3.85, -4.2),
  width: 1.65,
  height: 1.36,
};
/** Hacia adentro del cuarto desde la pared de la ventana. */
const WINDOW_NORMAL = new Vector3(0, 0, 1);
/**
 * Cuánto tiene que estar el sol del lado de afuera de la pared para que entre
 * luz (componente de `sunDirection` hacia afuera). Entre los dos valores, la
 * luz aparece de a poco: con el sol rasante a la pared casi no entra.
 */
const WINDOW_LIGHT_FROM = 0.04;
const WINDOW_LIGHT_FULL = 0.24;
/** Qué tan lejos, en la dirección del sol, está la fuente del spot. */
const SUN_DISTANCE = 7;
/** Ángulo del cono: desde SUN_DISTANCE, apenas más que lo que ocupa la ventana. */
const WINDOW_ANGLE = 0.2;
/** Cuánto se abre el haz visible: rayos casi paralelos. */
const BEAM_SPREAD = 0.06;
const WINDOW_LIGHT = {
  day: { color: new Color("#ffd9a3"), intensity: 16, beam: new Color(1, 0.86, 0.66) },
  // Luz de luna: fría y más tenue.
  night: { color: new Color("#a3bcff"), intensity: 9, beam: new Color(0.6, 0.72, 1) },
};

/**
 * Silueta de la ventana para proyectar con la luz: cuatro paños claros
 * separados por una cruz, con bordes suaves. Más ancha que alta, como la ventana.
 */
function createWindowCookie() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);

  const w = size * 0.74;
  const h = w * (WINDOW.height / WINDOW.width);
  const x = (size - w) / 2;
  const y = (size - h) / 2;
  const bar = size * 0.035;

  ctx.filter = "blur(5px)";
  ctx.fillStyle = "#fff";
  const paneW = (w - bar) / 2;
  const paneH = (h - bar) / 2;
  ctx.fillRect(x, y, paneW, paneH);
  ctx.fillRect(x + paneW + bar, y, paneW, paneH);
  ctx.fillRect(x, y + paneH + bar, paneW, paneH);
  ctx.fillRect(x + paneW + bar, y + paneH + bar, paneW, paneH);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const BEAM_VERTEX = /* glsl */ `
attribute float along;
attribute float across;
varying float vAlong;
varying float vAcross;

void main() {
  vAlong = along;
  vAcross = across;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BEAM_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying float vAlong;
varying float vAcross;

void main() {
  // Clamp: la interpolación puede pasarse apenas de 1 en el borde, y pow() de
  // un negativo da NaN, que el blur del postproceso desparrama en un manchón negro.
  float along = clamp(vAlong, 0.0, 1.0);
  float across = clamp(abs(vAcross), 0.0, 1.0);
  // Más denso cerca de la ventana, se disuelve antes de llegar al piso.
  float fade = pow(1.0 - along, 1.4) * smoothstep(0.0, 0.08, along);
  // Bordes de cada cara suaves: el haz no tiene aristas.
  float edge = 1.0 - across * across;
  // Un respiro muy lento, como polvo que pasa por la luz.
  float breathe = 0.88 + 0.12 * sin(uTime * 0.7 + along * 3.0);
  gl_FragColor = vec4(uColor * uOpacity * fade * edge * breathe, 1.0);
}
`;

/** Las cuatro esquinas de la ventana, en orden, para recorrer las caras del haz. */
const RING: [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const corner = new Vector3();

/**
 * Volumen del haz: un tronco de pirámide desde la ventana hacia donde cae la
 * luz, con cuatro caras. Cada vértice lleva qué tan lejos está de la ventana
 * (`along`) y de qué lado de su cara está (`across`), para desvanecer los
 * bordes. La dirección cambia con el sol: `aim` reescribe las posiciones.
 */
class BeamGeometry extends BufferGeometry {
  private readonly positions = new Float32Array(4 * 6 * 3);

  constructor() {
    super();
    const along: number[] = [];
    const across: number[] = [];
    for (let i = 0; i < 4; i++) {
      along.push(0, 0, 1, 0, 1, 1);
      across.push(-1, 1, 1, -1, 1, -1);
    }
    this.setAttribute("position", new BufferAttribute(this.positions, 3));
    this.setAttribute("along", new BufferAttribute(new Float32Array(along), 1));
    this.setAttribute("across", new BufferAttribute(new Float32Array(across), 1));
  }

  aim(dir: Vector3, length: number) {
    const halfW = WINDOW.width / 2;
    const halfH = WINDOW.height / 2;
    // El haz termina a un 80 % del camino: se desvanece antes de tocar el piso.
    const reach = length * 0.8;
    const grow = 1 + (reach * Math.tan(BEAM_SPREAD)) / halfW;

    let offset = 0;
    const write = (sx: number, sy: number, far: boolean) => {
      const scale = far ? grow : 1;
      // La ventana está sobre la pared del fondo: ancho en X, alto en Y.
      corner.set(
        WINDOW.center.x + sx * halfW * scale,
        WINDOW.center.y + sy * halfH * scale,
        WINDOW.center.z,
      );
      corner.addScaledVector(dir, far ? reach : 0);
      this.positions[offset++] = corner.x;
      this.positions[offset++] = corner.y;
      this.positions[offset++] = corner.z;
    };

    for (let i = 0; i < 4; i++) {
      const [ax, ay] = RING[i];
      const [bx, by] = RING[(i + 1) % 4];
      write(ax, ay, false);
      write(bx, by, false);
      write(bx, by, true);
      write(ax, ay, false);
      write(bx, by, true);
      write(ax, ay, true);
    }
    this.attributes.position.needsUpdate = true;
    this.computeBoundingSphere();
  }
}

class BeamMaterial extends ShaderMaterial {
  constructor() {
    super({
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      uniforms: {
        uColor: { value: new Color() },
        uOpacity: { value: 0.085 },
        uTime: { value: 0 },
      },
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    });
  }

  setTime(time: number) {
    this.uniforms.uTime.value = time;
  }

  setNight(night: number) {
    lerpColor(this.uniforms.uColor.value, WINDOW_LIGHT.day.beam, WINDOW_LIGHT.night.beam, night);
  }

  /** 0..1: cuánta luz entra por la ventana. */
  setStrength(strength: number) {
    this.uniforms.uOpacity.value = 0.085 * strength;
  }
}

const rayDir = new Vector3();

/**
 * Luz que entra por la ventana: un spot con la silueta de la ventana (cae
 * sobre el escritorio, el piso y lo que haya en el camino, con sombra) y un
 * haz tenue que se ve en el aire. Usa el mismo sol que la luz principal: sólo
 * entra cuando el sol está del lado de afuera de la pared de la ventana (ahí
 * las sombras caen alejándose de ella). Con el sol del lado abierto del
 * cuarto, la ventana queda a contraluz y no entra nada.
 * Va dentro del TiltRig: se inclina con el cuarto.
 */
export function WindowLight() {
  const spot = useRef<SpotLight>(null);
  const [target] = useState(() => new Object3D());
  const cookie = useMemo(() => createWindowCookie(), []);
  const [geometry] = useState(() => new BeamGeometry());
  const [material] = useState(() => new BeamMaterial());

  useFrame((state) => {
    const light = spot.current;
    if (!light) return;

    updateSunDirection(state);
    // Cuánto está el sol del lado de afuera de la pared de la ventana.
    const outside = -sunDirection.dot(WINDOW_NORMAL);
    const strength = MathUtils.smoothstep(outside, WINDOW_LIGHT_FROM, WINDOW_LIGHT_FULL);

    // Los rayos viajan del sol hacia adentro. Hasta el piso desde la ventana:
    // el haz visible se corta antes (lo que haya en el medio, como el
    // escritorio, recibe la luz igual: eso lo resuelve la sombra del spot).
    rayDir.copy(sunDirection).negate();
    const toFloor = WINDOW.center.y / Math.max(0.05, sunDirection.y);

    light.position.copy(WINDOW.center).addScaledVector(sunDirection, SUN_DISTANCE);
    light.target.position.copy(WINDOW.center).addScaledVector(rayDir, toFloor);
    light.target.updateMatrixWorld();
    geometry.aim(rayDir, Math.min(toFloor, 6));

    const night = themeMotion.night;
    lerpColor(light.color, WINDOW_LIGHT.day.color, WINDOW_LIGHT.night.color, night);
    // Intensidad 0 en vez de apagarla: prender y apagar una luz recompila los shaders.
    light.intensity = strength * MathUtils.lerp(WINDOW_LIGHT.day.intensity, WINDOW_LIGHT.night.intensity, night);
    material.setStrength(strength);
    material.setNight(night);
    material.setTime(motionPrefs.reduced ? 0 : state.clock.elapsedTime);
  });

  return (
    <>
      <spotLight
        ref={spot}
        distance={0}
        decay={0}
        angle={WINDOW_ANGLE}
        penumbra={0.15}
        map={cookie}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.02}
        // La sombra arranca pasando la pared: si no, la pared tapa toda la luz.
        // Con el sol alto, la pared alrededor del vidrio queda hasta ~0.7 más
        // lejos que el centro: el margen es para que no tape los paños de abajo.
        shadow-camera-near={SUN_DISTANCE + 1}
        shadow-camera-far={SUN_DISTANCE + 12}
        target={target}
      />
      {/* En la escena, dentro del mismo grupo que el spot: así sus coordenadas
          son las del cuarto y se inclina con él. */}
      <primitive object={target} />
      <mesh
        geometry={geometry}
        material={material}
        layers={MAIN_CAMERA_LAYER}
        renderOrder={10}
        frustumCulled={false}
        raycast={() => null}
      />
    </>
  );
}
