import { describe, expect, it } from 'vitest';
import { INTERACTION_KIND_VELARIO_DIGITAL } from '@domain/entities/InteractiveObject';
import {
  CUSTOM_3D_OBJECT_CATALOG,
  filterCustomObjectCatalog,
  findCustomObjectCatalogEntryByKind,
  isCustom3DObjectKind,
} from '@domain/value-objects/CustomObjectCatalog';

describe('CustomObjectCatalog', () => {
  it('registers the Catholic Digital Velário in the extensible catalog', () => {
    expect(CUSTOM_3D_OBJECT_CATALOG.length).toBeGreaterThanOrEqual(1);

    const velario = findCustomObjectCatalogEntryByKind(INTERACTION_KIND_VELARIO_DIGITAL);
    expect(velario).not.toBeNull();
    expect(velario?.createTool).toBe('velario-digital');
    expect(isCustom3DObjectKind('velario-digital')).toBe(true);
    expect(isCustom3DObjectKind('generic')).toBe(false);
    expect(isCustom3DObjectKind(null)).toBe(false);
  });

  it('filters catalog entries by search query and category', () => {
    expect(filterCustomObjectCatalog('').length).toBe(CUSTOM_3D_OBJECT_CATALOG.length);
    expect(filterCustomObjectCatalog('velário').length).toBe(1);
    expect(filterCustomObjectCatalog('igreja', 'liturgico').length).toBe(1);
    expect(filterCustomObjectCatalog('velário', 'mobiliario').length).toBe(0);
    expect(filterCustomObjectCatalog('inexistente-xyz').length).toBe(0);
  });
});
