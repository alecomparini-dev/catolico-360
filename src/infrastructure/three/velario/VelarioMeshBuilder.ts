import * as THREE from 'three';
import { DEFAULT_VELARIO_BOX_DIMENSIONS } from '@domain/entities/InteractiveObject';
import {
  DEFAULT_VELARIO_COLUMNS,
  DEFAULT_VELARIO_ROWS,
  type VotiveCandleStatus,
} from '@domain/entities/VotiveCandleStand';
import { getSharedVelarioTextures } from '@infrastructure/three/velario/VelarioTextureFactory';

export interface CandleVisualHandle {
  readonly slotIndex: number;
  readonly row: number;
  readonly col: number;
  readonly rootGroup: THREE.Group;
  readonly waxStemGroup: THREE.Group;
  readonly waxCrownGroup: THREE.Group;
  readonly waxMaterial: THREE.MeshStandardMaterial;
  readonly bulbOuterMaterial: THREE.MeshStandardMaterial;
  readonly flameCoreMesh: THREE.Mesh;
  readonly glowSprite: THREE.Sprite;
  readonly selectionRing: THREE.Mesh;
  readonly hitMesh: THREE.Mesh;
  readonly flickerPhase: number;
}

export interface VelarioVisualInstance {
  readonly standId: string;
  readonly root: THREE.Group;
  readonly scaleContainer: THREE.Group;
  readonly candles: readonly CandleVisualHandle[];
  readonly candleHitMeshes: readonly THREE.Mesh[];
  readonly warmLightFront: THREE.PointLight;
  readonly warmLightBack: THREE.PointLight;
  dispose(): void;
}

const MAX_WAX_HEIGHT = 15.6;
const MIN_CONSUMED_WAX_SCALE = 0.16;

function createFlameBulbGeometry(): THREE.LatheGeometry {
  // Teardrop / flame bulb silhouette matching electronic votive candle lamps in the photo
  const points = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.75, 0.25),
    new THREE.Vector2(1.18, 1.05),
    new THREE.Vector2(1.22, 1.95),
    new THREE.Vector2(0.95, 2.95),
    new THREE.Vector2(0.54, 3.85),
    new THREE.Vector2(0.18, 4.55),
    new THREE.Vector2(0.0, 4.85),
  ];
  const geom = new THREE.LatheGeometry(points, 16);
  geom.computeVertexNormals();
  return geom;
}

