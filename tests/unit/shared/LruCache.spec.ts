import { describe, expect, it, vi } from 'vitest';
import { LruCache } from '@shared/utils/LruCache';

describe('LruCache', () => {
  it('rejeita maxEntries inválido', () => {
    expect(() => new LruCache({ maxEntries: 0 })).toThrow(RangeError);
    expect(() => new LruCache({ maxEntries: -2 })).toThrow(RangeError);
  });

  it('armazena, recupera e promove entradas acessadas recentemente', () => {
    const onEvict = vi.fn();
    const cache = new LruCache<string, number>({ maxEntries: 2, onEvict });

    cache.set('a', 1);
    cache.set('b', 2);
    // Acessa 'a' para torná-lo mais recente que 'b'
    expect(cache.get('a')).toBe(1);

    // Inserir 'c' deve remover 'b' (menos recente)
    cache.set('c', 3);

    expect(cache.has('a')).toBe(true);
    expect(cache.has('b')).toBe(false);
    expect(cache.has('c')).toBe(true);
    expect(onEvict).toHaveBeenCalledTimes(1);
    expect(onEvict).toHaveBeenCalledWith('b', 2);
  });

  it('chama onEvict ao sobrescrever valor diferente, deletar ou limpar', () => {
    const onEvict = vi.fn();
    const cache = new LruCache<string, string>({ maxEntries: 3, onEvict });

    cache.set('k1', 'v1');
    cache.set('k1', 'v2');
    expect(onEvict).toHaveBeenCalledWith('k1', 'v1');

    cache.set('k2', 'v3');
    expect(cache.delete('k2')).toBe(true);
    expect(onEvict).toHaveBeenCalledWith('k2', 'v3');

    cache.clear();
    expect(onEvict).toHaveBeenCalledWith('k1', 'v2');
    expect(cache.size).toBe(0);
  });
});
