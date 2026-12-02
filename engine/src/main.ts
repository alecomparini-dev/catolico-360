import './style.css';
import { Engine, type EngineMetrics } from './Engine';

const viewport = document.querySelector<HTMLElement>('#viewport');
const metrics = document.querySelector<HTMLOutputElement>('#metrics');
const error = document.querySelector<HTMLElement>('#error');

if (!viewport || !metrics || !error) {
  throw new Error('A página da engine está incompleta.');
}

const viewportElement = viewport;
const metricsElement = metrics;
const errorElement = error;
let engine: Engine | null = null;

function showMetrics(value: EngineMetrics): void {
  metricsElement.textContent = `${value.fps.toFixed(0)} FPS · ${value.drawingWidth} × ${value.drawingHeight} px · ${value.drawCalls} draw call · ${value.geometries} geometria · ${value.textures} textura`;
}

function mount(): void {
  try {
    engine = new Engine(viewportElement, showMetrics);
    engine.start();
    errorElement.hidden = true;
  } catch (cause) {
    console.error('Falha ao iniciar a Católico360 Engine:', cause);
    errorElement.textContent = 'Não foi possível iniciar a cena 3D. Verifique se este navegador oferece WebGL 2.';
    errorElement.hidden = false;
    metricsElement.textContent = 'Cena indisponível';
  }
}

function unmount(): void {
  engine?.dispose();
  engine = null;
}

function onPageShow(event: PageTransitionEvent): void {
  if (event.persisted && !engine) mount();
}

mount();
window.addEventListener('pagehide', unmount);
window.addEventListener('pageshow', onPageShow);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unmount();
    window.removeEventListener('pagehide', unmount);
    window.removeEventListener('pageshow', onPageShow);
  });
}