function createTrapezoidSidePanelGeometry(
  zFront: number,
  zBack: number,
  yBottom: number,
  yFrontTop: number,
  yBackTop: number,
): THREE.BufferGeometry {
  // Planar trapezoid in YZ plane at x = 0
  const positions = new Float32Array([
    0, yBottom, zFront,
    0, yBottom, zBack,
    0, yBackTop, zBack,

    0, yBottom, zFront,
    0, yBackTop, zBack,
    0, yFrontTop, zFront,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

export function buildCatholicVelarioInstance(standId: string): VelarioVisualInstance {
  const textures = getSharedVelarioTextures();
  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(resource: T): T => {
    disposables.push(resource);
    return resource;
  };

  const root = new THREE.Group();
  root.name = `VelarioDigital_${standId}`;

  // Normalized container built in canonical 88 x 122 x 56 cm (front faces -Z)
  const scaleContainer = new THREE.Group();
  scaleContainer.name = 'VelarioScaleContainer';
  root.add(scaleContainer);

  // Shared materials for this instance
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.woodColorMap,
      bumpMap: textures.woodBumpMap,
      bumpScale: 0.45,
      roughness: 0.42,
      metalness: 0.06,
    }),
  );

  const darkWoodMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.woodColorMap,
      color: new THREE.Color(0x8c6852),
      bumpMap: textures.woodBumpMap,
      bumpScale: 0.35,
      roughness: 0.46,
      metalness: 0.08,
    }),
  );

  const goldBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4ab4f,
      roughness: 0.26,
      metalness: 0.84,
      emissive: 0x3a2808,
      emissiveIntensity: 0.14,
    }),
  );

  const steppedTierMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x17191f,
      roughness: 0.25,
      metalness: 0.36,
    }),
  );

  const socketBrassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4a3b22,
      roughness: 0.34,
      metalness: 0.72,
    }),
  );

  // =========================================================================
  // 1. LITURGICAL WOODEN CABINET (Y: 0 -> 83 cm)
  // =========================================================================
  const plinthGeo = track(new THREE.BoxGeometry(89.6, 6.5, 57.2));
  const plinth = new THREE.Mesh(plinthGeo, darkWoodMat);
  plinth.position.set(0, 3.25, 0);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  scaleContainer.add(plinth);

  const baseGoldTrimGeo = track(new THREE.BoxGeometry(90.0, 0.7, 57.6));
  const baseGoldTrim = new THREE.Mesh(baseGoldTrimGeo, goldBrassMat);
  baseGoldTrim.position.set(0, 6.7, 0);
  scaleContainer.add(baseGoldTrim);

  const bodyGeo = track(new THREE.BoxGeometry(86.4, 73.2, 54.6));
  const body = new THREE.Mesh(bodyGeo, woodMat);
  body.position.set(0, 6.5 + 36.6, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  scaleContainer.add(body);

  // Corner church carpentry pilasters
  const pilasterGeo = track(new THREE.BoxGeometry(3.4, 73.6, 3.4));
  const pilasterOffsets: ReadonlyArray<readonly [number, number]> = [
    [-42.2, -26.3],
    [42.2, -26.3],
    [-42.2, 26.3],
    [42.2, 26.3],
  ];
  for (const [px, pz] of pilasterOffsets) {
    const pilaster = new THREE.Mesh(pilasterGeo, darkWoodMat);
    pilaster.position.set(px, 6.5 + 36.8, pz);
    pilaster.castShadow = true;
    pilaster.receiveShadow = true;
    scaleContainer.add(pilaster);
  }

  // Upper cornice molding & gold liturgical fillet
  const corniceGeo = track(new THREE.BoxGeometry(89.2, 3.4, 57.0));
  const cornice = new THREE.Mesh(corniceGeo, darkWoodMat);
  cornice.position.set(0, 81.4, 0);
  cornice.castShadow = true;
  cornice.receiveShadow = true;
  scaleContainer.add(cornice);

  const upperGoldTrimGeo = track(new THREE.BoxGeometry(89.7, 0.75, 57.5));
  const upperGoldTrim = new THREE.Mesh(upperGoldTrimGeo, goldBrassMat);
  upperGoldTrim.position.set(0, 79.6, 0);
  scaleContainer.add(upperGoldTrim);

  // =========================================================================
  // 2. FRONT CATHOLIC DETAILS (Facing -Z; viewer's left is +X, right is -X)
  // =========================================================================

  // 2A. Sculpted Catholic Liturgical Cross & Nimbus on viewer's left (+X = +23.5)
  const crossGroup = new THREE.Group();
  crossGroup.position.set(23.5, 49.5, -27.55);
  scaleContainer.add(crossGroup);

  const shieldBackGeo = track(new THREE.BoxGeometry(20, 38, 0.7));
  const shieldBack = new THREE.Mesh(shieldBackGeo, darkWoodMat);
  crossGroup.add(shieldBack);

  const shieldBorderGeo = track(new THREE.BoxGeometry(21.0, 39.0, 0.35));
  const shieldBorder = new THREE.Mesh(shieldBorderGeo, goldBrassMat);
  shieldBorder.position.z = 0.12;
  crossGroup.add(shieldBorder);

  const crossVertGeo = track(new THREE.BoxGeometry(2.7, 27.5, 1.0));
  const crossVert = new THREE.Mesh(crossVertGeo, goldBrassMat);
  crossVert.position.set(0, 0, -0.55);
  crossGroup.add(crossVert);

  const crossHorizGeo = track(new THREE.BoxGeometry(15.6, 2.7, 1.0));
  const crossHoriz = new THREE.Mesh(crossHorizGeo, goldBrassMat);
  crossHoriz.position.set(0, 4.8, -0.55);
  crossGroup.add(crossHoriz);

  const crossHaloGeo = track(new THREE.TorusGeometry(4.9, 0.44, 10, 28));
  const crossHalo = new THREE.Mesh(crossHaloGeo, goldBrassMat);
  crossHalo.position.set(0, 4.8, -0.52);
  crossGroup.add(crossHalo);

  // Flared cross-arm finials
  const finialGeo = track(new THREE.BoxGeometry(3.6, 1.3, 1.05));
  const topFinial = new THREE.Mesh(finialGeo, goldBrassMat);
  topFinial.position.set(0, 13.6, -0.55);
  crossGroup.add(topFinial);

  const botFinial = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 1.5, 1.05)), goldBrassMat);
  botFinial.position.set(0, -13.6, -0.55);
  crossGroup.add(botFinial);

  // 2B. "Velário Digital" Front Plaque on viewer's right (-X = -11.5), faithful to photo
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(-11.5, 60.5, -27.55);
  scaleContainer.add(plaqueGroup);

  const plaquePlateGeo = track(new THREE.BoxGeometry(38.4, 21.0, 0.55));
  const plaqueSideMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8d0c0,
      roughness: 0.35,
      metalness: 0.45,
    }),
  );
  const plaquePlate = new THREE.Mesh(plaquePlateGeo, plaqueSideMat);
  plaqueGroup.add(plaquePlate);

  const plaqueFaceMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.plaqueMap,
      roughness: 0.32,
      metalness: 0.22,
    }),
  );
  const plaqueFaceGeo = track(new THREE.PlaneGeometry(38.0, 20.6));
  const plaqueFace = new THREE.Mesh(plaqueFaceGeo, plaqueFaceMat);
  plaqueFace.rotation.y = Math.PI; // Faces -Z cleanly with un-mirrored left-to-right text
  plaqueFace.position.z = -0.31;
  plaqueGroup.add(plaqueFace);

  // 4 brass corner screws on the plaque
  const screwGeo = track(new THREE.CylinderGeometry(0.48, 0.48, 0.35, 10));
  screwGeo.rotateX(Math.PI / 2);
  for (const [sx, sy] of [
    [-17.6, 9.0],
    [17.6, 9.0],
    [-17.6, -9.0],
    [17.6, -9.0],
  ] as const) {
    const screw = new THREE.Mesh(screwGeo, goldBrassMat);
    screw.position.set(sx, sy, -0.36);
    plaqueGroup.add(screw);
  }

  // 2C. Round Acoustic Rosette / Speaker Medallion below the plaque (faithful to photo!)
  const speakerGroup = new THREE.Group();
  speakerGroup.position.set(-11.5, 35.5, -27.55);
  scaleContainer.add(speakerGroup);

  const speakerRimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e2024,
      roughness: 0.3,
      metalness: 0.55,
    }),
  );
  const speakerRimGeo = track(new THREE.TorusGeometry(7.2, 0.95, 12, 32));
  const speakerRim = new THREE.Mesh(speakerRimGeo, speakerRimMat);
  speakerRim.position.z = -0.35;
  speakerGroup.add(speakerRim);

  const speakerGoldInnerGeo = track(new THREE.TorusGeometry(6.25, 0.24, 10, 32));
  const speakerGoldInner = new THREE.Mesh(speakerGoldInnerGeo, goldBrassMat);
  speakerGoldInner.position.z = -0.45;
  speakerGroup.add(speakerGoldInner);

  const speakerFaceMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.speakerGrilleMap,
      roughness: 0.55,
      metalness: 0.35,
    }),
  );
  const speakerDiscGeo = track(new THREE.CircleGeometry(6.25, 28));
  const speakerDisc = new THREE.Mesh(speakerDiscGeo, speakerFaceMat);
  speakerDisc.rotation.y = Math.PI;
  speakerDisc.position.z = -0.32;
  speakerGroup.add(speakerDisc);

  // =========================================================================
  // 3. STEPPED BLACK AMPHITHEATER TIERS (3 Tiers × 8 Candles = 24 Candles)
  // =========================================================================
  const tierSpecs: ReadonlyArray<{
    readonly row: number;
    readonly zCenter: number;
    readonly topY: number;
    readonly depth: number;
  }> = [
    { row: 0, zCenter: -14.5, topY: 85.2, depth: 15.2 },
    { row: 1, zCenter: 0.0, topY: 90.4, depth: 15.2 },
    { row: 2, zCenter: 14.5, topY: 95.6, depth: 15.2 },
  ];

  for (const tier of tierSpecs) {
    const h = tier.topY - 82.0;
    const tierGeo = track(new THREE.BoxGeometry(79.6, h, tier.depth));
    const tierMesh = new THREE.Mesh(tierGeo, steppedTierMat);
    tierMesh.position.set(0, 82.0 + h * 0.5, tier.zCenter);
    tierMesh.receiveShadow = true;
    scaleContainer.add(tierMesh);
  }

  // =========================================================================
  // 4. 24 INDIVIDUAL ELECTRONIC VOTIVE CANDLES WITH DRIPPING WAX & CONSUMPTION
  // =========================================================================
  const sharedSocketGeo = track(new THREE.CylinderGeometry(2.15, 2.35, 1.4, 16));
  const sharedSelectionRingGeo = track(new THREE.RingGeometry(2.35, 3.05, 24));
  sharedSelectionRingGeo.rotateX(-Math.PI / 2);

  // Wax body pivoted at y = 0 so scale.y shrinks smoothly from top down as days pass
  const sharedWaxBodyGeo = track(new THREE.CylinderGeometry(1.62, 1.72, MAX_WAX_HEIGHT, 18));
  sharedWaxBodyGeo.translate(0, MAX_WAX_HEIGHT * 0.5, 0);

  // Sculpted wax drip collar (7 organic dripping wax tears around the upper rim, like the photo!)
  const sharedDripCapGeo = track(new THREE.CylinderGeometry(1.74, 1.68, 1.1, 16));
  const dripSpecs: ReadonlyArray<{ angle: number; length: number; radius: number }> = [
    { angle: 0.15, length: 3.6, radius: 0.28 },
    { angle: 1.05, length: 2.3, radius: 0.24 },
    { angle: 1.88, length: 4.4, radius: 0.3 },
    { angle: 2.75, length: 2.8, radius: 0.25 },
    { angle: 3.62, length: 3.9, radius: 0.27 },
    { angle: 4.55, length: 2.1, radius: 0.22 },
    { angle: 5.42, length: 3.2, radius: 0.26 },
  ];
  const dripGeometries = dripSpecs.map((d) =>
    track(new THREE.CapsuleGeometry(d.radius, d.length, 4, 8)),
  );

  const sharedBulbOuterGeo = track(createFlameBulbGeometry());
  const sharedFlameCoreGeo = track(new THREE.SphereGeometry(0.58, 10, 10));
  sharedFlameCoreGeo.scale(0.85, 1.9, 0.85);
  sharedFlameCoreGeo.translate(0, 1.8, 0);

  const sharedHitGeo = track(new THREE.CylinderGeometry(3.1, 3.1, MAX_WAX_HEIGHT + 7.5, 10));
  sharedHitGeo.translate(0, (MAX_WAX_HEIGHT + 7.5) * 0.5, 0);
  const invisibleHitMat = track(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    }),
  );

  const candles: CandleVisualHandle[] = [];
  const candleHitMeshes: THREE.Mesh[] = [];

  const totalCols = DEFAULT_VELARIO_COLUMNS;
  const xSpan = 66.5; // +33.25 (viewer's left) down to -33.25 (viewer's right)

  for (let row = 0; row < DEFAULT_VELARIO_ROWS; row++) {
    const tier = tierSpecs[row];
    for (let col = 0; col < totalCols; col++) {
      const slotIndex = row * totalCols + col;
      // Left-to-right from the devotee's perspective facing the front (-Z -> +Z): +X is left, -X is right
      const tCol = totalCols > 1 ? col / (totalCols - 1) : 0.5;
      const xPos = xSpan * 0.5 - tCol * xSpan;

      const candleRoot = new THREE.Group();
      candleRoot.position.set(xPos, tier.topY, tier.zCenter);
      scaleContainer.add(candleRoot);

      // Brass holder socket
      const socketMesh = new THREE.Mesh(sharedSocketGeo, socketBrassMat);
      socketMesh.position.y = 0.7;
      candleRoot.add(socketMesh);

      // Selection / hover indicator ring around socket base
      const ringMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const selectionRing = new THREE.Mesh(sharedSelectionRingGeo, ringMat);
      selectionRing.position.y = 0.15;
      selectionRing.visible = false;
      selectionRing.renderOrder = 4;
      candleRoot.add(selectionRing);

      // Per-candle wax material so lit candles emit warm subsurface amber glow
      const waxMaterial = track(
        new THREE.MeshStandardMaterial({
          color: 0xf1e2c6,
          roughness: 0.52,
          metalness: 0.02,
          emissive: 0xff6b0a,
          emissiveIntensity: 0,
        }),
      );

      // Scalable wax cylinder stem
      const waxStemGroup = new THREE.Group();
      waxStemGroup.position.y = 1.3;
      candleRoot.add(waxStemGroup);

      const waxBodyMesh = new THREE.Mesh(sharedWaxBodyGeo, waxMaterial);
      waxBodyMesh.castShadow = false;
      waxBodyMesh.receiveShadow = true;
      waxStemGroup.add(waxBodyMesh);

      // Top crown (dripping wax collar + teardrop flame bulb) rides at current wax height
      const waxCrownGroup = new THREE.Group();
      waxCrownGroup.position.y = 1.3 + MAX_WAX_HEIGHT;
      candleRoot.add(waxCrownGroup);

      const dripCap = new THREE.Mesh(sharedDripCapGeo, waxMaterial);
      dripCap.position.y = -0.35;
      waxCrownGroup.add(dripCap);

      dripSpecs.forEach((spec, dIdx) => {
        const angle = spec.angle + (slotIndex % 5) * 0.37;
        const dripMesh = new THREE.Mesh(dripGeometries[dIdx], waxMaterial);
        dripMesh.position.set(
          Math.cos(angle) * 1.62,
          -0.45 - spec.length * 0.45,
          Math.sin(angle) * 1.62,
        );
        waxCrownGroup.add(dripMesh);
      });

      // Outer glass/amber flame bulb
      const bulbOuterMaterial = track(
        new THREE.MeshStandardMaterial({
          color: 0xffe4b5,
          roughness: 0.22,
          metalness: 0.0,
          transparent: true,
          opacity: 0.72,
          emissive: 0xff8c1a,
          emissiveIntensity: 0,
        }),
      );
      const bulbMesh = new THREE.Mesh(sharedBulbOuterGeo, bulbOuterMaterial);
      bulbMesh.position.y = 0.1;
      waxCrownGroup.add(bulbMesh);

      // Bright incandescent inner filament / flame core
      const flameCoreMat = track(
        new THREE.MeshBasicMaterial({
          color: 0xfff8dc,
          transparent: true,
          opacity: 0.95,
        }),
      );
      const flameCoreMesh = new THREE.Mesh(sharedFlameCoreGeo, flameCoreMat);
      flameCoreMesh.visible = false;
      waxCrownGroup.add(flameCoreMesh);

      // Additive warm halo sprite
      const glowMat = track(
        new THREE.SpriteMaterial({
          map: textures.flameGlowMap,
          color: 0xffae42,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const glowSprite = new THREE.Sprite(glowMat);
      glowSprite.position.set(0, 2.4, 0);
      glowSprite.scale.set(9.5, 9.5, 1);
      glowSprite.visible = false;
      glowSprite.renderOrder = 5;
      waxCrownGroup.add(glowSprite);

      // Clickable 3D raycast cylinder for individual candle selection
      const hitMesh = new THREE.Mesh(sharedHitGeo, invisibleHitMat);
      hitMesh.userData = {
        velarioStandId: standId,
        velarioSlotIndex: slotIndex,
      };
      candleRoot.add(hitMesh);
      candleHitMeshes.push(hitMesh);

      candles.push({
        slotIndex,
        row,
        col,
        rootGroup: candleRoot,
        waxStemGroup,
        waxCrownGroup,
        waxMaterial,
        bulbOuterMaterial,
        flameCoreMesh,
        glowSprite,
        selectionRing,
        hitMesh,
        flickerPhase: slotIndex * 1.91 + row * 0.73,
      });
    }
  }

  // Two pooled warm point lights inside the candle bay to cast realistic warm amber glow
  const warmLightFront = new THREE.PointLight(0xff9436, 0, 135, 1.7);
  warmLightFront.position.set(-16, 106, -4);
  scaleContainer.add(warmLightFront);

  const warmLightBack = new THREE.PointLight(0xff8c2b, 0, 135, 1.7);
  warmLightBack.position.set(16, 110, 8);
  scaleContainer.add(warmLightBack);

  // =========================================================================
  // 5. SLOPED TRANSPARENT ACRYLIC PROTECTIVE HOOD (Faithful to the photo!)
  // =========================================================================
  const hoodGroup = new THREE.Group();
  hoodGroup.name = 'VelarioAcrylicHood';
  scaleContainer.add(hoodGroup);

  const xHalf = 41.8;
  const zFront = -24.6;
  const zBack = 24.6;
  const yBase = 83.1;
  const yFrontTop = 109.5;
  const yBackTop = 122.0;

  const acrylicMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4faff,
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.02,
      reflectivity: 0.92,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const acrylicEdgeMat = track(
    new THREE.LineBasicMaterial({
      color: 0xe6f3ff,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );

  // Front vertical acrylic pane
  const frontH = yFrontTop - yBase;
  const frontPaneGeo = track(new THREE.PlaneGeometry(xHalf * 2, frontH));
  const frontPane = new THREE.Mesh(frontPaneGeo, acrylicMat);
  frontPane.position.set(0, yBase + frontH * 0.5, zFront);
  frontPane.renderOrder = 3;
  hoodGroup.add(frontPane);

  // Back vertical acrylic pane
  const backH = yBackTop - yBase;
  const backPaneGeo = track(new THREE.PlaneGeometry(xHalf * 2, backH));
  const backPane = new THREE.Mesh(backPaneGeo, acrylicMat);
  backPane.position.set(0, yBase + backH * 0.5, zBack);
  backPane.renderOrder = 3;
  hoodGroup.add(backPane);

  // Sloped top acrylic roof connecting (zFront, yFrontTop) -> (zBack, yBackTop)
  const dzRoof = zBack - zFront;
  const dyRoof = yBackTop - yFrontTop;
  const roofSlopeLen = Math.hypot(dzRoof, dyRoof);
  const roofSlopeAngle = Math.atan2(dyRoof, dzRoof); // angle above horizontal along +Z
  const roofGeo = track(new THREE.PlaneGeometry(xHalf * 2, roofSlopeLen));
  const roofPane = new THREE.Mesh(roofGeo, acrylicMat);
  // Rotate PlaneGeometry (originally XY) so its local +Y points along (+Z, +Y) slope
  roofPane.rotation.x = Math.PI / 2 - roofSlopeAngle;
  roofPane.position.set(0, (yFrontTop + yBackTop) * 0.5, (zFront + zBack) * 0.5);
  roofPane.renderOrder = 3;
  hoodGroup.add(roofPane);

  // Left & Right trapezoidal side acrylic panels
  const sideTrapGeo = track(
    createTrapezoidSidePanelGeometry(zFront, zBack, yBase, yFrontTop, yBackTop),
  );
  const leftSidePane = new THREE.Mesh(sideTrapGeo, acrylicMat);
  leftSidePane.position.x = xHalf;
  leftSidePane.renderOrder = 3;
  hoodGroup.add(leftSidePane);

  const rightSidePane = new THREE.Mesh(sideTrapGeo, acrylicMat);
  rightSidePane.position.x = -xHalf;
  rightSidePane.renderOrder = 3;
  hoodGroup.add(rightSidePane);

  // Crisp laser-cut beveled acrylic edge highlights (signature visual cue from the photo!)
  const cornerPts = {
    flb: new THREE.Vector3(-xHalf, yBase, zFront),
    frb: new THREE.Vector3(xHalf, yBase, zFront),
    flt: new THREE.Vector3(-xHalf, yFrontTop, zFront),
    frt: new THREE.Vector3(xHalf, yFrontTop, zFront),
    blb: new THREE.Vector3(-xHalf, yBase, zBack),
    brb: new THREE.Vector3(xHalf, yBase, zBack),
    blt: new THREE.Vector3(-xHalf, yBackTop, zBack),
    brt: new THREE.Vector3(xHalf, yBackTop, zBack),
  };

  const edgeSegments: THREE.Vector3[] = [
    // Front rectangle
    cornerPts.flb, cornerPts.flt,
    cornerPts.frb, cornerPts.frt,
    cornerPts.flt, cornerPts.frt,
    // Back rectangle
    cornerPts.blb, cornerPts.blt,
    cornerPts.brb, cornerPts.brt,
    cornerPts.blt, cornerPts.brt,
    // Sloped roof side edges & base edges
    cornerPts.flt, cornerPts.blt,
    cornerPts.frt, cornerPts.brt,
    cornerPts.flb, cornerPts.blb,
    cornerPts.frb, cornerPts.brb,
  ];
  const hoodEdgesGeo = track(new THREE.BufferGeometry().setFromPoints(edgeSegments));
  const hoodEdges = new THREE.LineSegments(hoodEdgesGeo, acrylicEdgeMat);
  hoodEdges.renderOrder = 4;
  hoodGroup.add(hoodEdges);

  return {
    standId,
    root,
    scaleContainer,
    candles,
    candleHitMeshes,
    warmLightFront,
    warmLightBack,
    dispose() {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}

/**
 * Updates a single candle's 3D wax consumption height, drip collar height, and flame flicker.
 */
export function updateCandleVisualSlot(
  handle: CandleVisualHandle,
  params: {
    readonly status: VotiveCandleStatus;
    readonly remainingRatio: number;
    readonly elapsedTimeSec: number;
    readonly isHighlighted: boolean;
  },
): void {
  const { status, remainingRatio, elapsedTimeSec, isHighlighted } = params;
  const isLit = status === 'lit';

  // Smooth wax consumption scale:
  // - 'unlit': full height ready candle (1.0)
  // - 'lit': interpolates smoothly from 1.0 down to MIN_CONSUMED_WAX_SCALE as days pass
  // - 'expired': stays at MIN_CONSUMED_WAX_SCALE stub showing it finished burning
  const targetWaxScale =
    status === 'unlit'
      ? 1.0
      : status === 'expired'
        ? MIN_CONSUMED_WAX_SCALE
        : MIN_CONSUMED_WAX_SCALE + (1 - MIN_CONSUMED_WAX_SCALE) * Math.max(0, Math.min(1, remainingRatio));

  handle.waxStemGroup.scale.y = targetWaxScale;
  const currentWaxTopY = 1.3 + MAX_WAX_HEIGHT * targetWaxScale;
  handle.waxCrownGroup.position.y = currentWaxTopY;

  // Hide long wax drips slightly when stub gets very short so they never poke below socket
  const crownScaleY = Math.min(1, Math.max(0.35, targetWaxScale * 1.45));
  handle.waxCrownGroup.scale.set(1, crownScaleY, 1);

  if (isLit) {
    // Organic multi-harmonic flame flicker; faster flutter when under 10% remaining life
    const nearEndBoost = remainingRatio < 0.1 ? 2.1 : 1.0;
    const t = elapsedTimeSec * nearEndBoost + handle.flickerPhase;
    const flicker =
      0.88 +
      0.08 * Math.sin(t * 7.3) +
      0.04 * Math.sin(t * 13.7 + 1.1) +
      0.03 * Math.cos(t * 19.1);

    // Slight dim only in final 5% right before extinguishing
    const endFade = remainingRatio < 0.05 ? 0.55 + (remainingRatio / 0.05) * 0.45 : 1.0;
    const intensity = flicker * endFade;

    handle.waxMaterial.emissiveIntensity = 0.22 * intensity;
    handle.bulbOuterMaterial.opacity = 0.94;
    handle.bulbOuterMaterial.emissiveIntensity = 1.85 * intensity;

    handle.flameCoreMesh.visible = true;
    handle.flameCoreMesh.scale.set(1, (0.94 + 0.12 * Math.sin(t * 11.2)) / crownScaleY, 1);

    handle.glowSprite.visible = true;
    const spriteMat = handle.glowSprite.material as THREE.SpriteMaterial;
    spriteMat.opacity = 0.72 * intensity;
    const haloSize = (8.8 + 1.4 * intensity) / crownScaleY;
    handle.glowSprite.scale.set(haloSize, haloSize, 1);
  } else {
    handle.waxMaterial.emissiveIntensity = 0;
    handle.bulbOuterMaterial.opacity = 0.48;
    handle.bulbOuterMaterial.emissiveIntensity = 0;
    handle.flameCoreMesh.visible = false;
    handle.glowSprite.visible = false;
  }

  // Highlight ring around socket when selected in modal or hovered in 3D
  if (isHighlighted) {
    handle.selectionRing.visible = true;
    const ringMat = handle.selectionRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = 0.65 + 0.25 * Math.sin(elapsedTimeSec * 5.0);
    ringMat.color.setHex(isLit ? 0x38bdf8 : 0xfacc15);
  } else {
    handle.selectionRing.visible = false;
  }
}

export function computeVelarioScaleFactors(
  width: number,
  height: number,
  depth: number,
): THREE.Vector3 {
  return new THREE.Vector3(
    Math.max(0.1, width / DEFAULT_VELARIO_BOX_DIMENSIONS.width),
    Math.max(0.1, height / DEFAULT_VELARIO_BOX_DIMENSIONS.height),
    Math.max(0.1, depth / DEFAULT_VELARIO_BOX_DIMENSIONS.depth),
  );
}
