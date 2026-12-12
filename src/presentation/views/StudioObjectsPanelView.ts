import type {
  IStudioInteractiveObjectsPort,
  StudioInteractiveObjectsSnapshot,
} from '@application/dtos/StudioInteractiveObjectsDTO';
import type {
  IStudioObjectsPort,
  ObjectCreateTool,
  ObjectEditToolMode,
  StudioObjectsSnapshot,
} from '@application/dtos/StudioObjectsDTO';
import type { InteractiveObjectConfig } from '@domain/entities/InteractiveObject';
import type {
  ObjectPivotMode,
  SceneObjectConfig,
  SceneObjectKind,
  SilhouetteExtrudeMode,
} from '@domain/entities/OccluderBlock';
import {
  CUSTOM_3D_OBJECT_CATALOG,
  filterCustomObjectCatalog,
  findCustomObjectCatalogEntryByKind,
} from '@domain/value-objects/CustomObjectCatalog';

const KIND_LABELS: Record<SceneObjectKind, string> = {
  box: 'Caixa',
  cylinder: 'Cilindro',
  sphere: 'Esfera',
  wedge: 'Rampa',
  wall: 'Parede',
  prism: 'Polígono',
  silhouette: 'Silhueta',
};

function formatObjectOption(obj: SceneObjectConfig): string {
  const flags: string[] = [];
  if (!obj.visible) flags.push('Oculto');
  if (obj.locked) flags.push('Travado');
  if (!obj.occlude) flags.push('Sem oclusão');
  if (!obj.collide) flags.push('Sem colisão');
  const suffix = flags.length > 0 ? ` [${flags.join(', ')}]` : '';
  const interKind = (obj as Partial<InteractiveObjectConfig>).interactionKind;
  const catalogEntry = findCustomObjectCatalogEntryByKind(interKind);
  const kindLabel = catalogEntry
    ? `${catalogEntry.icon} ${catalogEntry.shortName}`
    : KIND_LABELS[obj.geometry.kind];
  return `${obj.name} (${kindLabel})${suffix}`;
}

function setInputValueIfIdle(input: HTMLInputElement | null, value: string): void {
  if (!input) return;
  if (document.activeElement === input) return;
  if (input.value !== value) {
    input.value = value;
  }
}

export class StudioObjectsPanelView {
  private readonly doc: Document;
  private unsubscribe: (() => void) | null = null;
  private latestSnapshot: StudioObjectsSnapshot | StudioInteractiveObjectsSnapshot | null = null;
  private activePort: IStudioObjectsPort | null = null;
  private activeInteractivePort: IStudioInteractiveObjectsPort | null = null;
  private customSearchQuery = '';
  private domBound = false;

  constructor(doc: Document = document) {
    this.doc = doc;
  }

  bind(port: IStudioObjectsPort): void {
    this.setPort(port, null);
  }

  bindInteractive(port: IStudioInteractiveObjectsPort): void {
    this.setPort(port as unknown as IStudioObjectsPort, port);
  }

  private setPort(
    port: IStudioObjectsPort,
    interactivePort: IStudioInteractiveObjectsPort | null,
  ): void {
    this.unsubscribe?.();
    this.activePort = port;
    this.activeInteractivePort = interactivePort;

    if (!this.domBound) {
      this.domBound = true;
      this.bindDomEvents();
    }

    if (interactivePort) {
      this.unsubscribe = interactivePort.subscribe((snapshot) => this.render(snapshot));
    } else {
      this.unsubscribe = port.subscribe((snapshot) => this.render(snapshot));
    }
  }

