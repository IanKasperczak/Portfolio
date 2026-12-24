"use client";

import { useEffect, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { attention, motionPrefs } from "../interaction";
import { Actor } from "./actor";

/** Ian en miniatura, dando vueltas por el cuarto. Toda la lógica está en Actor. */
export default function Character() {
  const [actor] = useState(() => new Actor());

  useEffect(() => () => actor.dispose(), [actor]);

  useFrame(({ camera, gl }, delta) => {
    if (motionPrefs.reduced) actor.freeze();
    else actor.update(delta, camera);

    // Un solo dueño del cursor, para los proyectos y para él. Va en el canvas:
    // el texto y los botones de encima siguen con el suyo.
    const cursor = attention.project || actor.hovered ? "pointer" : "";
    if (gl.domElement.style.cursor !== cursor) gl.domElement.style.cursor = cursor;
  });

  return <primitive object={actor.figure.root} dispose={null} />;
}
