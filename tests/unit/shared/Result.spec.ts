import { describe, expect, it } from 'vitest';
import { err, ok, type Result } from '@shared/types/Result';

describe('Result', () => {
  it('cria um resultado de sucesso com ok()', () => {
    const result: Result<number, string> = ok(42);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toBe(42);
    }
  });

  it('cria um resultado de erro com err()', () => {
    const result: Result<number, string> = err('falha');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('falha');
    }
  });
});
