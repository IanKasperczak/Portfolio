"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer, useGLTF } from "@react-three/drei";
import { Box3, Color, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import { getRoomProjects, type Project } from "@/lib/projects";
import { useLocale } from "@/components/LocaleProvider";
import { motionPrefs, shadowCaster, themeMotion, Wobbler, type WobbleSettings } from "./interaction";
import Character from "./character/Character";
import { DeskLamp, FillLights, KeyLight, WindowLight } from "./Lights";
import { prepareModel } from "./prepareModel";
import ProjectObject from "./ProjectObject";
import TiltRig from "./TiltRig";

/**
 * Cuarto en miniatura: paredes, piso, escritorio y decoración vienen de un
 * único .glb estático. El piso queda en y = 0.
 */
const ROOM_MODEL = "/models/room.glb";

/**
 * Decoración que se tambalea. El cuarto viene exportado como un solo objeto,
 * pero three.js separa una malla por material, así que cada pieza se aísla por
 * el nombre de sus materiales (los de Blender). Si se renombran ahí, hay que
 * actualizarlos acá.
 */
const DECOR: { name: string; materials: string[]; settings: WobbleSettings }[] = [
  // Hojas sueltas sobre la maceta: oscilación lenta y larga.
  { name: "plant", materials: ["Leaf", "Leaf_Dark"], settings: { stiffness: 55, damping: 2.4, response: 0.07 } },
  { name: "lamp", materials: ["Lamp_Metal", "Lamp_Brass", "Lamp_Bulb"], settings: { stiffness: 120, damping: 4, response: 0.05 } },
  // Pesada y baja: apenas un temblor.
  { name: "mug", materials: ["Mug_Ceramic", "Coffee"], settings: { stiffness: 260, damping: 9, response: 0.03 } },
];

/**
 * Mete cada pieza de decoración en un pivote ubicado en su base, para poder
 * rotarla desde ahí. Modifica la escena del .glb (que useGLTF cachea), así que
 * guarda el resultado en ella y es idempotente.
 */
function createDecorWobblers(scene: Object3D): Wobbler[] {
  const cached = scene.userData.decorWobblers as Wobbler[] | undefined;
  if (cached) return cached;

  scene.updateMatrixWorld(true);
  const wobblers: Wobbler[] = [];

  for (const piece of DECOR) {
    const meshes: Mesh[] = [];
    scene.traverse((child) => {
      if (child instanceof Mesh && !Array.isArray(child.material) && piece.materials.includes(child.material.name)) {
        meshes.push(child);
      }
    });

    const parent = meshes[0]?.parent;
    if (!parent) {
      if (process.env.NODE_ENV !== "production") {
        console.warn(`[Room] No se encontraron los materiales de "${piece.name}" en ${ROOM_MODEL}.`);
      }
      continue;
    }

    const box = new Box3();
    for (const mesh of meshes) box.expandByObject(mesh);
    const center = box.getCenter(new Vector3());
    const base = new Vector3(center.x, box.min.y, center.z);

    const pivot = new Group();
    pivot.name = `wobble:${piece.name}`;
    pivot.position.copy(base);
    parent.add(pivot);
    pivot.updateMatrixWorld(true);
    // attach() conserva la posición en el mundo: la pieza queda donde estaba.
    for (const mesh of meshes) pivot.attach(mesh);

    wobblers.push(new Wobbler(pivot, base, piece.settings));
  }

  scene.userData.decorWobblers = wobblers;
  return wobblers;
}

/** Cielo de la ventana de noche: azul profundo, todavía con algo de brillo. */
const NIGHT_SKY = new Color("#0f1a3d");

/** El cielo pintado en la ventana (Window_Sky), que de noche se oscurece. */
class WindowSky {
  private material: MeshStandardMaterial | null = null;
  private readonly day = new Color();

  constructor(scene: Object3D) {
    scene.traverse((child) => {
      if (
        child instanceof Mesh &&
        child.material instanceof MeshStandardMaterial &&
        child.material.name === "Window_Sky"
      ) {
        this.material = child.material;
      }
    });
    // El color de día se guarda en la escena (que useGLTF cachea): si el
    // componente se vuelve a montar de noche, no toma el de noche como "día".
    if (this.material) {
      const userData = this.material.userData as { dayEmissive?: Color };
      userData.dayEmissive ??= this.material.emissive.clone();
      this.day.copy(userData.dayEmissive);
    }
  }

  update(night: number) {
    this.material?.emissive.lerpColors(this.day, NIGHT_SKY, night);
  }
}

/**
 * Sombra de contacto: sólo el oscurecimiento justo donde los objetos tocan el
 * piso. Se proyecta siempre desde arriba, así que si se la deja larga y difusa
 * contradice a la sombra real de la luz principal.
 */
function FloorShadow() {
  // El EffectComposer apaga el borrado automático del renderer, y ContactShadows
  // cuenta con él: sin esto dibuja sobre los cuadros anteriores y el personaje
  // deja un rastro de sombras viejas por donde pasó. Prioridad -1: antes que ella.
  useFrame((state) => {
    state.gl.autoClear = true;
  }, -1);

  return (
    <ContactShadows
      position={[0, 0.05, 0]}
      scale={9}
      // Es difusa: con más resolución se ve igual y cuesta cuatro veces más.
      resolution={512}
      blur={1.2}
      far={0.7}
      opacity={0.32}
      color="#6d3f1e"
    />
  );
}

type RoomProps = {
  onSelectProject: (project: Project) => void;
  onHoverProject?: (project: Project | null) => void;
};

export default function Room({ onSelectProject, onHoverProject }: RoomProps) {
  const { scene } = useGLTF(ROOM_MODEL);
  // R3F pasa el contexto de React al canvas: el idioma llega igual que afuera.
  const roomProjects = getRoomProjects(useLocale());

  const room = useMemo(() => prepareModel(scene), [scene]);

  const [decor] = useState(() => createDecorWobblers(scene));
  const [sky] = useState(() => new WindowSky(scene));

  const caster = useRef<Group>(null);
  useEffect(() => {
    shadowCaster.object = caster.current;
    return () => {
      shadowCaster.object = null;
    };
  }, []);

  useFrame((_, delta) => {
    sky.update(themeMotion.night);
    for (const wobbler of decor) {
      if (motionPrefs.reduced) wobbler.reset();
      else wobbler.update(delta);
    }
  });

  return (
    <group>
      {/* Entorno generado en el momento (sin HDR externo): le da algo que
          reflejar a los metales (notebook, lámpara, robot) y un brillo suave
          al plástico y la cerámica. */}
      {/* La intensidad la maneja FillLights (baja de noche). */}
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={1.4} color="#fff1dc" position={[0, 8, 0]} scale={[14, 14, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#ffe0bd" position={[9, 4, 7]} scale={[8, 5, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#c9dcff" position={[-8, 3, -6]} scale={[6, 4, 1]} />
      </Environment>

      {/* Las luces quedan fuera del TiltRig: el cuarto se inclina bajo ellas. */}
      <FillLights />
      {/* Luz principal: sigue al "sol" del mouse y arma las sombras del cuarto. */}
      <KeyLight />

      <TiltRig>
        {/* Este grupo es la silueta que proyecta sombra sobre el fondo. */}
        <group ref={caster}>
          <primitive object={room} />

          {roomProjects.map((project) => (
            <ProjectObject
              key={project.id}
              project={project}
              onSelect={onSelectProject}
              onHoverChange={onHoverProject}
            />
          ))}
        </group>

        {/* Fuera de la silueta de arriba: el cuarto ya lo tapa entero. */}
        <Character />

        <FloorShadow />

        <WindowLight />
        <DeskLamp />
      </TiltRig>
    </group>
  );
}

useGLTF.preload(ROOM_MODEL);
