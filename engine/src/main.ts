import './style.css';
import { CameraJoystick } from './CameraJoystick';
import { Engine, isMobileExperience, type EngineMetrics, type TourState, type ViewState } from './Engine';
import type { LoadMode, PanoramaProgress } from './Panorama';
import type { TransitionStyle } from './WalkMath';

function required<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`A página da engine está incompleta: ${selector}`);
  return element;
}

const viewport = required<HTMLElement>('#viewport');
const metrics = required<HTMLOutputElement>('#metrics');
const quality = required<HTMLOutputElement>('#quality');
const direction = required<HTMLOutputElement>('#direction');
const walkMetrics = required<HTMLOutputElement>('#walk-metrics');
const error = required<HTMLElement>('#error');
const pointId = required<HTMLElement>('#point-id');
const pointName = required<HTMLElement>('#point-name');
const pointDescription = required<HTMLElement>('#point-description');
const route = required<HTMLElement>('.route');
const routeInfo = required<HTMLElement>('#route-info');
const walkProgress = required<HTMLProgressElement>('#walk-progress');
const travel = required<HTMLButtonElement>('#travel');
const travelLabel = required<HTMLElement>('#travel-label');
const joystickBase = required<HTMLElement>('#joystick');
const joystickThumb = required<HTMLElement>('#joystick-thumb');
const fov = required<HTMLInputElement>('#fov');
const fovValue = required<HTMLOutputElement>('#fov-value');
const sensitivity = required<HTMLInputElement>('#sensitivity');
const sensitivityValue = required<HTMLOutputElement>('#sensitivity-value');
const loadMode = required<HTMLSelectElement>('#load-mode');
const walkStyle = required<HTMLSelectElement>('#walk-style');
const walkSpeed = required<HTMLSelectElement>('#walk-speed');
const avatarVisibility = required<HTMLSelectElement>('#avatar-visibility');
const resetView = required<HTMLButtonElement>('#reset-view');

let engine: Engine | null = null;
const joystick = new CameraJoystick(joystickBase, joystickThumb, (x, y) => engine?.setJoystick(x, y));

function syncMobileExperience(): void {
  const mobile = isMobileExperience();
  document.body.classList.toggle('mobile-experience', mobile);
  if (!mobile || window.innerWidth <= window.innerHeight) joystick.reset();
}

