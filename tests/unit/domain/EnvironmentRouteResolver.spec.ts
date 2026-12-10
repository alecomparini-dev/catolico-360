import { describe, expect, it } from 'vitest';
import {
  buildStudioEnvironmentPath,
  resolveRequestedEnvironmentId,
} from '@domain/services/EnvironmentRouteResolver';

describe('EnvironmentRouteResolver', () => {
  it('returns null for root and html entrypoints without query param', () => {
    expect(resolveRequestedEnvironmentId('/')).toBeNull();
    expect(resolveRequestedEnvironmentId('/index.html')).toBeNull();
    expect(resolveRequestedEnvironmentId('/studio')).toBeNull();
    expect(resolveRequestedEnvironmentId('/studio/')).toBeNull();
    expect(resolveRequestedEnvironmentId('/studio.html')).toBeNull();
  });

  it('extracts environment id from direct viewer pathname', () => {
    expect(resolveRequestedEnvironmentId('/entrada')).toBe('entrada');
    expect(resolveRequestedEnvironmentId('/entrada/')).toBe('entrada');
    expect(resolveRequestedEnvironmentId('/capela-lateral')).toBe('capela-lateral');
  });

  it('extracts environment id from studio pathname', () => {
    expect(resolveRequestedEnvironmentId('/studio/entrada')).toBe('entrada');
    expect(resolveRequestedEnvironmentId('/studio/entrada/')).toBe('entrada');
    expect(resolveRequestedEnvironmentId('/studio.html/capela-lateral')).toBe('capela-lateral');
  });

  it('supports legacy ?env= query parameter with priority over pathname', () => {
    expect(resolveRequestedEnvironmentId('/', '?env=entrada')).toBe('entrada');
    expect(resolveRequestedEnvironmentId('/studio', '?env=entrada')).toBe('entrada');
    expect(resolveRequestedEnvironmentId('/sala', '?env=entrada')).toBe('entrada');
    expect(resolveRequestedEnvironmentId('/entrada', '?foo=bar')).toBe('entrada');
  });

  it('ignores file extensions and reserved segments', () => {
    expect(resolveRequestedEnvironmentId('/main.css')).toBeNull();
    expect(resolveRequestedEnvironmentId('/studio/index.html')).toBeNull();
    expect(resolveRequestedEnvironmentId('/studio/main.css')).toBeNull();
  });

  it('builds clean studio environment path', () => {
    expect(buildStudioEnvironmentPath('entrada')).toBe('/studio/entrada');
    expect(buildStudioEnvironmentPath('capela-lateral')).toBe('/studio/capela-lateral');
  });
});
