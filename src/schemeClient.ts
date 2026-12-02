import type { LocalImageItem, NativeSchemeConfig, SchemeFetchResult } from './types';

export function getSchemeConfig(): NativeSchemeConfig {
  return (
    window.__NATIVE_SCHEME_CONFIG__ ?? {
      scheme: 'app-local',
    }
  );
}

export async function fetchImageList(scheme: string): Promise<LocalImageItem[]> {
  const res = await fetch(`${scheme}://api/images`, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`无法拉取本地素材列表 (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { items?: LocalImageItem[] };
  return json.items ?? [];
}

export async function fetchLocalImage(
  item: LocalImageItem,
  scheme: string,
  options: { triggerPreflight: boolean; maxWidth: number },
): Promise<SchemeFetchResult> {
  const qs = options.maxWidth > 0 ? `?w=${options.maxWidth}&q=82` : '';
  const url = `${scheme}://${item.scope}/${encodeURIComponent(item.relativePath)}${qs}`;
  const requestHeaders: Record<string, string> = {};
  if (options.triggerPreflight) {
    requestHeaders['X-Demo-Request-Id'] = `scheme-${Date.now()}`;
  }

  const originHost = window.location.hostname || 'HTTPS';
  const flowSteps = options.triggerPreflight
    ? [`HTTPS (${originHost})`, 'OPTIONS 204', `${scheme}:// GET`, 'Blob 直出']
    : [`HTTPS (${originHost})`, `${scheme}:// GET`, 'CORS 放行', 'Blob 直出'];

  const start = performance.now();

  try {
    const response = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      headers: requestHeaders,
    });
    const headers = collectExposedHeaders(response);

    if (!response.ok) {
      const errText = await response.text();
      return {
        requestUrl: url,
        ok: false,
        statusCodeLabel: `HTTP ${response.status}`,
        durationMs: roundMs(performance.now() - start),
        blobSize: 0,
        originalSize: item.byteSize,
        mimeType: response.headers.get('content-type') || 'unknown',
        transform: 'none',
        errorMessage: extractErrorMessage(errText, response.status),
        flowSteps,
        headers,
      };
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const originalSize = Number(response.headers.get('x-original-size') || item.byteSize);
    const transform = response.headers.get('x-image-transform') || 'original';

    return {
      requestUrl: url,
      ok: true,
      statusCodeLabel: `HTTP ${response.status}`,
      durationMs: roundMs(performance.now() - start),
      blobSize: blob.size,
      originalSize,
      mimeType: blob.type || response.headers.get('content-type') || item.mimeType,
      transform,
      objectUrl,
      flowSteps,
      headers,
    };
  } catch (error) {
    return {
      requestUrl: url,
      ok: false,
      statusCodeLabel: 'BLOCKED',
      durationMs: roundMs(performance.now() - start),
      blobSize: 0,
      originalSize: item.byteSize,
      mimeType: 'unknown',
      transform: 'none',
      errorMessage: error instanceof Error ? error.message : String(error),
      flowSteps,
      headers: {},
    };
  }
}

export async function testPathTraversalAttack(
  scheme: string,
): Promise<{ status: number; message: string; url: string }> {
  const url = `${scheme}://sandbox-documents/%2e%2e/secret.plist`;
  const res = await fetch(url, { mode: 'cors' });
  const text = await res.text();
  return {
    status: res.status,
    message: extractErrorMessage(text, res.status),
    url,
  };
}

function extractErrorMessage(raw: string, status: number): string {
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed.error) return parsed.error;
  } catch {
    // ignore
  }
  return raw || `HTTP ${status}`;
}

function collectExposedHeaders(response: Response): Record<string, string> {
  const keys = [
    'content-type',
    'content-length',
    'access-control-allow-origin',
    'etag',
    'accept-ranges',
    'x-bridge-strategy',
    'x-image-scope',
    'x-image-transform',
    'x-original-size',
    'x-resolved-file',
    'x-cors-echo-origin',
  ];
  const result: Record<string, string> = {};
  for (const key of keys) {
    const val = response.headers.get(key);
    if (val !== null) {
      result[key] = val;
    }
  }
  return result;
}

function roundMs(ms: number): number {
  return Math.round(ms * 100) / 100;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
