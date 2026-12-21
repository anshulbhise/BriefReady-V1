import type { IncomingMessage, ServerResponse } from 'node:http';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const DEV_API_ROUTES: Record<string, string> = {
  '/api/health': '/api/health.ts',
  '/api/analyze': '/api/analyze.ts',
};

const MAX_DEV_BODY_BYTES = 64 * 1024;

type ApiHandler = (request: Request) => Promise<Response> | Response;
type ApiModule = Record<string, unknown>;
type EnvModule = { getServerEnv: () => unknown };

function readRequestBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.byteLength;
      if (totalBytes > MAX_DEV_BODY_BYTES) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJsonError(res: ServerResponse, status: number, message: string): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.end(JSON.stringify({ error: message }));
}

function localApiPlugin(): Plugin {
  return {
    name: 'briefready-local-api',
    apply: 'serve',
    async configureServer(server) {
      const envFromFiles = loadEnv(server.config.mode, process.cwd(), '');
      for (const [key, value] of Object.entries(envFromFiles)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }

      try {
        const envMod = (await server.ssrLoadModule('/api/_lib/env.ts')) as EnvModule;
        envMod.getServerEnv();
      } catch {
        server.config.logger.warn(
          '[api] Server configuration error. Check server environment variables.',
        );
      }

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '/';
        const host = req.headers.host ?? 'localhost:5173';
        let parsedUrl: URL;

        try {
          parsedUrl = new URL(rawUrl, `http://${host}`);
        } catch {
          sendJsonError(res, 400, 'Bad request.');
          return;
        }

        if (!parsedUrl.pathname.startsWith('/api/')) {
          next();
          return;
        }

        const modulePath = DEV_API_ROUTES[parsedUrl.pathname];
        if (!modulePath) {
          sendJsonError(res, 404, 'Not found.');
          return;
        }

        try {
          const mod = (await server.ssrLoadModule(modulePath)) as ApiModule;
          const method = (req.method ?? 'GET').toUpperCase();
          const candidate = mod[method];

          if (typeof candidate !== 'function') {
            sendJsonError(res, 405, 'Method not allowed.');
            return;
          }

          const headers = new Headers();
          for (const [headerName, headerValue] of Object.entries(req.headers)) {
            if (Array.isArray(headerValue)) {
              for (const item of headerValue) {
                headers.append(headerName, item);
              }
            } else if (headerValue !== undefined) {
              headers.set(headerName, headerValue);
            }
          }

          const hasBody = method !== 'GET' && method !== 'HEAD';
          const bodyBytes = hasBody ? await readRequestBody(req) : undefined;
          const requestInit: RequestInit = { method, headers };
          if (bodyBytes !== undefined && bodyBytes.byteLength > 0) {
            requestInit.body = new Uint8Array(bodyBytes);
          }

          const request = new Request(parsedUrl.toString(), requestInit);
          const handler = candidate as ApiHandler;
          const response = await handler(request);

          res.statusCode = response.status;
          response.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          const payload = Buffer.from(await response.arrayBuffer());
          res.end(payload);
        } catch {
          sendJsonError(res, 500, 'Internal server error.');
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localApiPlugin()],
  build: {
    sourcemap: false,
  },
});