function showMetrics(value: EngineMetrics): void {
  metrics.textContent = `${value.fps.toFixed(0)} FPS · ${value.drawingWidth} × ${value.drawingHeight} px · ${value.drawCalls} chamadas · ${value.geometries} geometrias · ${value.textures} texturas`;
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

function describeWalkStatus(value: TourState): string {
  const modeLabel = walkStyle.value === 'corridor' ? 'Corredor 3D' : 'Zoom de câmera';
  const avatarLabel = avatarVisibility.value === 'visible' ? '+ Avatar' : 'sem avatar';
  const prepLabel = value.prepareMs === null ? 'zero fotos extras' : `destino pronto em ${Math.round(value.prepareMs)} ms`;
  if (value.phase === 'walking' && value.act !== null) {
    const actLabels: Record<1 | 2 | 3, string> = {
      1: 'Ato 1/3 · impulso',
      2: 'Ato 2/3 · passagem espacial',
      3: 'Ato 3/3 · chegada ao ponto',
    };
    return `${modeLabel} ${avatarLabel} · ${actLabels[value.act]}`;
  }
  return `${modeLabel} ${avatarLabel} · ${prepLabel}`;
}

function showTour(value: TourState): void {
  const busy = value.phase !== 'idle';
  document.body.classList.toggle('is-walking', busy);
  fov.disabled = busy;
  walkStyle.disabled = busy;
  walkSpeed.disabled = busy;
  resetView.disabled = busy;
  joystickBase.setAttribute('aria-disabled', String(busy));
  if (busy) joystick.reset();

  walkProgress.hidden = value.phase !== 'walking';
  walkProgress.value = Math.round(value.progress * 100);
  walkMetrics.textContent = describeWalkStatus(value);

  pointId.textContent = value.point.id;
  pointName.textContent = value.point.name;
  pointDescription.textContent = value.point.description;
  viewport.setAttribute(
    'aria-label',
    busy
      ? `Caminhando até ${value.destination}. A câmera acompanha o avatar pelo corredor.`
      : `Panorama 360 graus de ${value.point.name}. Arraste a imagem com o dedo ou mouse, ou use o joystick no celular para orbitar ao redor do avatar.`,
  );

  route.classList.toggle('route--available', !!value.connection && value.ready && !busy);
  if (value.phase === 'loading') {
    routeInfo.textContent = `Preparando ${value.destination ?? 'o próximo ponto'}…`;
    travelLabel.textContent = 'Aguarde';
  } else if (value.phase === 'aligning') {
    routeInfo.textContent = 'Alinhando ao corredor…';
    travelLabel.textContent = 'Iniciando';
  } else if (value.phase === 'walking') {
    routeInfo.textContent = value.act === 3
      ? `Chegando a ${value.destination}`
      : `Caminhando até ${value.destination}`;
    travelLabel.textContent = 'Caminhando';
  } else if (!value.ready) {
    routeInfo.textContent = `Preparando ${value.point.id}…`;
    travelLabel.textContent = 'Aguarde';
  } else if (value.connection) {
    routeInfo.textContent = `Caminho para ${value.connection.to} · rumo ${String(value.connection.departureHeading).padStart(3, '0')}°`;
    travelLabel.textContent = `Caminhar até ${value.connection.to}`;
  } else if (value.nearestConnection) {
    routeInfo.textContent = `Sem caminho · olhe para ${value.nearestConnection.departureLabel}`;
    travelLabel.textContent = 'Sem caminho';
  } else {
    routeInfo.textContent = 'Sem ligação disponível';
    travelLabel.textContent = 'Sem caminho';
  }
  travel.setAttribute('aria-label', travelLabel.textContent ?? 'Caminhar');
  travel.disabled = !value.ready || busy || !value.connection;
}

function mount(): void {
  try {
    engine = new Engine(viewport, showMetrics, showProgress, showView, showTour);
    engine.setLoadMode(loadMode.value as LoadMode);
    engine.setSensitivity(Number(sensitivity.value));
    engine.setTransitionStyle(walkStyle.value as TransitionStyle);
    engine.setWalkSpeed(Number(walkSpeed.value));
    engine.setAvatarVisible(avatarVisibility.value === 'visible');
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
  joystick.reset();
  engine?.dispose();
  engine = null;
}

function onPageShow(event: PageTransitionEvent): void {
  if (event.persisted && !engine) mount();
}

const onFovInput = () => engine?.setFov(Number(fov.value));
const onSensitivityInput = () => engine?.setSensitivity(Number(sensitivity.value));
const onLoadModeChange = () => engine?.setLoadMode(loadMode.value as LoadMode);
const onWalkStyleChange = () => {
  engine?.setTransitionStyle(walkStyle.value as TransitionStyle);
  walkMetrics.textContent = `${walkStyle.value === 'corridor' ? 'Corredor 3D' : 'Zoom de câmera'} ${avatarVisibility.value === 'visible' ? '+ Avatar' : 'sem avatar'} · zero fotos extras`;
};
const onWalkSpeedChange = () => engine?.setWalkSpeed(Number(walkSpeed.value));
const onAvatarVisibilityChange = () => {
  engine?.setAvatarVisible(avatarVisibility.value === 'visible');
  walkMetrics.textContent = `${walkStyle.value === 'corridor' ? 'Corredor 3D' : 'Zoom de câmera'} ${avatarVisibility.value === 'visible' ? '+ Avatar' : 'sem avatar'} · zero fotos extras`;
};
const onResetView = () => engine?.resetView();

const onTravel = async (): Promise<void> => {
  if (!engine) return;
  const mountedEngine = engine;
  error.hidden = true;
  try {
    await mountedEngine.walk();
  } catch (cause) {
    if (mountedEngine.isDisposed) return;
    console.error('Falha ao caminhar para o próximo ponto:', cause);
    error.textContent = 'Não foi possível concluir o caminho. Você permanece no ponto atual; tente novamente.';
    error.hidden = false;
  }
};

const onTravelPointerDown = (event: PointerEvent): void => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  void onTravel();
};

const onTravelClick = (event: MouseEvent): void => {
  // Cliques de ponteiro já foram tratados no pointerdown; detalhe 0 cobre teclado e tecnologia assistiva.
  if (event.detail === 0) void onTravel();
};

fov.addEventListener('input', onFovInput);
sensitivity.addEventListener('input', onSensitivityInput);
loadMode.addEventListener('change', onLoadModeChange);
walkStyle.addEventListener('change', onWalkStyleChange);
walkSpeed.addEventListener('change', onWalkSpeedChange);
avatarVisibility.addEventListener('change', onAvatarVisibilityChange);
resetView.addEventListener('click', onResetView);
travel.addEventListener('pointerdown', onTravelPointerDown);
travel.addEventListener('click', onTravelClick);
window.addEventListener('resize', syncMobileExperience);
syncMobileExperience();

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
    walkStyle.removeEventListener('change', onWalkStyleChange);
    walkSpeed.removeEventListener('change', onWalkSpeedChange);
    avatarVisibility.removeEventListener('change', onAvatarVisibilityChange);
    resetView.removeEventListener('click', onResetView);
    travel.removeEventListener('pointerdown', onTravelPointerDown);
    travel.removeEventListener('click', onTravelClick);
    window.removeEventListener('resize', syncMobileExperience);
    joystick.dispose();
  });
}
