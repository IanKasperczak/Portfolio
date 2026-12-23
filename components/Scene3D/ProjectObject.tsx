"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Billboard, useGLTF } from "@react-three/drei";
import { MathUtils, Mesh, Vector3, type Group, type MeshBasicMaterial } from "three";
import { ROOM_MODELS, type Project, type RoomProject } from "@/lib/projects";
import { DEFAULT_WOBBLE, MAIN_CAMERA_LAYER, motionPrefs, nudges, Wobbler } from "./interaction";

const HOVER_SCALE = 1.08;
const HOVER_LIFT = 0.18;
/** Qué tan rápido convergen scale / lift al valor objetivo. El brillo del
 *  hover lo dibuja el post-processing alrededor de la silueta. */
const DAMP = 9;
/** Empujón (rad/s) al entrar el cursor: confirma que el objeto se puede tocar. */
const HOVER_KICK = 1.4;

/** Altura del marcador por encima del objeto. */
const MARKER_GAP = 0.5;

type ProjectObjectProps = {
  project: RoomProject;
  onSelect: (project: Project) => void;
  onHoverChange?: (project: Project | null) => void;
};

/**
 * Marcador flotante sobre cada proyecto: un punto del color del proyecto con
 * un anillo que late, para que se lea de un vistazo qué objetos se pueden
 * tocar (en el celular no hay hover que lo delate). Se esconde mientras el
 * objeto está resaltado: ahí ya lo marca el brillo.
 */
function ProjectMarker({ project, hidden, phase }: { project: RoomProject; hidden: boolean; phase: number }) {
  const group = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const dotMaterial = useRef<MeshBasicMaterial>(null);
  const ringMaterial = useRef<MeshBasicMaterial>(null);
  const shown = useRef(1);
  const base = project.room.position[1] + project.room.size[1] + MARKER_GAP;

  useFrame((state, delta) => {
    const node = group.current;
    if (!node || !ring.current || !dotMaterial.current || !ringMaterial.current) return;

    shown.current = MathUtils.damp(shown.current, hidden ? 0 : 1, 10, delta);
    node.visible = shown.current > 0.01;

    const t = state.clock.elapsedTime + phase;
    const still = motionPrefs.reduced;
    node.position.y = base + (still ? 0 : Math.sin(t * 1.6) * 0.06);

    // Anillo que se agranda y se apaga, una vez cada ~2 s.
    const pulse = still ? 0.35 : (t * 0.45) % 1;
    ring.current.scale.setScalar(1 + pulse * 1.3);
    ringMaterial.current.opacity = (1 - pulse) * 0.7 * shown.current;
    dotMaterial.current.opacity = shown.current;
  });

  return (
    <group ref={group} position={[project.room.position[0], base, project.room.position[2]]}>
      <Billboard>
        <mesh layers={MAIN_CAMERA_LAYER} renderOrder={20} raycast={() => null}>
          <circleGeometry args={[0.13, 32]} />
          <meshBasicMaterial ref={dotMaterial} color={project.accent} toneMapped={false} transparent depthWrite={false} />
        </mesh>
        <mesh layers={MAIN_CAMERA_LAYER} renderOrder={20} raycast={() => null}>
          <circleGeometry args={[0.055, 24]} />
          <meshBasicMaterial color="#fffaf2" toneMapped={false} transparent depthWrite={false} />
        </mesh>
        <mesh ref={ring} layers={MAIN_CAMERA_LAYER} renderOrder={20} raycast={() => null}>
          <ringGeometry args={[0.16, 0.2, 48]} />
          <meshBasicMaterial ref={ringMaterial} color={project.accent} toneMapped={false} transparent depthWrite={false} />
        </mesh>
      </Billboard>
    </group>
  );
}

export default function ProjectObject({ project, onSelect, onHoverChange }: ProjectObjectProps) {
  const group = useRef<Group>(null);
  const wobbler = useRef<Wobbler | null>(null);
  const [hovered, setHovered] = useState(false);
  const { scene } = useGLTF(project.room.model);
  const { position, wobble } = project.room;

  const model = useMemo(() => {
    scene.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
    });
    return scene;
  }, [scene]);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  useFrame((_, delta) => {
    const node = group.current;
    if (!node) return;

    const scale = MathUtils.damp(node.scale.x, hovered ? HOVER_SCALE : 1, DAMP, delta);
    node.scale.setScalar(scale);

    node.position.y = MathUtils.damp(
      node.position.y,
      position[1] + (hovered ? HOVER_LIFT : 0),
      DAMP,
      delta,
    );

    // El origen del modelo está en su base: rotar el grupo lo inclina desde el apoyo.
    wobbler.current ??= new Wobbler(node, new Vector3(...position), wobble ?? DEFAULT_WOBBLE);
    const nudge = nudges.get(project.id);
    if (nudge !== undefined) {
      wobbler.current.kick(nudge);
      nudges.delete(project.id);
    }
    if (motionPrefs.reduced) wobbler.current.reset();
    else wobbler.current.update(delta);
  });

  const setHoverState = (value: boolean) => {
    setHovered(value);
    onHoverChange?.(value ? project : null);
  };

  const handleOver = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (!hovered && !motionPrefs.reduced) wobbler.current?.kick(HOVER_KICK);
    setHoverState(true);
  };

  const handleOut = () => setHoverState(false);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect(project);
  };

  return (
    <>
      <group
        ref={group}
        // El post-processing busca el objeto resaltado por este nombre.
        name={project.id}
        position={position}
        onPointerOver={handleOver}
        onPointerOut={handleOut}
        onClick={handleClick}
      >
        <primitive object={model} />
      </group>
      {/* Fuera del grupo con nombre: el brillo del hover no tiene que rodear al marcador. */}
      <ProjectMarker project={project} hidden={hovered} phase={position[0] * 1.7} />
    </>
  );
}

for (const model of ROOM_MODELS) {
  useGLTF.preload(model);
}
