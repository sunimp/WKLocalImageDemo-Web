export type ImageSourceScope = 'bundle' | 'sandbox-documents' | 'sandbox-caches';

export interface NativeSchemeConfig {
  scheme: string;
  iosVersion?: string;
  initialImageId?: string;
}

export interface LocalImageItem {
  id: string;
  scope: ImageSourceScope;
  scopeDisplayName: string;
  relativePath: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  note: string;
}

export interface SchemeFetchResult {
  requestUrl: string;
  ok: boolean;
  statusCodeLabel: string;
  durationMs: number;
  blobSize: number;
  originalSize: number;
  mimeType: string;
  transform: string;
  objectUrl?: string;
  errorMessage?: string;
  flowSteps: string[];
  headers: Record<string, string>;
}

declare global {
  interface Window {
    __NATIVE_SCHEME_CONFIG__?: NativeSchemeConfig;
    __ON_NATIVE_SELECT_IMAGE__?: (item: LocalImageItem) => void;
  }
}
