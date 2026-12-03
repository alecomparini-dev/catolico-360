import {
  CanvasTexture,
  CapsuleGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from 'three';
import { ResourceScope } from './ResourceScope.ts';

export interface AvatarPoseInput {
  x: number;
  z: number;
  headingDeg: number;
  walkWeight: number;
  stridePhase: number;
  idleTime: number;
  lookYaw?: number;
  lookPitch?: number;
}

function createContactShadowTexture(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const gradient = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  gradient.addColorStop(0, 'rgba(10, 12, 16, 0.48)');
  gradient.addColorStop(0.55, 'rgba(10, 12, 16, 0.20)');
  gradient.addColorStop(1, 'rgba(10, 12, 16, 0.0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Avatar 3D em terceira pessoa (~1,56 m de altura) posicionado no centro (0, 0, 0) da órbita da câmera,
 * com frente, perfil e costas modelados para rotação em 360°, sombra no piso y = 0 e animações de Idle e Walk.
 */
export class Avatar {
  readonly scene = new Scene();
  private readonly resources = new ResourceScope();
  private readonly root = new Group();
  private readonly shadowMesh: Mesh;
  private readonly pelvis = new Group();
  private readonly torso = new Group();
  private readonly headGroup = new Group();
  private readonly leftHip = new Group();
  private readonly rightHip = new Group();
  private readonly leftKnee = new Group();
  private readonly rightKnee = new Group();
  private readonly leftShoulder = new Group();
  private readonly rightShoulder = new Group();
  private readonly leftElbow = new Group();
  private readonly rightElbow = new Group();
  private visible = true;
  private disposed = false;

  constructor() {
    const hemiLight = new HemisphereLight(0xfff4e2, 0x7c6552, 1.32);
    const keyLight = new DirectionalLight(0xfff8eb, 1.08);
    keyLight.position.set(1.8, 4.6, 2.2);
    const fillLight = new DirectionalLight(0xf3ece2, 0.82);
    fillLight.position.set(-1.8, 3.6, -2.4);
    this.scene.add(hemiLight, keyLight, fillLight);

    const jacketMat = this.resources.track(new MeshStandardMaterial({
      color: 0x2b3b4c,
      roughness: 0.76,
      metalness: 0.05,
    }));
    const jacketTrimMat = this.resources.track(new MeshStandardMaterial({
      color: 0x22303e,
      roughness: 0.80,
      metalness: 0.04,
    }));
    const collarMat = this.resources.track(new MeshStandardMaterial({
      color: 0xdfd2bc,
      roughness: 0.82,
      metalness: 0.02,
    }));
    const trouserMat = this.resources.track(new MeshStandardMaterial({
      color: 0x54483d,
      roughness: 0.85,
      metalness: 0.02,
    }));
    const skinMat = this.resources.track(new MeshStandardMaterial({
      color: 0xdfb697,
      roughness: 0.72,
      metalness: 0.01,
    }));
    const hairMat = this.resources.track(new MeshStandardMaterial({
      color: 0x281b14,
      roughness: 0.84,
      metalness: 0.03,
    }));
    const eyeMat = this.resources.track(new MeshStandardMaterial({
      color: 0x1f1815,
      roughness: 0.38,
      metalness: 0.04,
    }));
    const shoeMat = this.resources.track(new MeshStandardMaterial({
      color: 0x221a15,
      roughness: 0.65,
      metalness: 0.08,
    }));

    const shadowTexture = createContactShadowTexture();
    if (shadowTexture) this.resources.track(shadowTexture);
    const shadowMat = this.resources.track(new MeshBasicMaterial({
      map: shadowTexture,
      color: shadowTexture ? 0xffffff : 0x0a0c10,
      transparent: true,
      opacity: shadowTexture ? 1 : 0.28,
      depthWrite: false,
    }));
    const shadowGeo = this.resources.track(new PlaneGeometry(0.90, 0.90));
    this.shadowMesh = new Mesh(shadowGeo, shadowMat);
    this.shadowMesh.rotation.x = -Math.PI / 2;
    this.shadowMesh.position.y = 0.003;
    this.root.add(this.shadowMesh);

    this.pelvis.position.y = 0.82;
    this.root.add(this.pelvis);

    // Pernas articuladas (quadril + joelho + calçado).
    const thighGeo = this.resources.track(new CapsuleGeometry(0.064, 0.26, 10, 16));
    const calfGeo = this.resources.track(new CapsuleGeometry(0.052, 0.26, 10, 16));
    const shoeGeo = this.resources.track(new CapsuleGeometry(0.056, 0.10, 10, 16));

    const buildLeg = (hipGroup: Group, kneeGroup: Group, offsetX: number): void => {
      hipGroup.position.set(offsetX, 0, 0);
      const thigh = new Mesh(thighGeo, trouserMat);
      thigh.position.y = -0.17;
      hipGroup.add(thigh);

      kneeGroup.position.y = -0.36;
      const calf = new Mesh(calfGeo, trouserMat);
      calf.position.y = -0.17;
      kneeGroup.add(calf);

      const shoe = new Mesh(shoeGeo, shoeMat);
      shoe.rotation.x = Math.PI / 2;
      shoe.position.set(0, -0.40, -0.036);
      kneeGroup.add(shoe);

      hipGroup.add(kneeGroup);
      this.pelvis.add(hipGroup);
    };

    buildLeg(this.leftHip, this.leftKnee, -0.102);
    buildLeg(this.rightHip, this.rightKnee, 0.102);

    // Tronco e casaco detalhados para câmera próxima nas costas/ombro.
    this.torso.position.y = 0.02;
    this.pelvis.add(this.torso);

    const torsoGeo = this.resources.track(new CapsuleGeometry(0.138, 0.28, 14, 24));
    const torsoMesh = new Mesh(torsoGeo, jacketMat);
    torsoMesh.position.y = 0.21;
    torsoMesh.scale.set(1.18, 1.0, 0.76);
    this.torso.add(torsoMesh);

    // Costura/pala superior das costas para dar leitura nítida da rotação dos ombros de perto.
    const yokeGeo = this.resources.track(new CapsuleGeometry(0.142, 0.09, 12, 20));
    const yokeMesh = new Mesh(yokeGeo, jacketTrimMat);
    yokeMesh.rotation.z = Math.PI / 2;
    yokeMesh.position.set(0, 0.34, 0.008);
    yokeMesh.scale.set(0.80, 1.05, 0.74);
    this.torso.add(yokeMesh);

    const hemGeo = this.resources.track(new CylinderGeometry(0.148, 0.156, 0.08, 20));
    const hemMesh = new Mesh(hemGeo, jacketTrimMat);
    hemMesh.position.y = 0.05;
    hemMesh.scale.set(1.10, 1.0, 0.76);
    this.torso.add(hemMesh);

    const collarGeo = this.resources.track(new TorusGeometry(0.092, 0.024, 12, 24));
    const collarMesh = new Mesh(collarGeo, collarMat);
    collarMesh.rotation.x = Math.PI / 2;
    collarMesh.scale.set(1.08, 0.90, 1.0);
    collarMesh.position.y = 0.415;
    this.torso.add(collarMesh);

    // Frente do casaco (camisa clara, lapelas e fecho central) para leitura nítida ao orbitar 180°.
    const shirtFrontGeo = this.resources.track(new CapsuleGeometry(0.036, 0.13, 8, 14));
    const shirtFront = new Mesh(shirtFrontGeo, collarMat);
    shirtFront.position.set(0, 0.325, -0.094);
    shirtFront.scale.set(1.08, 1.0, 0.36);
    this.torso.add(shirtFront);

    const placketGeo = this.resources.track(new CapsuleGeometry(0.013, 0.18, 6, 10));
    const placket = new Mesh(placketGeo, jacketTrimMat);
    placket.position.set(0, 0.155, -0.103);
    placket.scale.set(0.90, 1.0, 0.50);
    this.torso.add(placket);

    const lapelGeo = this.resources.track(new CapsuleGeometry(0.017, 0.14, 8, 12));
    for (const side of [-1, 1] as const) {
      const lapel = new Mesh(lapelGeo, jacketTrimMat);
      lapel.position.set(side * 0.043, 0.318, -0.096);
      lapel.rotation.z = side * 0.24;
      lapel.scale.set(1.0, 1.0, 0.48);
      this.torso.add(lapel);
    }

    // Braços articulados (ombro + cotovelo + mão).
    const upperArmGeo = this.resources.track(new CapsuleGeometry(0.046, 0.18, 10, 16));
    const forearmGeo = this.resources.track(new CapsuleGeometry(0.040, 0.17, 10, 16));
    const handGeo = this.resources.track(new SphereGeometry(0.040, 12, 12));

    const buildArm = (shoulderGroup: Group, elbowGroup: Group, side: -1 | 1): void => {
      shoulderGroup.position.set(side * 0.205, 0.38, 0);
      shoulderGroup.rotation.z = side * -0.055;

      const upperArm = new Mesh(upperArmGeo, jacketMat);
      upperArm.position.y = -0.12;
      shoulderGroup.add(upperArm);

      elbowGroup.position.y = -0.245;
      const forearm = new Mesh(forearmGeo, jacketMat);
      forearm.position.y = -0.11;
      elbowGroup.add(forearm);

      const hand = new Mesh(handGeo, skinMat);
      hand.position.y = -0.23;
      elbowGroup.add(hand);

      shoulderGroup.add(elbowGroup);
      this.torso.add(shoulderGroup);
    };

    buildArm(this.leftShoulder, this.leftElbow, -1);
    buildArm(this.rightShoulder, this.rightElbow, 1);

    // Pescoço, orelhas e cabelo em camadas vistos de perto por trás/acima.
    this.headGroup.position.y = 0.445;
    this.torso.add(this.headGroup);

    const neckGeo = this.resources.track(new CylinderGeometry(0.048, 0.054, 0.085, 16));
    const neckMesh = new Mesh(neckGeo, skinMat);
    neckMesh.position.y = 0.032;
    this.headGroup.add(neckMesh);

    const headGeo = this.resources.track(new SphereGeometry(0.106, 24, 20));
    const headMesh = new Mesh(headGeo, skinMat);
    headMesh.position.y = 0.142;
    headMesh.scale.set(0.92, 1.05, 0.98);
    this.headGroup.add(headMesh);

    const earGeo = this.resources.track(new SphereGeometry(0.022, 12, 10));
    for (const side of [-1, 1] as const) {
      const ear = new Mesh(earGeo, skinMat);
      ear.position.set(side * 0.096, 0.138, -0.005);
      ear.scale.set(0.55, 1.15, 0.85);
      this.headGroup.add(ear);
    }

    const hairCrownGeo = this.resources.track(new SphereGeometry(0.111, 24, 20));
    const hairCrown = new Mesh(hairCrownGeo, hairMat);
    hairCrown.position.set(0, 0.156, 0.012);
    hairCrown.scale.set(0.95, 1.02, 0.99);
    this.headGroup.add(hairCrown);

    const hairNapeGeo = this.resources.track(new CapsuleGeometry(0.078, 0.045, 10, 18));
    const hairNape = new Mesh(hairNapeGeo, hairMat);
    hairNape.position.set(0, 0.112, 0.030);
    hairNape.scale.set(1.06, 0.95, 0.82);
    this.headGroup.add(hairNape);

    // Franja frontal, têmporas e feições discretas para leitura natural de perfil e de frente.
    const hairFringeGeo = this.resources.track(new CapsuleGeometry(0.030, 0.092, 10, 16));
    const hairFringe = new Mesh(hairFringeGeo, hairMat);
    hairFringe.position.set(0.004, 0.208, -0.078);
    hairFringe.rotation.set(0.18, 0, Math.PI / 2 - 0.07);
    hairFringe.scale.set(0.72, 1.0, 0.68);
    this.headGroup.add(hairFringe);

    const sideburnGeo = this.resources.track(new CapsuleGeometry(0.017, 0.034, 8, 10));
    const eyeGeo = this.resources.track(new SphereGeometry(0.0102, 12, 10));
    const browGeo = this.resources.track(new CapsuleGeometry(0.0052, 0.019, 6, 10));
    for (const side of [-1, 1] as const) {
      const sideburn = new Mesh(sideburnGeo, hairMat);
      sideburn.position.set(side * 0.088, 0.158, -0.022);
      sideburn.scale.set(0.55, 1.0, 0.92);
      this.headGroup.add(sideburn);

      const eye = new Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.033, 0.146, -0.095);
      eye.scale.set(0.95, 1.10, 0.55);
      this.headGroup.add(eye);

      const brow = new Mesh(browGeo, hairMat);
      brow.position.set(side * 0.034, 0.165, -0.093);
      brow.rotation.set(0, side * -0.28, Math.PI / 2 + side * -0.08);
      this.headGroup.add(brow);
    }

    const noseGeo = this.resources.track(new CapsuleGeometry(0.010, 0.018, 8, 12));
    const nose = new Mesh(noseGeo, skinMat);
    nose.position.set(0, 0.134, -0.101);
    nose.rotation.x = -0.22;
    nose.scale.set(0.88, 1.0, 1.05);
    this.headGroup.add(nose);

    this.scene.add(this.root);
  }

  get isVisible(): boolean {
    return this.visible;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.visible = visible;
  }

  update(pose: AvatarPoseInput): void {
    if (this.disposed) return;
    const {
      x,
      z,
      headingDeg,
      walkWeight: w,
      stridePhase: s,
      idleTime,
      lookYaw = 0,
      lookPitch = 0,
    } = pose;
    const yaw = -headingDeg * Math.PI / 180;
    const clampedLookYaw = Math.max(-0.65, Math.min(0.65, lookYaw));
    const clampedLookPitch = Math.max(-0.45, Math.min(0.55, lookPitch));
    const lookBlend = Math.max(0, 1 - w);

    this.root.position.set(x, 0, z);
    this.root.rotation.y = yaw;

    const breathe = Math.sin(idleTime * 2.0) * (1 - w);
    // Curva C∞ suave (sem quina) para que a cabeça/ombros deslizem naturalmente de perto.
    const stepBounce = (1 - Math.cos(s * 2)) * 0.5 * 0.024 * w;
    this.pelvis.position.y = 0.82 + stepBounce + breathe * 0.0035;

    const legSwing = Math.sin(s) * 0.44 * w;
    this.leftHip.rotation.x = legSwing;
    this.rightHip.rotation.x = -legSwing;

    this.leftKnee.rotation.x = -Math.max(0, Math.cos(s)) * 0.54 * w;
    this.rightKnee.rotation.x = -Math.max(0, -Math.cos(s)) * 0.54 * w;

    const armSwing = Math.sin(s) * 0.30 * w;
    this.leftShoulder.rotation.x = -armSwing + breathe * 0.012;
    this.rightShoulder.rotation.x = armSwing - breathe * 0.012;

    this.leftElbow.rotation.x = 0.14 + Math.max(0, -Math.sin(s)) * 0.20 * w;
    this.rightElbow.rotation.x = 0.14 + Math.max(0, Math.sin(s)) * 0.20 * w;

    this.torso.rotation.x = -0.04 * w;
    this.torso.rotation.y = -Math.sin(s) * 0.05 * w + clampedLookYaw * 0.28 * lookBlend;
    this.torso.rotation.z = Math.cos(s) * 0.018 * w;

    this.headGroup.rotation.y = Math.sin(s) * 0.025 * w + clampedLookYaw * 0.48 * lookBlend;
    this.headGroup.rotation.x = 0.025 * w + breathe * 0.010 + clampedLookPitch * 0.28 * lookBlend;

    const shadowScale = 1 - stepBounce * 2.0;
    this.shadowMesh.scale.set(shadowScale, shadowScale, 1);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.clear();
    this.resources.dispose();
  }
}
