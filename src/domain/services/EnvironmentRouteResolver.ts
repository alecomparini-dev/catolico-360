const RESERVED_SEGMENTS = new Set(['studio', 'studio.html', 'index.html']);

function safeDecodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment).trim();
  } catch {
    return segment.trim();
  }
}

function hasFileExtension(segment: string): boolean {
  return /\.[a-z0-9]+$/i.test(segment);
}

function extractQueryEnvId(search: string | undefined): string | null {
  if (!search) {
    return null;
  }

  const trimmed = search.startsWith('?') ? search.slice(1) : search;
  if (!trimmed) {
    return null;
  }

  for (const part of trimmed.split('&')) {
    if (!part) continue;
    const eqIdx = part.indexOf('=');
    const rawKey = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
    const rawVal = eqIdx >= 0 ? part.slice(eqIdx + 1) : '';
    const key = safeDecodeSegment(rawKey.replace(/\+/g, ' '));
    if (key === 'env') {
      const value = safeDecodeSegment(rawVal.replace(/\+/g, ' '));
      if (value.length > 0) {
        return value;
      }
    }
  }

  return null;
}

/**
 * Resolves the requested environment ID from a browser pathname and optional query string.
 *
 * Supported formats:
 * - `?env=<id>` (highest priority, backwards-compatible)
 * - `/<id>` (viewer direct environment route, e.g. `/entrada`)
 * - `/studio/<id>` (studio direct environment route, e.g. `/studio/entrada`)
 *
 * Returns `null` when no environment ID is present (e.g. `/`, `/studio`, `/index.html`, `/studio.html`).
 */
export function resolveRequestedEnvironmentId(
  pathname: string,
  search?: string,
): string | null {
  const queryEnvId = extractQueryEnvId(search);
  if (queryEnvId) {
    return queryEnvId;
  }

  const segments = pathname
    .trim()
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (segments.length === 0) {
    return null;
  }

  const firstLower = segments[0].toLowerCase();

  if (firstLower === 'studio' || firstLower === 'studio.html') {
    if (segments.length < 2) {
      return null;
    }
    const candidate = safeDecodeSegment(segments[1]);
    if (!candidate || RESERVED_SEGMENTS.has(candidate.toLowerCase()) || hasFileExtension(candidate)) {
      return null;
    }
    return candidate;
  }

  if (segments.length === 1) {
    const candidate = safeDecodeSegment(segments[0]);
    if (!candidate || RESERVED_SEGMENTS.has(candidate.toLowerCase()) || hasFileExtension(candidate)) {
      return null;
    }
    return candidate;
  }

  return null;
}

/**
 * Builds a clean Studio URL path for the given environment ID.
 */
export function buildStudioEnvironmentPath(envId: string): string {
  return `/studio/${encodeURIComponent(envId.trim())}`;
}
