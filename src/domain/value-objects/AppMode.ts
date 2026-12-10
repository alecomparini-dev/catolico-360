export type AppModeType = 'viewer' | 'studio';

export type InteractionModeType = 'walk' | 'mark' | 'mirror' | 'occluder';

export interface VisualizationPolicy {
  readonly showStudioMenu: boolean;
  readonly showInfoBanner: boolean;
  readonly showFloorFill: boolean;
  readonly showFloorEdges: boolean;
  readonly showWalkPath: boolean;
  readonly showMirrorOutline: boolean;
  readonly showOccluderPreview: boolean;
  readonly initialInteractionMode: InteractionModeType;
  readonly allowModeSwitching: boolean;
}

const VIEWER_VISUALIZATION_POLICY: VisualizationPolicy = Object.freeze({
  showStudioMenu: false,
  showInfoBanner: false,
  showFloorFill: false,
  showFloorEdges: false,
  showWalkPath: false,
  showMirrorOutline: false,
  showOccluderPreview: false,
  initialInteractionMode: 'walk',
  allowModeSwitching: false,
});

const STUDIO_VISUALIZATION_POLICY: VisualizationPolicy = Object.freeze({
  showStudioMenu: true,
  showInfoBanner: false,
  showFloorFill: true,
  showFloorEdges: true,
  showWalkPath: true,
  showMirrorOutline: false,
  showOccluderPreview: false,
  initialInteractionMode: 'mark',
  allowModeSwitching: true,
});

export class AppMode {
  static readonly VIEWER = new AppMode('viewer');
  static readonly STUDIO = new AppMode('studio');

  private constructor(private readonly _type: AppModeType) {}

  static fromType(type: AppModeType): AppMode {
    return type === 'studio' ? AppMode.STUDIO : AppMode.VIEWER;
  }

  static fromPathname(pathname: string): AppMode {
    const segments = pathname
      .trim()
      .toLowerCase()
      .split('/')
      .filter((segment) => segment.length > 0);

    const firstSegment = segments[0] ?? '';
    const lastSegment = segments[segments.length - 1] ?? '';

    if (
      firstSegment === 'studio' ||
      firstSegment === 'studio.html' ||
      lastSegment === 'studio' ||
      lastSegment === 'studio.html'
    ) {
      return AppMode.STUDIO;
    }

    return AppMode.VIEWER;
  }

  get type(): AppModeType {
    return this._type;
  }

  get isStudio(): boolean {
    return this._type === 'studio';
  }

  get isViewer(): boolean {
    return this._type === 'viewer';
  }

  get visualizationPolicy(): VisualizationPolicy {
    return this.isStudio
      ? STUDIO_VISUALIZATION_POLICY
      : VIEWER_VISUALIZATION_POLICY;
  }

  equals(other: AppMode): boolean {
    return this._type === other._type;
  }
}
