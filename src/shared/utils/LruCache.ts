export interface LruCacheOptions<K, V> {
  readonly maxEntries: number;
  readonly onEvict?: (key: K, value: V) => void;
}

/**
 * Cache LRU (Least Recently Used) genérico e agnóstico.
 * Reutilizado para cache de configurações de ambiente e recursos GPU (cubemaps).
 */
export class LruCache<K, V> {
  private readonly entries = new Map<K, V>();
  private readonly maxEntries: number;
  private readonly onEvict?: (key: K, value: V) => void;

  constructor(options: LruCacheOptions<K, V>) {
    if (!Number.isInteger(options.maxEntries) || options.maxEntries < 1) {
      throw new RangeError('LruCache maxEntries deve ser um inteiro >= 1.');
    }
    this.maxEntries = options.maxEntries;
    this.onEvict = options.onEvict;
  }

  get size(): number {
    return this.entries.size;
  }

  has(key: K): boolean {
    return this.entries.has(key);
  }

  get(key: K): V | undefined {
    if (!this.entries.has(key)) {
      return undefined;
    }

    const value = this.entries.get(key) as V;
    // Promove para mais recentemente usado (fim do Map)
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.entries.has(key)) {
      const previous = this.entries.get(key) as V;
      this.entries.delete(key);
      if (previous !== value) {
        this.onEvict?.(key, previous);
      }
    }

    this.entries.set(key, value);

    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value as K;
      const oldestValue = this.entries.get(oldestKey) as V;
      this.entries.delete(oldestKey);
      this.onEvict?.(oldestKey, oldestValue);
    }
  }

  delete(key: K): boolean {
    if (!this.entries.has(key)) {
      return false;
    }

    const value = this.entries.get(key) as V;
    this.entries.delete(key);
    this.onEvict?.(key, value);
    return true;
  }

  clear(): void {
    if (this.onEvict) {
      for (const [key, value] of this.entries.entries()) {
        this.onEvict(key, value);
      }
    }
    this.entries.clear();
  }
}
