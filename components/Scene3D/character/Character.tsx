"use client";

import { useEffect, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { motionPrefs } from "../interaction";
import { Actor } from "./actor";

/** Ian en miniatura, dando vueltas por el cuarto. Toda la lógica está en Actor. */
export default function Character() {
  const [actor] = useState(() => new Actor());

  useEffect(() => () => actor.dispose(), [actor]);

  useFrame((_, delta) => {
    if (motionPrefs.reduced) actor.freeze();
    else actor.update(delta);
  });

  return <primitive object={actor.figure.root} dispose={null} />;
}