  private bindDomEvents(): void {
    const port: IStudioObjectsPort = {
      getStateSnapshot: () => this.activePort!.getStateSnapshot(),
      subscribe: (l) => this.activePort!.subscribe(l),
      setCreateTool: (t) => this.activePort?.setCreateTool(t),
      setEditTool: (m) => this.activePort?.setEditTool(m),
      toggleGizmoSpace: () => this.activePort?.toggleGizmoSpace(),
      toggleCameraMode: () => this.activePort?.toggleCameraMode(),
      focusTopDownCamera: () => this.activePort?.focusTopDownCamera(),
      setMinimapVisible: (v) => this.activePort?.setMinimapVisible(v),
      toggleMinimapVisible: () => this.activePort?.toggleMinimapVisible(),
      setPreviewEnabled: (e) => this.activePort?.setPreviewEnabled(e),
      setPreviewOpacity: (o) => this.activePort?.setPreviewOpacity(o),
      setOccludersEnabled: (e) => this.activePort?.setOccludersEnabled(e),
      selectObject: (i) => this.activePort?.selectObject(i),
      updateSelectedObject: (p, r) => this.activePort?.updateSelectedObject(p, r),
      nudgeSelectedRadial: (d) => this.activePort?.nudgeSelectedRadial(d),
      snapSelectedToFloor: () => this.activePort?.snapSelectedToFloor(),
      duplicateSelected: () => this.activePort?.duplicateSelected(),
      removeSelected: () => this.activePort?.removeSelected(),
      removeLastHoleFromSelected: () => this.activePort?.removeLastHoleFromSelected(),
      clearAllObjects: () => this.activePort?.clearAllObjects(),
      undo: () => this.activePort?.undo(),
      redo: () => this.activePort?.redo(),
      undoPendingPoint: () => this.activePort?.undoPendingPoint(),
      commitPendingDrawing: () => this.activePort?.commitPendingDrawing() ?? false,
    };

    const $ = <T extends HTMLElement>(id: string): T | null =>
      this.doc.getElementById(id) as T | null;

    // 1. Creation tools grid
    const createButtons = Array.from(
      this.doc.querySelectorAll<HTMLButtonElement>('[data-obj-create-tool]'),
    );
    for (const btn of createButtons) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tool = btn.dataset.objCreateTool as ObjectCreateTool | undefined;
        if (!tool) return;
        const cur = this.latestSnapshot?.createTool;
        port.setCreateTool(cur === tool ? 'select' : tool);
      });
    }

    // 1B. Custom 3D Objects catalog search input
    $<HTMLInputElement>('custom-lib-search-input')?.addEventListener('input', (e) => {
      this.customSearchQuery = (e.target as HTMLInputElement).value;
      if (this.latestSnapshot) {
        this.renderCustomCatalog(this.latestSnapshot.createTool);
      }
    });

    // Pending drawing controls
    $<HTMLButtonElement>('obj-undo-point-btn')?.addEventListener('click', () =>
      port.undoPendingPoint(),
    );
    $<HTMLButtonElement>('obj-commit-draw-btn')?.addEventListener('click', () =>
      port.commitPendingDrawing(),
    );
    $<HTMLButtonElement>('obj-cancel-draw-btn')?.addEventListener('click', () =>
      port.setCreateTool('select'),
    );

    // 2. Edit / Gizmo toolbar
    const editButtons = Array.from(
      this.doc.querySelectorAll<HTMLButtonElement>('[data-obj-edit-tool]'),
    );
    for (const btn of editButtons) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mode = btn.dataset.objEditTool as ObjectEditToolMode | undefined;
        if (mode) port.setEditTool(mode);
      });
    }

    $<HTMLButtonElement>('obj-gizmo-space-btn')?.addEventListener('click', () =>
      port.toggleGizmoSpace(),
    );
    $<HTMLButtonElement>('obj-snap-floor-btn')?.addEventListener('click', () =>
      port.snapSelectedToFloor(),
    );
    $<HTMLButtonElement>('obj-duplicate-btn')?.addEventListener('click', () =>
      port.duplicateSelected(),
    );
    $<HTMLButtonElement>('obj-undo-btn')?.addEventListener('click', () => port.undo());
    $<HTMLButtonElement>('obj-redo-btn')?.addEventListener('click', () => port.redo());
    $<HTMLButtonElement>('obj-remove-btn')?.addEventListener('click', () => port.removeSelected());
    $<HTMLButtonElement>('obj-clear-all-btn')?.addEventListener('click', () =>
      port.clearAllObjects(),
    );

    // 3. Spatial View controls (Free 3D Orbit + Top-Down + Minimap)
    $<HTMLButtonElement>('obj-camera-mode-btn')?.addEventListener('click', () =>
      port.toggleCameraMode(),
    );
    $<HTMLButtonElement>('obj-camera-topdown-btn')?.addEventListener('click', () =>
      port.focusTopDownCamera(),
    );
    $<HTMLButtonElement>('obj-minimap-toggle-btn')?.addEventListener('click', () =>
      port.toggleMinimapVisible(),
    );
    $<HTMLButtonElement>('studio-minimap-close-btn')?.addEventListener('click', () =>
      port.setMinimapVisible(false),
    );

    // 4. Object list & metadata
    $<HTMLSelectElement>('occluder-select')?.addEventListener('change', (e) => {
      const idx = parseInt((e.target as HTMLSelectElement).value, 10);
      if (!Number.isNaN(idx)) port.selectObject(idx);
    });

    $<HTMLInputElement>('obj-name-input')?.addEventListener('change', (e) => {
      const name = (e.target as HTMLInputElement).value.trim();
      if (name) port.updateSelectedObject({ name });
    });

    $<HTMLButtonElement>('obj-toggle-visible-btn')?.addEventListener('click', () => {
      const sel = this.getSelectedObject();
      if (sel) port.updateSelectedObject({ visible: !sel.visible });
    });

    $<HTMLButtonElement>('obj-toggle-lock-btn')?.addEventListener('click', () => {
      const sel = this.getSelectedObject();
      if (sel) port.updateSelectedObject({ locked: !sel.locked });
    });

    $<HTMLInputElement>('obj-occlude-check')?.addEventListener('change', (e) => {
      port.updateSelectedObject({ occlude: (e.target as HTMLInputElement).checked });
    });

    $<HTMLInputElement>('obj-collide-check')?.addEventListener('change', (e) => {
      port.updateSelectedObject({ collide: (e.target as HTMLInputElement).checked });
    });

    $<HTMLInputElement>('obj-clearance-slider')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      if (Number.isFinite(val)) port.updateSelectedObject({ clearanceScale: val }, false);
    });
    $<HTMLInputElement>('obj-clearance-slider')?.addEventListener('change', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      if (Number.isFinite(val)) port.updateSelectedObject({ clearanceScale: val }, true);
    });

    // 5. Universal Transform 3D inputs
    const bindNumber = (
      id: string,
      onValue: (num: number, commit: boolean) => void,
    ): void => {
      const el = $<HTMLInputElement>(id);
      if (!el) return;
      el.addEventListener('input', () => {
        const num = parseFloat(el.value);
        if (Number.isFinite(num)) onValue(num, false);
      });
      el.addEventListener('change', () => {
        const num = parseFloat(el.value);
        if (Number.isFinite(num)) onValue(num, true);
      });
    };

    bindNumber('obj-pos-x', (x, c) => port.updateSelectedObject({ transform: { position: { x } } }, c));
    bindNumber('obj-pos-y', (y, c) => port.updateSelectedObject({ transform: { position: { y } } }, c));
    bindNumber('obj-pos-z', (z, c) => port.updateSelectedObject({ transform: { position: { z } } }, c));

    bindNumber('obj-rot-yaw', (yaw, c) =>
      port.updateSelectedObject({ transform: { rotation: { yaw } } }, c),
    );
    bindNumber('obj-rot-pitch', (pitch, c) =>
      port.updateSelectedObject({ transform: { rotation: { pitch } } }, c),
    );
    bindNumber('obj-rot-roll', (roll, c) =>
      port.updateSelectedObject({ transform: { rotation: { roll } } }, c),
    );

    bindNumber('obj-scale-x', (x, c) => port.updateSelectedObject({ transform: { scale: { x } } }, c));
    bindNumber('obj-scale-y', (y, c) => port.updateSelectedObject({ transform: { scale: { y } } }, c));
    bindNumber('obj-scale-z', (z, c) => port.updateSelectedObject({ transform: { scale: { z } } }, c));

    $<HTMLSelectElement>('obj-pivot-select')?.addEventListener('change', (e) => {
      const pivot = (e.target as HTMLSelectElement).value as ObjectPivotMode;
      port.updateSelectedObject({ transform: { pivot } });
    });

    // Radial depth nudge quick buttons
    $<HTMLButtonElement>('obj-radial-near-btn')?.addEventListener('click', () =>
      port.nudgeSelectedRadial(-15),
    );
    $<HTMLButtonElement>('obj-radial-far-btn')?.addEventListener('click', () =>
      port.nudgeSelectedRadial(15),
    );

    // 6. Shape-specific geometry sliders/inputs
    bindNumber('obj-box-w', (width, c) => port.updateSelectedObject({ geometry: { width } }, c));
    bindNumber('obj-box-h', (height, c) => port.updateSelectedObject({ geometry: { height } }, c));
    bindNumber('obj-box-d', (depth, c) => port.updateSelectedObject({ geometry: { depth } }, c));

    bindNumber('obj-cyl-rtop', (radiusTop, c) =>
      port.updateSelectedObject({ geometry: { radiusTop } }, c),
    );
    bindNumber('obj-cyl-rbot', (radiusBottom, c) =>
      port.updateSelectedObject({ geometry: { radiusBottom } }, c),
    );
    bindNumber('obj-cyl-h', (height, c) => port.updateSelectedObject({ geometry: { height } }, c));
    bindNumber('obj-cyl-seg', (radialSegments, c) =>
      port.updateSelectedObject({ geometry: { radialSegments } }, c),
    );

    bindNumber('obj-sphere-r', (radius, c) => port.updateSelectedObject({ geometry: { radius } }, c));

    bindNumber('obj-wall-h', (height, c) => port.updateSelectedObject({ geometry: { height } }, c));
    bindNumber('obj-wall-t', (thickness, c) =>
      port.updateSelectedObject({ geometry: { thickness } }, c),
    );
    bindNumber('obj-wall-base', (baseOffset, c) =>
      port.updateSelectedObject({ geometry: { baseOffset } }, c),
    );

    bindNumber('obj-prism-h', (height, c) => port.updateSelectedObject({ geometry: { height } }, c));
    bindNumber('obj-prism-base', (baseOffset, c) =>
      port.updateSelectedObject({ geometry: { baseOffset } }, c),
    );

    // Silhouette 2.0 controls
    $<HTMLButtonElement>('obj-sil-lock-btn')?.addEventListener('click', () => {
      const sel = this.getSelectedObject();
      if (sel && sel.geometry.kind === 'silhouette') {
        port.updateSelectedObject({ geometry: { lockToPhoto: !sel.geometry.lockToPhoto } });
      }
    });

    bindNumber('obj-sil-dist', (distance, c) =>
      port.updateSelectedObject({ geometry: { distance } }, c),
    );
    bindNumber('obj-sil-thick', (thickness, c) =>
      port.updateSelectedObject({ geometry: { thickness } }, c),
    );
    $<HTMLSelectElement>('obj-sil-extrude')?.addEventListener('change', (e) => {
      const extrudeMode = (e.target as HTMLSelectElement).value as SilhouetteExtrudeMode;
      port.updateSelectedObject({ geometry: { extrudeMode } });
    });
    bindNumber('obj-sil-yaw', (yawDeg, c) =>
      port.updateSelectedObject({ geometry: { yawDeg } }, c),
    );
    bindNumber('obj-sil-pitch', (pitchDeg, c) =>
      port.updateSelectedObject({ geometry: { pitchDeg } }, c),
    );

    $<HTMLButtonElement>('obj-sil-add-hole-btn')?.addEventListener('click', () => {
      const cur = this.latestSnapshot?.createTool;
      port.setCreateTool(cur === 'silhouette-hole' ? 'select' : 'silhouette-hole');
    });
    $<HTMLButtonElement>('obj-sil-remove-hole-btn')?.addEventListener('click', () =>
      port.removeLastHoleFromSelected(),
    );

    // 7. Global calibration & occlusion toggles
    $<HTMLInputElement>('toggle-occluder-preview')?.addEventListener('change', (e) => {
      port.setPreviewEnabled((e.target as HTMLInputElement).checked);
    });
    $<HTMLInputElement>('obj-preview-opacity-slider')?.addEventListener('input', (e) => {
      const pct = parseFloat((e.target as HTMLInputElement).value);
      if (Number.isFinite(pct)) port.setPreviewOpacity(pct / 100);
    });
    $<HTMLInputElement>('toggle-occluder-enabled')?.addEventListener('change', (e) => {
      port.setOccludersEnabled((e.target as HTMLInputElement).checked);
    });

    // 8. Interactive Object specific controls (shown only in Interações tab)
    $<HTMLInputElement>('inter-enabled-check')?.addEventListener('change', (e) => {
      this.activeInteractivePort?.updateSelectedInteraction({
        enabled: (e.target as HTMLInputElement).checked,
      });
    });
    $<HTMLInputElement>('inter-radius-slider')?.addEventListener('input', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      if (Number.isFinite(val)) {
        this.activeInteractivePort?.updateSelectedInteraction({ approachRadius: val }, false);
      }
    });
    $<HTMLInputElement>('inter-radius-slider')?.addEventListener('change', (e) => {
      const val = parseFloat((e.target as HTMLInputElement).value);
      if (Number.isFinite(val)) {
        this.activeInteractivePort?.updateSelectedInteraction({ approachRadius: val }, true);
      }
    });
    $<HTMLInputElement>('inter-kind-input')?.addEventListener('change', (e) => {
      const kind = (e.target as HTMLInputElement).value.trim();
      this.activeInteractivePort?.updateSelectedInteraction({
        interactionKind: kind || 'generic',
      });
    });
    $<HTMLInputElement>('toggle-inter-subtle-highlight')?.addEventListener('change', (e) => {
      this.activeInteractivePort?.setShowSubtleHighlight(
        (e.target as HTMLInputElement).checked,
      );
    });
  }

  dispose(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private getSelectedObject(): SceneObjectConfig | null {
    const snap = this.latestSnapshot;
    if (!snap || snap.selectedIndex < 0 || snap.selectedIndex >= snap.objects.length) return null;
    return snap.objects[snap.selectedIndex];
  }

  private render(snap: StudioObjectsSnapshot | StudioInteractiveObjectsSnapshot): void {
    this.latestSnapshot = snap;
    const isInteractive = this.activeInteractivePort !== null;
    const $ = <T extends HTMLElement>(id: string): T | null =>
      this.doc.getElementById(id) as T | null;

    // Show searchable Custom 3D Objects library inside the Interações panel
    const customLibGroup = $('custom-objects-library-group');
    if (customLibGroup) {
      customLibGroup.hidden = !isInteractive;
    }
    if (isInteractive) {
      this.renderCustomCatalog(snap.createTool);
    }

    const createTitleEl = $('obj-create-title');
    if (createTitleEl) {
      createTitleEl.textContent = isInteractive ? 'Criar Zona de Interação' : 'Criar Objeto 3D';
    }
    const selectedTitleEl = $('obj-selected-title');
    if (selectedTitleEl) {
      selectedTitleEl.textContent = isInteractive ? 'Interação Selecionada' : 'Objeto Selecionado';
    }

    const interHighlightRow = $('inter-highlight-toggle-row');
    if (interHighlightRow) {
      interHighlightRow.hidden = !isInteractive;
    }
    if (isInteractive) {
      const interHighlightCheck = $<HTMLInputElement>('toggle-inter-subtle-highlight');
      if (interHighlightCheck) {
        interHighlightCheck.checked =
          (snap as StudioInteractiveObjectsSnapshot).showSubtleHighlight !== false;
      }
    }

    // Status message
    const statusEl = $('occluder-status');
    if (statusEl) statusEl.textContent = snap.statusMessage;

    // Creation tool active states
    this.doc.querySelectorAll<HTMLButtonElement>('[data-obj-create-tool]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.objCreateTool === snap.createTool);
    });

    // Pending drawing bar visibility
    const isDrawing = snap.createTool !== 'select';
    const pendingBar = $('obj-pending-actions');
    if (pendingBar) {
      pendingBar.hidden = !isDrawing;
    }
    const minNeeded = snap.createTool === 'wall' ? 2 : 3;
    const commitBtn = $<HTMLButtonElement>('obj-commit-draw-btn');
    if (commitBtn) {
      const canCommit =
        (snap.createTool === 'wall' ||
          snap.createTool === 'prism' ||
          snap.createTool === 'silhouette-4pt' ||
          snap.createTool === 'silhouette-1pt' ||
          snap.createTool === 'silhouette-free' ||
          snap.createTool === 'silhouette-hole') &&
        snap.pendingCount >= minNeeded;
      commitBtn.disabled = !canCommit;
    }
    const undoPtBtn = $<HTMLButtonElement>('obj-undo-point-btn');
    if (undoPtBtn) {
      undoPtBtn.disabled = snap.pendingCount === 0 && snap.pendingAnchorCount === 0;
    }

    // Edit toolbar
    this.doc.querySelectorAll<HTMLButtonElement>('[data-obj-edit-tool]').forEach((btn) => {
      btn.classList.toggle(
        'is-active',
        snap.createTool === 'select' && btn.dataset.objEditTool === snap.editTool,
      );
    });

    const spaceBtn = $<HTMLButtonElement>('obj-gizmo-space-btn');
    if (spaceBtn) {
      spaceBtn.textContent = snap.gizmoSpace === 'local' ? 'Eixo: Local' : 'Eixo: Mundo';
    }

    const camBtn = $<HTMLButtonElement>('obj-camera-mode-btn');
    if (camBtn) {
      const free = snap.cameraMode === 'free3d';
      camBtn.classList.toggle('is-active', free);
      camBtn.textContent = free ? 'Voltar 360° (V)' : 'Órbita 3D (V)';
    }

    const minimapBtn = $<HTMLButtonElement>('obj-minimap-toggle-btn');
    if (minimapBtn) {
      minimapBtn.classList.toggle('is-active', snap.minimapVisible);
    }

    const hasSel = snap.selectedIndex >= 0 && snap.selectedIndex < snap.objects.length;
    const sel = hasSel ? snap.objects[snap.selectedIndex] : null;

    const setDisabled = (id: string, disabled: boolean) => {
      const el = $<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>(id);
      if (el) el.disabled = disabled;
    };

    setDisabled('obj-undo-btn', !snap.canUndo);
    setDisabled('obj-redo-btn', !snap.canRedo);
    setDisabled('obj-snap-floor-btn', !hasSel || Boolean(sel?.locked));
    setDisabled('obj-duplicate-btn', !hasSel);
    setDisabled('obj-remove-btn', !hasSel);
    setDisabled('obj-clear-all-btn', snap.objects.length === 0);

    // Object dropdown list
    const selectEl = $<HTMLSelectElement>('occluder-select');
    if (selectEl) {
      selectEl.innerHTML = '';
      if (snap.objects.length === 0) {
        const opt = this.doc.createElement('option');
        opt.value = '-1';
        opt.textContent = 'Nenhum objeto criado';
        selectEl.appendChild(opt);
        selectEl.disabled = true;
      } else {
        selectEl.disabled = false;
        snap.objects.forEach((obj, idx) => {
          const opt = this.doc.createElement('option');
          opt.value = String(idx);
          opt.textContent = formatObjectOption(obj);
          selectEl.appendChild(opt);
        });
        selectEl.value = String(snap.selectedIndex);
      }
    }

    // Selected object inspector card
    const inspectorCard = $('obj-selected-inspector');
    if (inspectorCard) {
      inspectorCard.hidden = !sel;
    }

    if (sel) {
      setInputValueIfIdle($<HTMLInputElement>('obj-name-input'), sel.name);

      const visBtn = $<HTMLButtonElement>('obj-toggle-visible-btn');
      if (visBtn) {
        visBtn.textContent = sel.visible ? 'Visível' : 'Oculto';
        visBtn.classList.toggle('is-active', sel.visible);
      }

      const lockBtn = $<HTMLButtonElement>('obj-toggle-lock-btn');
      if (lockBtn) {
        lockBtn.textContent = sel.locked ? 'Travado' : 'Livre';
        lockBtn.classList.toggle('is-active', sel.locked);
      }

      const occludeCheck = $<HTMLInputElement>('obj-occlude-check');
      if (occludeCheck) occludeCheck.checked = sel.occlude;

      const collideCheck = $<HTMLInputElement>('obj-collide-check');
      if (collideCheck) collideCheck.checked = sel.collide;

      const clearSlider = $<HTMLInputElement>('obj-clearance-slider');
      if (clearSlider) clearSlider.value = String(sel.clearanceScale);
      const clearVal = $('obj-clearance-value');
      if (clearVal) clearVal.textContent = `${Math.round(sel.clearanceScale * 100)}%`;

      // Interactive-only inspector fields
      const interSection = $('obj-interaction-section');
      if (interSection) {
        interSection.hidden = !isInteractive;
      }
      if (isInteractive) {
        const interSel = sel as InteractiveObjectConfig;
        const interEnabled = $<HTMLInputElement>('inter-enabled-check');
        if (interEnabled) interEnabled.checked = interSel.enabled !== false;

        const radius = Math.round(interSel.approachRadius ?? 90);
        const radiusSlider = $<HTMLInputElement>('inter-radius-slider');
        if (radiusSlider) radiusSlider.value = String(radius);
        const radiusVal = $('inter-radius-value');
        if (radiusVal) radiusVal.textContent = `${radius} cm`;

        setInputValueIfIdle(
          $<HTMLInputElement>('inter-kind-input'),
          interSel.interactionKind ?? 'generic',
        );
      }

      // Universal Transform section (disabled when photo-locked silhouette)
      const isPhotoLocked = sel.geometry.kind === 'silhouette' && sel.geometry.lockToPhoto;
      const transformSection = $('obj-transform-section');
      if (transformSection) {
        transformSection.hidden = isPhotoLocked;
      }

      if (!isPhotoLocked) {
        setInputValueIfIdle($<HTMLInputElement>('obj-pos-x'), String(Math.round(sel.transform.position.x * 10) / 10));
        setInputValueIfIdle($<HTMLInputElement>('obj-pos-y'), String(Math.round(sel.transform.position.y * 10) / 10));
        setInputValueIfIdle($<HTMLInputElement>('obj-pos-z'), String(Math.round(sel.transform.position.z * 10) / 10));

        setInputValueIfIdle($<HTMLInputElement>('obj-rot-yaw'), String(Math.round(sel.transform.rotation.yaw * 10) / 10));
        setInputValueIfIdle($<HTMLInputElement>('obj-rot-pitch'), String(Math.round(sel.transform.rotation.pitch * 10) / 10));
        setInputValueIfIdle($<HTMLInputElement>('obj-rot-roll'), String(Math.round(sel.transform.rotation.roll * 10) / 10));

        setInputValueIfIdle($<HTMLInputElement>('obj-scale-x'), String(Math.round(sel.transform.scale.x * 100) / 100));
        setInputValueIfIdle($<HTMLInputElement>('obj-scale-y'), String(Math.round(sel.transform.scale.y * 100) / 100));
        setInputValueIfIdle($<HTMLInputElement>('obj-scale-z'), String(Math.round(sel.transform.scale.z * 100) / 100));

        const pivotSel = $<HTMLSelectElement>('obj-pivot-select');
        if (pivotSel) pivotSel.value = sel.transform.pivot;
      }

      // Show only the matching geometry panel
      const panels: Array<{ id: string; match: boolean }> = [
        { id: 'obj-geom-box', match: sel.geometry.kind === 'box' || sel.geometry.kind === 'wedge' },
        { id: 'obj-geom-cylinder', match: sel.geometry.kind === 'cylinder' },
        { id: 'obj-geom-sphere', match: sel.geometry.kind === 'sphere' },
        { id: 'obj-geom-wall', match: sel.geometry.kind === 'wall' },
        { id: 'obj-geom-prism', match: sel.geometry.kind === 'prism' },
        { id: 'obj-geom-silhouette', match: sel.geometry.kind === 'silhouette' },
      ];
      for (const p of panels) {
        const el = $(p.id);
        if (el) el.hidden = !p.match;
      }

      const g = sel.geometry;
      if (g.kind === 'box' || g.kind === 'wedge') {
        setInputValueIfIdle($<HTMLInputElement>('obj-box-w'), String(Math.round(g.width)));
        setInputValueIfIdle($<HTMLInputElement>('obj-box-h'), String(Math.round(g.height)));
        setInputValueIfIdle($<HTMLInputElement>('obj-box-d'), String(Math.round(g.depth)));
      } else if (g.kind === 'cylinder') {
        setInputValueIfIdle($<HTMLInputElement>('obj-cyl-rtop'), String(Math.round(g.radiusTop)));
        setInputValueIfIdle($<HTMLInputElement>('obj-cyl-rbot'), String(Math.round(g.radiusBottom)));
        setInputValueIfIdle($<HTMLInputElement>('obj-cyl-h'), String(Math.round(g.height)));
        setInputValueIfIdle($<HTMLInputElement>('obj-cyl-seg'), String(g.radialSegments));
      } else if (g.kind === 'sphere') {
        setInputValueIfIdle($<HTMLInputElement>('obj-sphere-r'), String(Math.round(g.radius)));
      } else if (g.kind === 'wall') {
        setInputValueIfIdle($<HTMLInputElement>('obj-wall-h'), String(Math.round(g.height)));
        setInputValueIfIdle($<HTMLInputElement>('obj-wall-t'), String(Math.round(g.thickness)));
        setInputValueIfIdle($<HTMLInputElement>('obj-wall-base'), String(Math.round(g.baseOffset)));
      } else if (g.kind === 'prism') {
        setInputValueIfIdle($<HTMLInputElement>('obj-prism-h'), String(Math.round(g.height)));
        setInputValueIfIdle($<HTMLInputElement>('obj-prism-base'), String(Math.round(g.baseOffset)));
      } else if (g.kind === 'silhouette') {
        const lockPhotoBtn = $<HTMLButtonElement>('obj-sil-lock-btn');
        if (lockPhotoBtn) {
          lockPhotoBtn.textContent = g.lockToPhoto
            ? '🔒 Travado na Foto (Clique p/ Soltar no Mundo)'
            : '🔓 Solto no Mundo 3D (Clique p/ Travar na Foto)';
          lockPhotoBtn.classList.toggle('is-active', g.lockToPhoto);
        }

        const silDist = $<HTMLInputElement>('obj-sil-dist');
        if (silDist) silDist.value = String(Math.round(g.distance));
        const silDistVal = $('obj-sil-dist-val');
        if (silDistVal) silDistVal.textContent = String(Math.round(g.distance));

        const silThick = $<HTMLInputElement>('obj-sil-thick');
        if (silThick) silThick.value = String(Math.round(g.thickness));
        const silThickVal = $('obj-sil-thick-val');
        if (silThickVal) silThickVal.textContent = String(Math.round(g.thickness));

        const silExt = $<HTMLSelectElement>('obj-sil-extrude');
        if (silExt) silExt.value = g.extrudeMode;

        const silYaw = $<HTMLInputElement>('obj-sil-yaw');
        if (silYaw) silYaw.value = String(Math.round(g.yawDeg));
        const silYawVal = $('obj-sil-yaw-val');
        if (silYawVal) silYawVal.textContent = `${Math.round(g.yawDeg)}°`;

        const silPitch = $<HTMLInputElement>('obj-sil-pitch');
        if (silPitch) silPitch.value = String(Math.round(g.pitchDeg));
        const silPitchVal = $('obj-sil-pitch-val');
        if (silPitchVal) silPitchVal.textContent = `${Math.round(g.pitchDeg)}°`;

        const holeCount = g.holes?.length ?? 0;
        const holeCountEl = $('obj-sil-hole-count');
        if (holeCountEl) {
          holeCountEl.textContent =
            holeCount === 0 ? 'Nenhum vão recortado' : `${holeCount} vão(s) recortado(s)`;
        }
        const addHoleBtn = $<HTMLButtonElement>('obj-sil-add-hole-btn');
        if (addHoleBtn) {
          addHoleBtn.classList.toggle('is-active', snap.createTool === 'silhouette-hole');
          addHoleBtn.disabled = !g.lockToPhoto;
        }
        const remHoleBtn = $<HTMLButtonElement>('obj-sil-remove-hole-btn');
        if (remHoleBtn) remHoleBtn.disabled = holeCount === 0;
      }
    }

    // Global visualization switches
    const prevCheck = $<HTMLInputElement>('toggle-occluder-preview');
    if (prevCheck) prevCheck.checked = snap.previewEnabled;
    const prevOp = $<HTMLInputElement>('obj-preview-opacity-slider');
    if (prevOp) prevOp.value = String(Math.round(snap.previewOpacity * 100));
    const prevOpVal = $('obj-preview-opacity-val');
    if (prevOpVal) prevOpVal.textContent = `${Math.round(snap.previewOpacity * 100)}%`;
    const enCheck = $<HTMLInputElement>('toggle-occluder-enabled');
    if (enCheck) enCheck.checked = snap.occludersEnabled;
  }

  private renderCustomCatalog(activeCreateTool: ObjectCreateTool): void {
    const cardsContainer = this.doc.getElementById('custom-lib-cards');
    const countBadge = this.doc.getElementById('custom-lib-count-badge');
    if (!cardsContainer) return;

    const total = CUSTOM_3D_OBJECT_CATALOG.length;
    if (countBadge) {
      countBadge.textContent = String(total);
    }

    const filtered = filterCustomObjectCatalog(this.customSearchQuery);
    cardsContainer.innerHTML = '';

    if (filtered.length === 0) {
      const empty = this.doc.createElement('p');
      empty.className = 'panel-hint';
      empty.textContent = 'Nenhum objeto 3D encontrado para esta busca.';
      cardsContainer.appendChild(empty);
      return;
    }

    for (const entry of filtered) {
      const isActive = activeCreateTool === entry.createTool;
      const cardBtn = this.doc.createElement('button');
      cardBtn.type = 'button';
      cardBtn.className = `custom-lib-card${isActive ? ' is-active' : ''}`;
      cardBtn.setAttribute('role', 'listitem');
      cardBtn.setAttribute('aria-pressed', String(isActive));
      cardBtn.innerHTML = `
        <div class="custom-lib-card-top">
          <span class="custom-lib-icon" aria-hidden="true">${entry.icon}</span>
          <div class="custom-lib-meta">
            <strong class="custom-lib-name">${entry.name}</strong>
            <span class="custom-lib-tags">${entry.categoryLabel} • ${entry.dimensionsCm.width}×${entry.dimensionsCm.height}×${entry.dimensionsCm.depth} cm</span>
          </div>
          <span class="custom-lib-action-pill">${isActive ? 'Clique no chão' : '+ Inserir'}</span>
        </div>
        <p class="custom-lib-desc">${entry.description}</p>
      `;

      cardBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cur = this.latestSnapshot?.createTool;
        this.activePort?.setCreateTool(cur === entry.createTool ? 'select' : entry.createTool);
      });

      cardsContainer.appendChild(cardBtn);
    }
  }
}
