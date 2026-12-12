import * as THREE from 'three';

export interface VelarioSharedTextures {
  readonly woodColorMap: THREE.Texture;
  readonly woodBumpMap: THREE.Texture;
  readonly plaqueMap: THREE.Texture;
  readonly speakerGrilleMap: THREE.Texture;
  readonly flameGlowMap: THREE.Texture;
}

let cachedTextures: VelarioSharedTextures | null = null;

function createFallbackDataTexture(r: number, g: number, b: number, a = 255): THREE.DataTexture {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function buildWoodTextures(): {
  colorMap: THREE.Texture;
  bumpMap: THREE.Texture;
} {
  const w = 512;
  const h = 512;
  const colorCanvas = createCanvas(w, h);
  const bumpCanvas = createCanvas(w, h);
  const ctx = colorCanvas?.getContext('2d');
  const bCtx = bumpCanvas?.getContext('2d');
  if (!colorCanvas || !bumpCanvas || !ctx || !bCtx) {
    return {
      colorMap: createFallbackDataTexture(74, 40, 20),
      bumpMap: createFallbackDataTexture(128, 128, 128),
    };
  }

  // Rich mahogany / imbuia liturgical wood base
  const baseGrad = ctx.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0, '#3a1f10');
  baseGrad.addColorStop(0.28, '#4e2a16');
  baseGrad.addColorStop(0.55, '#3f2111');
  baseGrad.addColorStop(0.82, '#522c17');
  baseGrad.addColorStop(1, '#381d0f');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Organic vertical wood grain fibers
  for (let i = 0; i < 260; i++) {
    const x = ((i * 37) % w) + Math.sin(i * 1.7) * 4;
    const width = 1 + (i % 4) * 0.9;
    const isDark = i % 3 !== 0;

    ctx.strokeStyle = isDark
      ? `rgba(24, 10, 4, ${0.14 + (i % 5) * 0.04})`
      : `rgba(116, 68, 34, ${0.1 + (i % 4) * 0.03})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, 0);

    bCtx.strokeStyle = isDark ? 'rgba(90, 90, 90, 0.25)' : 'rgba(165, 165, 165, 0.22)';
    bCtx.lineWidth = width;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);

    for (let y = 32; y <= h; y += 32) {
      const wave = Math.sin(y * 0.018 + i * 0.6) * 5.5;
      ctx.lineTo(x + wave, y);
      bCtx.lineTo(x + wave, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  // Subtle satin varnish sheen vignette
  const sheen = ctx.createRadialGradient(w * 0.5, h * 0.42, 30, w * 0.5, h * 0.5, w * 0.72);
  sheen.addColorStop(0, 'rgba(155, 92, 46, 0.14)');
  sheen.addColorStop(1, 'rgba(18, 8, 3, 0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { colorMap, bumpMap };
}

function buildCatholicPlaqueTexture(): THREE.Texture {
  const w = 1024;
  const h = 560;
  const canvas = createCanvas(w, h);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) {
    return createFallbackDataTexture(235, 228, 215);
  }

  // Brushed warm pearl-silver metallic plate (faithful to photo plaque, with sacred gold trim)
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#f3efe6');
  bg.addColorStop(0.5, '#e7e1d4');
  bg.addColorStop(1, '#d8d0c0');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle brushed metal horizontal micro-lines
  ctx.strokeStyle = 'rgba(120, 108, 90, 0.06)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Sacred double border in antique liturgical gold
  ctx.strokeStyle = '#9c7832';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = '#c59f4d';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  // Small Catholic Cross emblem next to header
  const cx = 88;
  const cy = 104;
  ctx.fillStyle = '#8b6924';
  ctx.fillRect(cx - 6, cy - 36, 12, 74);
  ctx.fillRect(cx - 24, cy - 16, 48, 12);
  ctx.beginPath();
  ctx.arc(cx, cy - 10, 18, 0, Math.PI * 2);
  ctx.strokeStyle = '#b48c3a';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Main Title: "Velário Digital" (clearly legible just like the photo!)
  ctx.fillStyle = '#1f1c18';
  ctx.font = '700 84px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Velário Digital', 136, 102);

  // Gold divider rule
  ctx.fillStyle = '#b08938';
  ctx.fillRect(62, 158, w - 124, 3);

  // Subtitle
  ctx.fillStyle = '#5a4320';
  ctx.font = '700 28px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Vela Votiva de Fé, Oração & Intenções', 64, 200);

  // Body instructions (faithful layout to the photo plaque!)
  ctx.fillStyle = '#2d2924';
  ctx.font = '500 24px "Segoe UI", Arial, sans-serif';
  const lines = [
    'Aproxime-se para acender uma vela em intenção de suas preces.',
    'Cada vela permanece acesa consumindo suavemente pelo período',
    'escolhido: 1, 2, 3 ou 7 dias de oração contínua no santuário.',
    'Lembre-se: o que vale diante de Deus é a sua fé e devoção.',
  ];
  lines.forEach((line, idx) => {
    ctx.fillText(line, 64, 254 + idx * 36);
  });

  // Duration badge bar
  ctx.fillStyle = '#3b2814';
  ctx.font = '700 23px "Segoe UI", Arial, sans-serif';
  ctx.fillText('Durações votivas:   1 Dia  •  2 Dias  •  3 Dias  •  7 Dias', 64, 428);

  // Footer parish / sanctuary signature
  ctx.fillStyle = '#6c5a3e';
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('Católico 360 — Santuário & Paróquia Digital  •  Ad Maiorem Dei Gloriam', 64, 494);

  // Right-side liturgical IHS seal + devotional slot indicator (echoing right side of photo plaque)
  const sealX = w - 135;
  const sealY = 305;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 46, 0, Math.PI * 2);
  ctx.strokeStyle = '#8f6c26';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#7a5a1e';
  ctx.font = '700 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('IHS', sealX, sealY + 4);

  // Vertical slot accent & red pilot indicator dot (faithful nod to the photo)
  ctx.fillStyle = '#1b1b1b';
  ctx.fillRect(w - 178, 378, 12, 112);
  ctx.strokeStyle = '#8d8577';
  ctx.lineWidth = 2;
  ctx.strokeRect(w - 180, 376, 16, 116);

  ctx.beginPath();
  ctx.arc(w - 202, 456, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#d93829';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildSpeakerRosetteTexture(): THREE.Texture {
  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) {
    return createFallbackDataTexture(24, 24, 26);
  }
  const c = size / 2;

  ctx.fillStyle = '#151517';
  ctx.fillRect(0, 0, size, size);

  // Acoustic perforated grille mesh dots
  ctx.fillStyle = '#070708';
  for (let y = 16; y < size - 16; y += 8) {
    for (let x = 16; x < size - 16; x += 8) {
      const dist = Math.hypot(x - c, y - c);
      if (dist < c - 18) {
        ctx.beginPath();
        ctx.arc(x + ((y / 8) % 2) * 4, y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Subtle liturgical gold rosette ring & cross filigree overlay
  ctx.strokeStyle = 'rgba(186, 146, 66, 0.42)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, c - 24, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(186, 146, 66, 0.28)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(c, 42);
  ctx.lineTo(c, size - 42);
  ctx.moveTo(42, c);
  ctx.lineTo(size - 42, c);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildFlameGlowTexture(): THREE.Texture {
  const size = 128;
  const canvas = createCanvas(size, size);
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) {
    return createFallbackDataTexture(255, 190, 80);
  }
  const c = size / 2;

  const grad = ctx.createRadialGradient(c, c, 2, c, c, c);
  grad.addColorStop(0, 'rgba(255, 250, 220, 1)');
  grad.addColorStop(0.22, 'rgba(255, 196, 84, 0.85)');
  grad.addColorStop(0.52, 'rgba(255, 120, 20, 0.34)');
  grad.addColorStop(1, 'rgba(255, 80, 0, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getSharedVelarioTextures(): VelarioSharedTextures {
  if (cachedTextures) {
    return cachedTextures;
  }

  const wood = buildWoodTextures();
  cachedTextures = {
    woodColorMap: wood.colorMap,
    woodBumpMap: wood.bumpMap,
    plaqueMap: buildCatholicPlaqueTexture(),
    speakerGrilleMap: buildSpeakerRosetteTexture(),
    flameGlowMap: buildFlameGlowTexture(),
  };
  return cachedTextures;
}
