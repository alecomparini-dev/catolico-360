import {
  DEFAULT_VELARIO_BOX_DIMENSIONS,
  INTERACTION_KIND_VELARIO_DIGITAL,
} from '@domain/entities/InteractiveObject';

export type CustomObjectToolId = 'velario-digital';

export type CustomObjectCategoryId = 'all' | 'liturgico' | 'mobiliario' | 'devocional';

export interface CustomObjectCatalogEntry {
  readonly id: string;
  readonly createTool: CustomObjectToolId;
  readonly interactionKind: string;
  readonly name: string;
  readonly shortName: string;
  readonly icon: string;
  readonly category: Exclude<CustomObjectCategoryId, 'all'>;
  readonly categoryLabel: string;
  readonly description: string;
  readonly dimensionsCm: {
    readonly width: number;
    readonly height: number;
    readonly depth: number;
  };
  readonly tags: readonly string[];
}

/**
 * Central extensible registry of custom 3D objects built for Católico 360 (OCP).
 * Adding a new custom 3D model registers it automatically in the Studio
 * "Objetos Customizados" library.
 */
export const CUSTOM_3D_OBJECT_CATALOG: readonly CustomObjectCatalogEntry[] = [
  {
    id: 'velario-digital',
    createTool: 'velario-digital',
    interactionKind: INTERACTION_KIND_VELARIO_DIGITAL,
    name: 'Velário Digital Católico',
    shortName: 'Velário Digital',
    icon: '🕯️',
    category: 'liturgico',
    categoryLabel: 'Litúrgico',
    description:
      'Gabinete de madeira nobre com cruz dourada, acrílico inclinado e 24 velas individuais com consumo de 1, 2, 3 ou 7 dias.',
    dimensionsCm: {
      width: DEFAULT_VELARIO_BOX_DIMENSIONS.width,
      height: DEFAULT_VELARIO_BOX_DIMENSIONS.height,
      depth: DEFAULT_VELARIO_BOX_DIMENSIONS.depth,
    },
    tags: ['velario', 'velário', 'vela', 'velas', 'igreja', 'oracao', 'oração', 'liturgico'],
  },
] as const;

export function findCustomObjectCatalogEntryByKind(
  interactionKind?: string | null,
): CustomObjectCatalogEntry | null {
  if (!interactionKind) return null;
  const normalized = interactionKind.trim().toLowerCase();
  return (
    CUSTOM_3D_OBJECT_CATALOG.find((entry) => entry.interactionKind === normalized) ?? null
  );
}

export function isCustom3DObjectKind(interactionKind?: string | null): boolean {
  return findCustomObjectCatalogEntryByKind(interactionKind) !== null;
}

export function filterCustomObjectCatalog(
  query: string,
  category: CustomObjectCategoryId = 'all',
): readonly CustomObjectCatalogEntry[] {
  const trimmed = query.trim().toLowerCase();

  return CUSTOM_3D_OBJECT_CATALOG.filter((entry) => {
    if (category !== 'all' && entry.category !== category) {
      return false;
    }
    if (!trimmed) {
      return true;
    }
    return (
      entry.name.toLowerCase().includes(trimmed) ||
      entry.description.toLowerCase().includes(trimmed) ||
      entry.categoryLabel.toLowerCase().includes(trimmed) ||
      entry.tags.some((tag) => tag.toLowerCase().includes(trimmed))
    );
  });
}
