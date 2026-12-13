import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

const DEFAULT_BACKEND_URL = 'https://yec-market-backend.onrender.com';
const MAX_PROXY_RETRIES = 1;
const RETRYABLE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const RETRYABLE_STATUSES = new Set([500, 502, 503, 504]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const cleanBackendUrl = (url: string) =>
  url.trim().replace(/\/+$/, '').replace(/\/api(\/v1)?\/?$/, '');

const getBackendUrl = (request: NextRequest) => {
  const serverBackend = process.env.BACKEND_URL?.trim();
  if (serverBackend) return cleanBackendUrl(serverBackend);

  const explicitApi = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (explicitApi) return cleanBackendUrl(explicitApi);

  const explicitBackend = process.env.NEXT_PUBLIC_BACKEND_URL?.trim();
  if (explicitBackend) return cleanBackendUrl(explicitBackend);

  const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    return cleanBackendUrl(apiBase);
  }

  if (process.env.NODE_ENV === 'development') {
    const hostHeader = request.headers.get('host')?.trim();
    if (hostHeader) {
      const hostWithoutPort = hostHeader.replace(/:\d+$/, '');
      if (
        hostWithoutPort === 'localhost' ||
        hostWithoutPort === '127.0.0.1' ||
        hostWithoutPort === '::1'
      ) {
        return 'http://127.0.0.1:3001';
      }
    }
  }

  return DEFAULT_BACKEND_URL;
};

async function fetchUploadFromBase(
  baseUrl: string,
  encodedPath: string,
  search: string,
  method: string,
  headers: Headers,
  body: ArrayBuffer | undefined,
): Promise<Response | null> {
  const targetUrl = new URL(baseUrl);
  targetUrl.pathname = encodedPath ? `/uploads/${encodedPath}` : '/uploads';
  targetUrl.search = search;

  const retryable = RETRYABLE_METHODS.has(method);

  for (let attempt = 0; attempt <= MAX_PROXY_RETRIES; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const upstream = await fetch(targetUrl.toString(), {
        method,
        headers,
        body,
        redirect: 'manual',
        signal: controller.signal,
      });

      const shouldRetry =
        retryable &&
        RETRYABLE_STATUSES.has(upstream.status) &&
        attempt < MAX_PROXY_RETRIES;

      if (shouldRetry) {
        await sleep(300 * (attempt + 1));
        continue;
      }

      return upstream;
    } catch {
      const shouldRetry = retryable && attempt < MAX_PROXY_RETRIES;
      if (shouldRetry) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  return null;
}

async function proxyUploads(
  request: NextRequest,
  pathSegments: string[],
): Promise<NextResponse> {
  const backendBase = getBackendUrl(request);
  const reqUrl = new URL(request.url);
  const encodedPath = pathSegments
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');

  const headers = new Headers(request.headers);
  headers.delete('host');

  const method = request.method.toUpperCase();
  const body =
    method === 'GET' || method === 'HEAD' ? undefined : await request.arrayBuffer();

  const upstream = await fetchUploadFromBase(
    backendBase,
    encodedPath,
    reqUrl.search,
    method,
    headers,
    body,
  );

  if (!upstream) {
    return new NextResponse('Uploads service unavailable', { status: 503 });
  }

  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete('content-encoding');
  responseHeaders.delete('content-length');

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const params = await context.params;
  return proxyUploads(request, params.path ?? []);
}

export async function HEAD(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const params = await context.params;
  return proxyUploads(request, params.path ?? []);
}
