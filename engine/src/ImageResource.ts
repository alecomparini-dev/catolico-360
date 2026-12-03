import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, SRGBColorSpace, Texture } from 'three';

export class ImageResource {
  constructor(readonly texture: Texture, readonly bytes: number, private readonly releaseImage: () => void) {}
  dispose(): void { this.texture.dispose(); this.releaseImage(); }
}

export async function loadImageResource(url: string, signal: AbortSignal, data = false): Promise<ImageResource> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Falha HTTP ${response.status}: ${url}`);
  const blob = await response.blob();
  let image: ImageBitmap | HTMLImageElement | null = null;
  let release = () => {};
  let flipped = false;
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY', colorSpaceConversion: data ? 'none' : 'default' });
      image = bitmap;
      release = () => bitmap.close();
      flipped = true;
    } catch { /* WebView sem suporte às opções: usar HTMLImageElement. */ }
  }
  if (!image) {
    const objectUrl = URL.createObjectURL(blob);
    const html = new Image();
    try { html.src = objectUrl; await html.decode(); }
    catch (cause) { URL.revokeObjectURL(objectUrl); throw cause; }
    image = html;
    release = () => { html.src = ''; URL.revokeObjectURL(objectUrl); };
  }
  if (signal.aborted) { release(); throw new DOMException('Carregamento cancelado', 'AbortError'); }
  const texture = new Texture(image);
  texture.flipY = !flipped;
  texture.colorSpace = data ? NoColorSpace : SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = data ? LinearFilter : LinearMipmapLinearFilter;
  texture.generateMipmaps = !data;
  texture.needsUpdate = true;
  return new ImageResource(texture, blob.size, release);
}
