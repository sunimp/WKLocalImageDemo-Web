import type { AssetFetchResult, LocalImageItem, LoopbackAuthMode, NativeLoopbackConfig } from './types';

export function getLoopbackConfig(): NativeLoopbackConfig | null {
  const cfg = window.__NATIVE_LOOPBACK_CONFIG__;
  if (!cfg || !cfg.baseUrl) return null;
  return cfg;
}

export async function fetchImageList(config: NativeLoopbackConfig): Promise<LocalImageItem[]> {
  // 使用 Query Token 简单跨源请求（不触发 OPTIONS Preflight），
  // 确保 WKWebView 正常回调 WKNavigationDelegate.didReceive(challenge:) 完成本机 TLS 证书 Pinning。
  const url = `${config.baseUrl}/api/images?token=${encodeURIComponent(config.token)}`;
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`无法拉取本地素材列表 (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { items?: LocalImageItem[] };
  return json.items ?? [];
}

export async function fetchLocalImage(
  item: LocalImageItem,
  config: NativeLoopbackConfig,
  options: { triggerPreflight: boolean; maxWidth: number; authMode: LoopbackAuthMode },
): Promise<AssetFetchResult> {
  const params = new URLSearchParams();
  if (options.maxWidth > 0) {
    params.set('w', String(options.maxWidth));
    params.set('q', '82');
  }

  const tokenToSend = options.authMode === 'invalid' ? 'wrong-token-demo' : config.token;
  if (options.authMode === 'query') {
    params.set('token', tokenToSend);
  }

  const qs = params.toString();
  const url = `${config.baseUrl}/images/${item.scope}/${encodeURIComponent(item.relativePath)}${qs ? `?${qs}` : ''}`;

  const requestHeaders: Record<string, string> = {};
  if (options.authMode !== 'query') {
    requestHeaders['Authorization'] = `Bearer ${tokenToSend}`;
  }
  if (options.triggerPreflight) {
    requestHeaders['X-Demo-Request-Id'] = `loopback-${Date.now()}`;
  }

  const willPreflight = options.authMode !== 'query' || options.triggerPreflight;
  const originHost = window.location.hostname || 'HTTPS';
  const flowSteps = willPreflight
    ? [`HTTPS (${originHost})`, 'OPTIONS 204', '127.0.0.1 Token 校验', 'Blob 直出']
    : [`HTTPS (${originHost})`, '127.0.0.1 Query 校验', 'CORS 放行', 'Blob 直出'];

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
  config: NativeLoopbackConfig,
): Promise<{ status: number; message: string; url: string }> {
  const url = `${config.baseUrl}/images/sandbox-documents/%2e%2e/secret.plist?token=${encodeURIComponent(config.token)}`;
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
    'x-auth-mode',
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
