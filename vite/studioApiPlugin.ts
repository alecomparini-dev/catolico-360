import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { promisify } from 'node:util';
import type { Plugin } from 'vite';

const execFileAsync = promisify(execFile);

const VALID_ENV_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_UPLOAD_BYTES = 64 * 1024 * 1024; // 64 MB for high-res 360° panoramas
const SUPPORTED_EXTENSIONS = new Set(['.webp', '.jpg', '.jpeg', '.png']);
const CUBEMAP_FACES = ['px.webp', 'nx.webp', 'py.webp', 'ny.webp', 'pz.webp', 'nz.webp'];
const STATIC_PREFIXES = ['/api/', '/@', '/src/', '/node_modules/', '/environments/', '/assets/', '/vendor/'];

function rewriteSpaRoute(req: IncomingMessage): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return;
  }

  const rawUrl = req.url ?? '';
  const queryIndex = rawUrl.indexOf('?');
  const pathname = queryIndex >= 0 ? rawUrl.slice(0, queryIndex) : rawUrl;
  const query = queryIndex >= 0 ? rawUrl.slice(queryIndex) : '';

  if (STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return;
  }

  // Rewrite /studio and /studio/<envId> to /studio.html
  if (pathname === '/studio' || pathname === '/studio/' || /^\/studio\/[^/.]+(?:\/)?$/.test(pathname)) {
    req.url = `/studio.html${query}`;
    return;
  }

  // Rewrite single-segment environment paths like /entrada to /index.html
  if (/^\/[^/.]+(?:\/)?$/.test(pathname)) {
    req.url = `/index.html${query}`;
  }
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readRequestBuffer(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error(`Arquivo excede o limite de ${Math.round(maxBytes / (1024 * 1024))} MB.`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function resolveExtension(filenameHeader: string | undefined, contentType: string | undefined): string {
  if (filenameHeader) {
    const ext = path.extname(filenameHeader).toLowerCase();
    if (SUPPORTED_EXTENSIONS.has(ext)) {
      return ext;
    }
  }

  const normalizedMime = (contentType ?? '').toLowerCase();
  if (normalizedMime.includes('image/png')) return '.png';
  if (normalizedMime.includes('image/jpeg') || normalizedMime.includes('image/jpg')) return '.jpg';
  if (normalizedMime.includes('image/webp')) return '.webp';

  return '.webp';
}

export function studioApiPlugin(rootDir: string): Plugin {
  const environmentsRoot = path.resolve(rootDir, 'public/environments');
  const pythonScriptPath = path.resolve(rootDir, 'tools/equirect_to_cubemap.py');

  return {
    name: 'catolico-360-studio-api',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewriteSpaRoute(req);
        next();
      });

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        const pathname = rawUrl.split('?')[0] ?? '';

        if (!pathname.startsWith('/api/studio/')) {
          next();
          return;
        }

        try {
          // PUT /api/studio/tour
          if (req.method === 'PUT' && pathname === '/api/studio/tour') {
            const buffer = await readRequestBuffer(req, 2 * 1024 * 1024);
            const parsed: unknown = JSON.parse(buffer.toString('utf-8'));
            if (
              typeof parsed !== 'object' ||
              parsed === null ||
              !Array.isArray((parsed as { environments?: unknown }).environments)
            ) {
              sendJson(res, 400, { error: 'Payload de tour.json inválido.' });
              return;
            }

            await mkdir(environmentsRoot, { recursive: true });
            const tourPath = path.join(environmentsRoot, 'tour.json');
            await writeFile(tourPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf-8');
            sendJson(res, 200, { ok: true, path: '/environments/tour.json' });
            return;
          }

          // PUT /api/studio/environments/:id
          const envMatch = /^\/api\/studio\/environments\/([^/]+)$/.exec(pathname);
          if (req.method === 'PUT' && envMatch) {
            const envId = decodeURIComponent(envMatch[1]);
            if (!VALID_ENV_ID_REGEX.test(envId)) {
              sendJson(res, 400, { error: `ID de ambiente inválido: "${envId}".` });
              return;
            }

            const buffer = await readRequestBuffer(req, 10 * 1024 * 1024);
            const parsed: unknown = JSON.parse(buffer.toString('utf-8'));
            if (typeof parsed !== 'object' || parsed === null) {
              sendJson(res, 400, { error: 'Payload de environment.json inválido.' });
              return;
            }

            const envDir = path.join(environmentsRoot, envId);
            await mkdir(envDir, { recursive: true });
            const envPath = path.join(envDir, 'environment.json');
            await writeFile(envPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf-8');
            sendJson(res, 200, { ok: true, path: `/environments/${envId}/environment.json` });
            return;
          }

          // POST /api/studio/environments/:id/panorama
          const panoramaMatch = /^\/api\/studio\/environments\/([^/]+)\/panorama$/.exec(pathname);
          if (req.method === 'POST' && panoramaMatch) {
            const envId = decodeURIComponent(panoramaMatch[1]);
            if (!VALID_ENV_ID_REGEX.test(envId)) {
              sendJson(res, 400, { error: `ID de ambiente inválido: "${envId}".` });
              return;
            }

            const buffer = await readRequestBuffer(req, MAX_UPLOAD_BYTES);
            if (buffer.byteLength === 0) {
              sendJson(res, 400, { error: 'Nenhuma imagem foi enviada.' });
              return;
            }

            const filenameHeader =
              typeof req.headers['x-filename'] === 'string'
                ? decodeURIComponent(req.headers['x-filename'])
                : undefined;
            const ext = resolveExtension(filenameHeader, req.headers['content-type']);

            const envDir = path.join(environmentsRoot, envId);
            const cubemapDir = path.join(envDir, 'cubemap');
            await mkdir(cubemapDir, { recursive: true });

            const equirectPath = path.join(envDir, `${envId}${ext}`);
            await writeFile(equirectPath, buffer);

            await execFileAsync('python3', [
              pythonScriptPath,
              equirectPath,
              '-o',
              cubemapDir,
              '--format',
              'webp',
            ]);

            sendJson(res, 200, {
              panorama: {
                type: 'cubemap',
                path: `/environments/${envId}/cubemap`,
                format: 'webp',
                sphereRadius: 500,
              },
              generatedFiles: CUBEMAP_FACES,
            });
            return;
          }

          sendJson(res, 404, { error: `Endpoint do Studio não encontrado: ${req.method} ${pathname}` });
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          sendJson(res, 500, { error: message });
        }
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewriteSpaRoute(req);
        next();
      });
    },
  };
}
