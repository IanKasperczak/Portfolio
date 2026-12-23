"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { KawaseBlurPass, KernelSize } from "postprocessing";
import {
  Color,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Texture,
  type WebGLRenderer,
} from "three";
import { MAIN_CAMERA_LAYER, motionPrefs, pointer, shadowCaster, sun, themeMotion, viewLayout } from "./interaction";

/**
 * Fondo detrás del cuarto: un papel crema, más claro detrás del cuarto, sobre
 * el que el cuarto proyecta una sombra larga. La luz sigue al mouse como si
 * fuera el sol, así que al moverlo la sombra gira hacia el lado contrario.
 *
 * Es deliberadamente tenue: no compite con el texto ni con el cuarto.
 */


/** Sin mover el mouse este tiempo, la luz pasa a moverse sola. */
const IDLE_AFTER_MS = 3000;
/**
 * Recorrido del sol sin mouse (y en pantallas táctiles): una vuelta lenta
 * alrededor del cuarto, en unidades de pantalla. Arranca abajo a la
 * izquierda (de frente: el cuarto bien iluminado), pasa por la derecha y
 * llega detrás de la ventana, donde entra la luz. Una vuelta ≈ 55 s.
 */
const IDLE_RADIUS_X = 0.55;
const IDLE_RADIUS_Y = 0.42;
const IDLE_START = -2.36;
const IDLE_SPEED = -0.115;
/** Qué tan rápido la luz alcanza al mouse (1/s). Lento: se siente como el sol. */
const LIGHT_FOLLOW = 1.6;
/** La sombra del cuarto se calcula a esta fracción del canvas: es difusa, no se nota. */
const MASK_SCALE = 0.25;

const VERTEX = /* glsl */ `
varying vec2 vUv;

// Clip-space detrás de todo: ignora la cámara y cubre el canvas.
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;

/**
 * Sombra del cuarto (0..1). Es la parte cara del fondo, 32 lecturas por píxel,
 * así que se hace una sola vez a baja resolución (ver RoomShadow).
 */
const SHADOW_FRAGMENT = /* glsl */ `
uniform sampler2D uMask;
uniform vec2 uShadowReach;
varying vec2 vUv;

const int SHADOW_SAMPLES = 32;

