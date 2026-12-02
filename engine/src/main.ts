import './style.css';
import { Engine, type EngineMetrics, type TourState, type ViewState } from './Engine';
import type { LoadMode, PanoramaProgress } from './Panorama';
import type { PointId } from './Tour';

function required<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`A página da engine está incompleta: ${selector}`);
  return element;
}

const viewport = required<HTMLElement>('#viewport');
const metrics = required<HTMLOutputElement>('#metrics');
const quality = required<HTMLOutputElement>('#quality');
const direction = required<HTMLOutputElement>('#direction');
const error = required<HTMLElement>('#error');
const pointId = required<HTMLElement>('#point-id');
const pointName = required<HTMLElement>('#point-name');
const pointDescription = required<HTMLElement>('#point-description');
const routeInfo = required<HTMLElement>('#route-info');
const travel = required<HTMLButtonElement>('#travel');
const fov = required<HTMLInputElement>('#fov');
const fovValue = required<HTMLOutputElement>('#fov-value');
const sensitivity = required<HTMLInputElement>('#sensitivity');
const sensitivityValue = required<HTMLOutputElement>('#sensitivity-value');
const loadMode = required<HTMLSelectElement>('#load-mode');
const resetView = required<HTMLButtonElement>('#reset-view');
let engine: Engine | null = null;
let nextPoint: PointId | null = null;

function showMetrics(value: EngineMetrics): void {
  metrics.textContent = `${value.fps.toFixed(0)} FPS · ${value.drawingWidth} × ${value.drawingHeight} px · ${value.drawCalls} chamadas · ${value.geometries} geometria · ${value.textures} texturas`;
}

function showProgress(value: PanoramaProgress): void {
  if (!value.previewReady) {
    quality.textContent = `Carregando prévia do ${value.pointId}…`;
    return;
  }
  const bytes = Math.round(value.loadedBytes / 1024);
  const warning = value.failedFaces > 0 ? ` · ${value.failedFaces} face(s) sem refinamento` : '';
  quality.textContent = `${value.pointId} · prévia ${Math.round(value.previewMs ?? 0)} ms · alta resolução ${value.fullFaces}/6 faces · ${bytes} KiB de arquivos${warning}`;
}

function showView(value: ViewState): void {
  fov.value = String(Math.round(value.fov));
  fovValue.value = `${Math.round(value.fov)}°`;
  sensitivity.value = String(value.sensitivity);
  sensitivityValue.value = `${value.sensitivity.toFixed(1)}×`;
  const heading = Math.round(value.heading) % 360;
  const pitch = Math.round(value.pitch);
  direction.textContent = `${value.pointId} · rumo ${String(heading).padStart(3, '0')}° (0° = altar) · inclinação ${pitch >= 0 ? '+' : ''}${pitch}°`;
}

function showTour(value: TourState): void {
  pointId.textContent = value.point.id;
  pointName.textContent = value.point.name;
  pointDescription.textContent = value.point.description;
  viewport.setAttribute('aria-label', `Panorama 360 graus de ${value.point.name}. Arraste para olhar ao redor.`);
  nextPoint = value.connection?.to ?? null;
  if (!value.connection) {
    routeInfo.textContent = 'Sem ligação disponível';
    travel.textContent = 'Sem próximo ponto';
  } else {
    routeInfo.textContent = `${value.point.id} → ${value.connection.to} · saída ${String(value.connection.departureHeading).padStart(3, '0')}° · chegada ${String(value.connection.arrivalHeading).padStart(3, '0')}°`;
    travel.textContent = value.loading ? `Carregando ${value.connection.to}…` : `Ir para ${value.connection.to}`;
  }
  travel.disabled = !value.ready || value.loading || !value.connection;
}

function mount(): void {
  try {
    engine = new Engine(viewport, showMetrics, showProgress, showView, showTour);
    engine.setLoadMode(loadMode.value as LoadMode);
    engine.setSensitivity(Number(sensitivity.value));
    engine.start();
    error.hidden = true;
    const mountedEngine = engine;
    void mountedEngine.loadPanorama().catch((cause: unknown) => {
      if (mountedEngine.isDisposed) return;
      console.error('Falha ao carregar P0:', cause);
      error.textContent = 'Não foi possível carregar o panorama P0. Recarregue a página para tentar novamente.';
      error.hidden = false;
    });
  } catch (cause) {
    console.error('Falha ao iniciar a Católico360 Engine:', cause);
    engine?.dispose();
    engine = null;
    error.textContent = 'Não foi possível iniciar a cena 3D. Verifique se este navegador oferece WebGL 2.';
    error.hidden = false;
    metrics.textContent = 'Cena indisponível';
  }
}

function unmount(): void {
  engine?.dispose();
  engine = null;
}

function onPageShow(event: PageTransitionEvent): void {
  if (event.persisted && !engine) mount();
}

const onFovInput = () => engine?.setFov(Number(fov.value));
const onSensitivityInput = () => engine?.setSensitivity(Number(sensitivity.value));
const onLoadModeChange = () => engine?.setLoadMode(loadMode.value as LoadMode);
const onResetView = () => engine?.resetView();
const onTravel = async (): Promise<void> => {
  if (!nextPoint || !engine) return;
  const mountedEngine = engine;
  const destination = nextPoint;
  error.hidden = true;
  try {
    await mountedEngine.navigate(destination);
  } catch (cause) {
    if (mountedEngine.isDisposed) return;
    console.error(`Falha ao carregar ${destination}:`, cause);
    error.textContent = `Não foi possível abrir ${destination}. Tente novamente.`;
    error.hidden = false;
  }
};

fov.addEventListener('input', onFovInput);
sensitivity.addEventListener('input', onSensitivityInput);
loadMode.addEventListener('change', onLoadModeChange);
resetView.addEventListener('click', onResetView);
travel.addEventListener('click', onTravel);

mount();
window.addEventListener('pagehide', unmount);
window.addEventListener('pageshow', onPageShow);

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unmount();
    window.removeEventListener('pagehide', unmount);
    window.removeEventListener('pageshow', onPageShow);
    fov.removeEventListener('input', onFovInput);
    sensitivity.removeEventListener('input', onSensitivityInput);
    loadMode.removeEventListener('change', onLoadModeChange);
    resetView.removeEventListener('click', onResetView);
    travel.removeEventListener('click', onTravel);
  });
}
