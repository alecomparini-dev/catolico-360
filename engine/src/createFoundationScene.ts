import {
  Color,
  IcosahedronGeometry,
  Mesh,
  MeshNormalMaterial,
  Scene,
} from 'three';
import { ResourceScope } from './ResourceScope';

export interface FoundationScene {
  scene: Scene;
  marker: Mesh;
}

export function createFoundationScene(resources: ResourceScope): FoundationScene {
  const scene = new Scene();
  scene.background = new Color(0x071421);

  const geometry = resources.track(new IcosahedronGeometry(1.15, 1));
  const material = resources.track(new MeshNormalMaterial({ flatShading: true }));
  const marker = new Mesh(geometry, material);
  scene.add(marker);

  return { scene, marker };
}