void main() {
  // Desde cada punto se mira hacia la luz; si en el camino está el cuarto, el
  // punto queda en sombra. Más lejos del cuarto, más tenue.
  // Pasos fijos (sin ruido por píxel, que granulaba el borde): la máscara
  // desenfocada es más ancha que un paso, así que no se ven escalones.
  float shadow = 0.0;
  for (int i = 0; i < SHADOW_SAMPLES; i++) {
    float t = (float(i) + 0.5) / float(SHADOW_SAMPLES);
    // La máscara viene desenfocada: el borde se reafirma un poco para que la
    // sombra tenga cuerpo pegada al cuarto y se disuelva recién a lo lejos.
    float occluder = smoothstep(0.0, 0.55, texture2D(uMask, vUv - uShadowReach * t).r);
    shadow = max(shadow, occluder * (1.0 - t * 0.85));
  }
  gl_FragColor = vec4(vec3(shadow), 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uShadow;
uniform vec3 uBaseCenter;
uniform vec3 uBaseEdge;
uniform vec3 uShadowTint;
uniform vec2 uCenter;
uniform float uAspect;
uniform float uShadowStrength;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  float dist = length((vUv - uCenter) * vec2(uAspect, 1.0));
  vec3 color = mix(uBaseCenter, uBaseEdge, smoothstep(0.1, 1.15, dist));

  float shadow = texture2D(uShadow, vUv).r;
  color = mix(color, color * uShadowTint, shadow * uShadowStrength);

  // Dithering: sin esto el degradé del fondo muestra bandas.
  color += (hash(gl_FragCoord.xy) - 0.5) * (1.5 / 255.0);
  gl_FragColor = vec4(color, 1.0);
}
`;

/**
 * Sombra del cuarto sobre el fondo: dibuja su silueta blanca vista desde la
 * cámara, la desenfoca y la "estira" en dirección contraria a la luz. Todo a
 * baja resolución; el fondo sólo lee el resultado.
 */
class RoomShadow {
  private readonly target = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly blurred = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly blur = new KawaseBlurPass({ kernelSize: KernelSize.LARGE, resolutionScale: 1 });
  private readonly material = new MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
  private readonly result = new WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly stretch = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: SHADOW_FRAGMENT,
    uniforms: { uMask: { value: this.blurred.texture }, uShadowReach: { value: new Vector2() } },
    depthTest: false,
    depthWrite: false,
  });
  private readonly quad = new Mesh(new PlaneGeometry(2, 2), this.stretch);
  private readonly swapped = new Map<Mesh, Material | Material[]>();
  private readonly clearColor = new Color();

  constructor() {
    this.quad.frustumCulled = false;
  }

  get texture() {
    return this.result.texture;
  }

  /** Hasta dónde llega la sombra (vector en UV). */
  setReach(u: number, v: number) {
    this.stretch.uniforms.uShadowReach.value.set(u, v);
  }

  setSize(width: number, height: number) {
    const w = Math.max(1, Math.round(width * MASK_SCALE));
    const h = Math.max(1, Math.round(height * MASK_SCALE));
    this.target.setSize(w, h);
    this.blurred.setSize(w, h);
    this.result.setSize(w, h);
    this.blur.setSize(w, h);
  }

  render(renderer: WebGLRenderer, camera: Camera) {
    const previousTarget = renderer.getRenderTarget();
    const previousAlpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearColor);

    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);

    const caster = shadowCaster.object;
    if (caster) {
      caster.traverse((child) => {
        if (child instanceof Mesh) {
          this.swapped.set(child, child.material);
          child.material = this.material;
        }
      });
      // Sólo la geometría real (capa 0): ni el haz de la ventana ni los
      // marcadores de los proyectos tienen que proyectar sombra.
      const layers = camera.layers.mask;
      camera.layers.set(0);
      renderer.render(caster, camera);
      camera.layers.mask = layers;
      for (const [mesh, material] of this.swapped) mesh.material = material;
      this.swapped.clear();
    }

    this.blur.render(renderer, this.target, this.blurred);
    renderer.setRenderTarget(this.result);
    renderer.render(this.quad, camera);

    renderer.setClearColor(this.clearColor, previousAlpha);
    renderer.setRenderTarget(previousTarget);
  }

  dispose() {
    this.target.dispose();
    this.blurred.dispose();
    this.result.dispose();
    this.stretch.dispose();
    this.quad.geometry.dispose();
    this.blur.dispose();
    this.material.dispose();
  }
}

/** Colores del fondo de día (papel crema) y de noche (madera oscura, mismo tono cálido). */
const PALETTE = {
  day: { center: new Color("#faf1e4"), edge: new Color("#e6cfb1"), shadow: new Color("#b98a64") },
  night: { center: new Color("#2e2119"), edge: new Color("#150e0a"), shadow: new Color("#4a3a30") },
};

class BackdropMaterial extends ShaderMaterial {
  constructor() {
    super({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uShadow: { value: null },
        uBaseCenter: { value: new Color("#faf1e4") },
        uBaseEdge: { value: new Color("#e6cfb1") },
        // Sombra cálida, nunca gris: el fondo es papel crema.
        uShadowTint: { value: new Color("#b98a64") },
        uCenter: { value: new Vector2(0.5, 0.5) },
        uAspect: { value: 1 },
        uShadowStrength: { value: 0 },
      },
      depthWrite: false,
    });
  }

  get aspect(): number {
    return this.uniforms.uAspect.value;
  }

  setAspect(value: number) {
    this.uniforms.uAspect.value = value;
  }

  /** Centro del cuarto en pantalla (UV): ahí el fondo es más claro. */
  setCenter(u: number, v: number) {
    this.uniforms.uCenter.value.set(u, v);
  }

  /** Sombra del cuarto y qué tan oscura es (0..1). */
  setShadow(texture: Texture, strength: number) {
    this.uniforms.uShadow.value = texture;
    this.uniforms.uShadowStrength.value = strength;
  }

  /** 0 = día, 1 = noche. Interpola los colores (la transición entre temas es gradual). */
  setNight(night: number) {
    this.uniforms.uBaseCenter.value.lerpColors(PALETTE.day.center, PALETTE.night.center, night);
    this.uniforms.uBaseEdge.value.lerpColors(PALETTE.day.edge, PALETTE.night.edge, night);
    this.uniforms.uShadowTint.value.lerpColors(PALETTE.day.shadow, PALETTE.night.shadow, night);
  }
}

export default function Backdrop() {
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);

  const [roomShadow] = useState(() => new RoomShadow());
  const [material] = useState(() => new BackdropMaterial());
  const light = useRef({ placed: false });

  useEffect(() => {
    roomShadow.setSize(width, height);
    material.setAspect(width / Math.max(1, height));
  }, [roomShadow, material, width, height]);

  useEffect(
    () => () => {
      roomShadow.dispose();
      material.dispose();
    },
    [roomShadow, material],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 1 / 30);
    const time = state.clock.elapsedTime;
    const idle = !pointer.fine || performance.now() - pointer.lastMove > IDLE_AFTER_MS;

    // Con el mouse, la luz lo sigue. Sin él, da vueltas despacio alrededor
    // del cuarto, como el sol en el día.
    let targetU: number;
    let targetV: number;
    if (motionPrefs.reduced || idle) {
      // Con movimiento reducido, quieto en el punto de partida.
      const angle = IDLE_START + (motionPrefs.reduced ? 0 : time * IDLE_SPEED);
      targetU = viewLayout.cx + (IDLE_RADIUS_X * Math.sin(angle)) / material.aspect;
      targetV = viewLayout.cy + IDLE_RADIUS_Y * Math.cos(angle);
    } else {
      targetU = pointer.u;
      targetV = pointer.v;
    }
    if (!light.current.placed || motionPrefs.reduced) {
      sun.u = targetU;
      sun.v = targetV;
      light.current.placed = true;
    } else {
      sun.u = MathUtils.damp(sun.u, targetU, LIGHT_FOLLOW, dt);
      sun.v = MathUtils.damp(sun.v, targetV, LIGHT_FOLLOW, dt);
    }

    // La sombra va del cuarto hacia el lado opuesto a la luz. Cuanto más
    // lejos está la luz, más rasante, y más larga la sombra.
    const aspect = material.aspect;
    const dx = (viewLayout.cx - sun.u) * aspect;
    const dy = viewLayout.cy - sun.v;
    const distance = Math.hypot(dx, dy);
    const reach = MathUtils.clamp(0.14 + distance * 0.45, 0.14, 0.5);
    // Con la luz justo encima del cuarto no hay dirección: la sombra se apaga.
    const strength = 0.8 * MathUtils.smoothstep(distance, 0.04, 0.3);
    const ux = distance > 1e-4 ? dx / distance : 0;
    const uy = distance > 1e-4 ? dy / distance : 0;
    roomShadow.setReach((ux * reach) / aspect, uy * reach);
    roomShadow.render(state.gl, state.camera);
    material.setShadow(roomShadow.texture, strength);

    material.setCenter(viewLayout.cx, viewLayout.cy);
    material.setNight(themeMotion.night);
  });

  // Se dibuja después de todo lo opaco y a la máxima profundidad: así la placa
  // no pinta la parte del fondo que el cuarto tapa.
  return (
    <mesh layers={MAIN_CAMERA_LAYER} renderOrder={1000} frustumCulled={false} material={material}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}
