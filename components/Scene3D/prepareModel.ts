import { DoubleSide, FrontSide, Mesh, MeshStandardMaterial, type Object3D } from "three";

/**
 * Deja un .glb listo para el cuarto: proyecta y recibe sombra, y dibuja sólo
 * las caras de adelante. Blender exporta todo como "doble cara", y eso hace
 * que la placa de video pinte también el lado de atrás de cada objeto, que
 * nunca se ve porque las piezas son cerradas. Las sombras siguen usando las
 * dos caras: así quedan iguales. Es idempotente (useGLTF cachea la escena).
 *
 * Si se agrega en Blender una pieza abierta (una hoja, una tela sin espesor),
 * su lado de atrás no se va a ver: hay que darle espesor.
 */
export function prepareModel(scene: Object3D): Object3D {
  scene.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;
    if (child.material instanceof MeshStandardMaterial) {
      child.material.side = FrontSide;
      child.material.shadowSide = DoubleSide;
    }
  });
  return scene;
}
