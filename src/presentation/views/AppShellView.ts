import type { AppSessionConfigDTO } from '@application/dtos/AppSessionConfigDTO';
import type { IAppShellPort } from '@application/ports/IAppShellPort';

export class AppShellView implements IAppShellPort {
  constructor(private readonly doc: Document = document) {}

  applySessionConfig(config: AppSessionConfigDTO): void {
    const { visualization } = config;

    this.doc.body.dataset.appMode = config.mode;

    const menuToggleBtn = this.doc.getElementById('menu-toggle-btn');
    const studioTopbar = this.doc.getElementById('studio-topbar');
    const controlPanel = this.doc.getElementById('control-panel');
    const infoBanner = this.doc.getElementById('info');
    const toggleFloorFill = this.doc.getElementById('toggle-floor-fill') as HTMLInputElement | null;
    const toggleFloorEdges = this.doc.getElementById('toggle-floor-edges') as HTMLInputElement | null;
    const toggleMirrorOutline = this.doc.getElementById('toggle-mirror-outline') as HTMLInputElement | null;
    const toggleOccluderPreview = this.doc.getElementById('toggle-occluder-preview') as HTMLInputElement | null;

    if (!visualization.showStudioMenu) {
      menuToggleBtn?.remove();
      studioTopbar?.remove();
      controlPanel?.remove();
    }

    if (!visualization.showInfoBanner) {
      infoBanner?.remove();
    }

    if (toggleFloorFill) {
      toggleFloorFill.checked = visualization.showFloorFill;
    }

    if (toggleFloorEdges) {
      toggleFloorEdges.checked = visualization.showFloorEdges;
    }

    if (toggleMirrorOutline) {
      toggleMirrorOutline.checked = visualization.showMirrorOutline;
    }

    if (toggleOccluderPreview) {
      toggleOccluderPreview.checked = visualization.showOccluderPreview;
    }
  }
}
