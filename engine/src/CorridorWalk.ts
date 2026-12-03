import {
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { ResourceScope } from './ResourceScope';
import { CAMERA_HEIGHT, type CorridorSample, type TransitionStyle } from './WalkMath';

export interface CorridorRenderParams {
  facesA: readonly Texture[];
  facesB: readonly Texture[];
  yawA: number;
  yawB: number;
  fov: number;
  aspect: number;
  style: TransitionStyle;
  sample: CorridorSample;
}

const VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D aPx, aNx, aPy, aNy, aPz, aNz;
uniform sampler2D bPx, bNx, bPy, bNy, bPz, bNz;
uniform vec3 camPosA;
uniform vec3 camPosB;
uniform float yawA;
uniform float yawB;
uniform float blend;
uniform float peripheralBlur;
uniform float tanHalfFov;
uniform float aspect;
uniform float useCorridor;

varying vec2 vUv;

vec3 rotateY(vec3 v, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

vec4 sampleCubeFaces(
  vec3 d,
  sampler2D px, sampler2D nx,
  sampler2D py, sampler2D ny,
  sampler2D pz, sampler2D nz
) {
  vec3 ad = abs(d);
  vec2 uv;
  if (ad.x >= ad.y && ad.x >= ad.z) {
    if (d.x > 0.0) {
      uv = vec2(-d.z / ad.x, d.y / ad.x) * 0.5 + 0.5;
      return texture2D(px, clamp(uv, 0.001, 0.999));
    }
    uv = vec2(d.z / ad.x, d.y / ad.x) * 0.5 + 0.5;
    return texture2D(nx, clamp(uv, 0.001, 0.999));
  }
  if (ad.y >= ad.z) {
    if (d.y > 0.0) {
      uv = vec2(d.x / ad.y, -d.z / ad.y) * 0.5 + 0.5;
      return texture2D(py, clamp(uv, 0.001, 0.999));
    }
    uv = vec2(d.x / ad.y, d.z / ad.y) * 0.5 + 0.5;
    return texture2D(ny, clamp(uv, 0.001, 0.999));
  }
  if (d.z > 0.0) {
    uv = vec2(d.x / ad.z, d.y / ad.z) * 0.5 + 0.5;
    return texture2D(pz, clamp(uv, 0.001, 0.999));
  }
  uv = vec2(-d.x / ad.z, d.y / ad.z) * 0.5 + 0.5;
  return texture2D(nz, clamp(uv, 0.001, 0.999));
}

/**
 * Interseção analítica raio-corredor (piso plano real em y = 0 + abóbada elipsoidal suave).
 * Quando camPos coincide com captureOrigin (0, 1.65, 0), retorna exatamente rayDir sem distorção.
 */
vec3 projectCorridorRay(vec3 camPos, vec3 rayDir, float zCenter) {
  if (useCorridor < 0.5) {
    return rayDir;
  }
  vec3 captureOrigin = vec3(0.0, ${CAMERA_HEIGHT.toFixed(2)}, 0.0);
  vec3 vaultCenter = vec3(0.0, ${CAMERA_HEIGHT.toFixed(2)}, zCenter);
  vec3 semiAxes = vec3(4.2, 3.8, 9.6);

  vec3 oc = (camPos - vaultCenter) / semiAxes;
  vec3 rd = rayDir / semiAxes;
  float a = dot(rd, rd);
  float b = dot(oc, rd);
  float c = dot(oc, oc) - 1.0;
  float disc = max(0.0, b * b - a * c);
  float tVault = (-b + sqrt(disc)) / max(1e-5, a);

  float tFloor = rayDir.y < -0.001 ? -camPos.y / rayDir.y : 1e5;
  float tHit = smin(tFloor, tVault, 0.38);

  vec3 hitPoint = camPos + max(0.01, tHit) * rayDir;
  return normalize(hitPoint - captureOrigin);
}

vec3 sampleBlended(vec2 screenUv) {
  vec2 ndc = screenUv * 2.0 - 1.0;
  vec3 rayWalk = normalize(vec3(ndc.x * aspect * tanHalfFov, ndc.y * tanHalfFov, -1.0));

  vec3 colorA = vec3(0.0);
  vec3 colorB = vec3(0.0);

  if (blend < 0.999) {
    vec3 dirA = rotateY(projectCorridorRay(camPosA, rayWalk, -2.2), yawA);
    colorA = sampleCubeFaces(dirA, aPx, aNx, aPy, aNy, aPz, aNz).rgb;
  }
  if (blend > 0.001) {
    vec3 dirB = rotateY(projectCorridorRay(camPosB, rayWalk, -1.2), yawB);
    colorB = sampleCubeFaces(dirB, bPx, bNx, bPy, bNy, bPz, bNz).rgb;
  }
  return mix(colorA, colorB, blend);
}

void main() {
  vec2 centerOffset = vUv - 0.5;
  float radialDist = length(centerOffset) * 2.0;
  // Mantém o centro (altar e avatar) 100% nítido; suaviza apenas a periferia no pico do Ato 2.
  float edgeMask = smoothstep(0.46, 1.28, radialDist);
  float blurAmount = peripheralBlur * edgeMask * 0.032;

  vec3 color;
  if (blurAmount < 0.0005) {
    color = sampleBlended(vUv);
  } else {
    color = sampleBlended(vUv) * 0.34;
    color += sampleBlended(0.5 + centerOffset * (1.0 - blurAmount * 0.45)) * 0.26;
    color += sampleBlended(0.5 + centerOffset * (1.0 - blurAmount * 0.90)) * 0.22;
    color += sampleBlended(0.5 + centerOffset * (1.0 - blurAmount * 1.35)) * 0.18;
  }

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Renderiza a projeção espacial 3D entre dois Main Cubemaps sem exigir fotos intermediárias. */
export class CorridorWalk {
  private readonly resources = new ResourceScope();
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: ShaderMaterial;
  private disposed = false;

  constructor() {
    this.material = this.resources.track(new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        aPx: { value: null }, aNx: { value: null }, aPy: { value: null },
        aNy: { value: null }, aPz: { value: null }, aNz: { value: null },
        bPx: { value: null }, bNx: { value: null }, bPy: { value: null },
        bNy: { value: null }, bPz: { value: null }, bNz: { value: null },
        camPosA: { value: new Vector3(0, CAMERA_HEIGHT, 0) },
        camPosB: { value: new Vector3(0, CAMERA_HEIGHT, 0) },
        yawA: { value: 0 },
        yawB: { value: 0 },
        blend: { value: 0 },
        peripheralBlur: { value: 0 },
        tanHalfFov: { value: Math.tan(75 * Math.PI / 360) },
        aspect: { value: 1 },
        useCorridor: { value: 1 },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
    }));
    const quad = new Mesh(this.resources.track(new PlaneGeometry(2, 2)), this.material);
    this.scene.add(quad);
  }

  render(renderer: WebGLRenderer, params: CorridorRenderParams): void {
    if (this.disposed) return;
    const { facesA, facesB, yawA, yawB, fov, aspect, style, sample } = params;
    const u = this.material.uniforms;

    u.aPx.value = facesA[0]; u.aNx.value = facesA[1]; u.aPy.value = facesA[2];
    u.aNy.value = facesA[3]; u.aPz.value = facesA[4]; u.aNz.value = facesA[5];

    u.bPx.value = facesB[0]; u.bNx.value = facesB[1]; u.bPy.value = facesB[2];
    u.bNy.value = facesB[3]; u.bPz.value = facesB[4]; u.bNz.value = facesB[5];

    (u.camPosA.value as Vector3).set(sample.bobX, CAMERA_HEIGHT + sample.bobY, sample.zOffsetA);
    (u.camPosB.value as Vector3).set(sample.bobX, CAMERA_HEIGHT + sample.bobY, sample.zOffsetB);
    u.yawA.value = yawA;
    u.yawB.value = yawB;
    u.blend.value = sample.blend;
    u.peripheralBlur.value = sample.peripheralBlur;
    u.tanHalfFov.value = Math.tan(fov * Math.PI / 360);
    u.aspect.value = aspect;
    u.useCorridor.value = style === 'corridor' ? 1 : 0;

    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.clear();
    this.resources.dispose();
  }
}
