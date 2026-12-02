import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SchemePlayground } from './components/SchemePlayground';
import {
  fetchImageList,
  fetchLocalImage,
  formatBytes,
  getLoopbackConfig,
  testPathTraversalAttack,
} from './schemeClient';
import type { AssetFetchResult, LocalImageItem, LoopbackAuthMode, NativeLoopbackConfig } from './types';

type MainTab = 'image' | 'capabilities' | 'cors';

export const App: React.FC = () => {
  const [config] = useState<NativeLoopbackConfig | null>(() => getLoopbackConfig());
  const [selectedItem, setSelectedItem] = useState<LocalImageItem | null>(null);
  const [mainTab, setMainTab] = useState<MainTab>('image');
  const [maxWidth, setMaxWidth] = useState<number>(0);
  const [triggerPreflight, setTriggerPreflight] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<LoopbackAuthMode>('query');
  const [result, setResult] = useState<AssetFetchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastRunInfo, setLastRunInfo] = useState<{ count: number; time: string } | null>(null);
  const [traversalLog, setTraversalLog] = useState<string | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  const objectUrlRef = useRef<string | null>(null);
  const optsRef = useRef({ triggerPreflight, maxWidth, authMode });
  optsRef.current = { triggerPreflight, maxWidth, authMode };

  const revokeUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  useEffect(() => () => revokeUrl(), [revokeUrl]);

  const runFetch = useCallback(
    async (
      item: LocalImageItem,
      cfg: NativeLoopbackConfig,
      opts: { triggerPreflight: boolean; maxWidth: number; authMode: LoopbackAuthMode },
    ) => {
      setLoading(true);
      revokeUrl();
      const res = await fetchLocalImage(item, cfg, opts);
      if (res.objectUrl) {
        objectUrlRef.current = res.objectUrl;
      }
      setResult(res);
      setLastRunInfo((prev) => ({
        count: (prev?.count ?? 0) + 1,
        time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      }));
      setLoading(false);
    },
    [revokeUrl],
  );

  // 供 Native SwiftUI 点击缩略图或写入沙盒 PNG 时实时推送选中项
  useEffect(() => {
    window.__ON_NATIVE_SELECT_IMAGE__ = (item: LocalImageItem) => {
      setSelectedItem(item);
      setTraversalLog(null);
      if (config) {
        void runFetch(item, config, optsRef.current);
      }
    };
    return () => {
      delete window.__ON_NATIVE_SELECT_IMAGE__;
    };
  }, [config, runFetch]);

  useEffect(() => {
    if (!config) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await fetchImageList(config);
        if (cancelled) return;
        const initial = list.find((x) => x.id === config.initialImageId) ?? list[0] ?? null;
        if (initial) {
          setSelectedItem(initial);
          await runFetch(initial, config, optsRef.current);
        }
      } catch (err) {
        if (!cancelled) {
          setInitError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [config, runFetch]);

  if (!config) {
    return (
      <main className="page">
        <div className="info-banner">
          <h3>WKLocalImageDemo Remote HTTPS H5</h3>
          <p>
            未检测到宿主注入的 <code>window.__NATIVE_LOOPBACK_CONFIG__</code>。请在 iOS
            WKLocalImageDemo App 的 WKWebView 中打开本页面。
          </p>
          <p className="muted-sm">Origin: {window.location.origin}</p>
        </div>
      </main>
    );
  }

  if (initError) {
    return (
      <main className="page">
        <div className="info-banner">
          <h3>连接本机 Loopback 服务失败</h3>
          <p className="err-text">{initError}</p>
          <p className="muted-sm">
            Origin: {window.location.origin} · Target: {config.baseUrl}
          </p>
        </div>
      </main>
    );
  }

  const handleWidthChange = (nextWidth: number) => {
    setMaxWidth(nextWidth);
    if (selectedItem) {
      void runFetch(selectedItem, config, { triggerPreflight, maxWidth: nextWidth, authMode });
    }
  };

  const handlePreflightToggle = (checked: boolean) => {
    setTriggerPreflight(checked);
    if (selectedItem) {
      void runFetch(selectedItem, config, { triggerPreflight: checked, maxWidth, authMode });
    }
  };

  const handleAuthModeChange = (nextAuth: LoopbackAuthMode) => {
    setAuthMode(nextAuth);
    if (selectedItem) {
      void runFetch(selectedItem, config, { triggerPreflight, maxWidth, authMode: nextAuth });
    }
  };

  const handleTestTraversal = async () => {
    const res = await testPathTraversalAttack(config);
    setTraversalLog(`越权拦截验证：GET ${res.url} → HTTP ${res.status} (${res.message})`);
  };

  const savedPct =
    result && result.originalSize > 0 && result.blobSize > 0 && result.blobSize < result.originalSize
      ? Math.round((1 - result.blobSize / result.originalSize) * 100)
      : 0;

  return (
    <main className="page">
      <nav className="main-tabs">
        <button
          type="button"
          className={mainTab === 'image' ? 'active' : ''}
          onClick={() => setMainTab('image')}
        >
          本地图片
        </button>
        <button
          type="button"
          className={mainTab === 'capabilities' ? 'active' : ''}
          onClick={() => setMainTab('capabilities')}
        >
          扩展能力
        </button>
        <button
          type="button"
          className={mainTab === 'cors' ? 'active' : ''}
          onClick={() => setMainTab('cors')}
        >
          CORS &amp; 抓包
        </button>
      </nav>

      {/* Tab 1: 本地图片 Fetch + ImageIO 下采样 */}
      {mainTab === 'image' && (
        <section className="single-card">
          <div className="mode-bar">
            <div className="mode-title">
              <span className="selected-file">{selectedItem?.fileName ?? '等待 Native 选图...'}</span>
              {selectedItem && (
                <span className="selected-sub">
                  {selectedItem.scopeDisplayName} · 原图 {formatBytes(selectedItem.byteSize)}
                </span>
              )}
            </div>
            <div className="segmented small">
              {[0, 320, 160].map((w) => (
                <button
                  key={w}
                  type="button"
                  className={maxWidth === w ? 'active' : ''}
                  onClick={() => handleWidthChange(w)}
                >
                  {w === 0 ? '原图' : `${w}px`}
                </button>
              ))}
            </div>
          </div>

          <div className="stage checkerboard">
            {loading || !result ? (
              <div className="stage-msg">Fetching via 127.0.0.1 ...</div>
            ) : result.ok && result.objectUrl ? (
              <>
                <img src={result.objectUrl} alt={selectedItem?.fileName} className="stage-img" />
                <span className="stage-badge top-left">
                  {result.mimeType} · {formatBytes(result.blobSize)}
                  {savedPct > 0 ? ` (省 ${savedPct}%)` : ''}
                </span>
                <span className="stage-badge top-right">
                  {result.statusCodeLabel} · {result.durationMs}ms
                </span>
              </>
            ) : (
              <div className="stage-msg err-text">
                <strong>{result.statusCodeLabel}</strong>
                <div>{result.errorMessage}</div>
              </div>
            )}
          </div>

          {result && (
            <>
              <div className="flow-strip">
                {result.flowSteps.map((step, idx) => (
                  <React.Fragment key={step}>
                    <span className="flow-node">{step}</span>
                    {idx < result.flowSteps.length - 1 && <span className="flow-arrow">→</span>}
                  </React.Fragment>
                ))}
              </div>
              <div className="meta-chips">
                <span className="metric-chip">Origin: {window.location.origin}</span>
                <span className="metric-chip">Transform: {result.transform}</span>
                <span className="metric-chip">豁免 Mixed Content ✓</span>
              </div>
            </>
          )}
        </section>
      )}

      {/* Tab 2: 扩展能力 */}
      {mainTab === 'capabilities' && (
        <SchemePlayground config={config} selectedItem={selectedItem} />
      )}

      {/* Tab 3: CORS & 抓包 */}
      {mainTab === 'cors' && (
        <section className="lab-card">
          <div className="lab-header">
            <div>
              <span className="lab-title">HTTPS → 127.0.0.1 CORS 实验</span>
              {lastRunInfo && (
                <span className="run-stamp">
                  第 {lastRunInfo.count} 次 · {lastRunInfo.time}
                </span>
              )}
            </div>
            <button
              type="button"
              className="mini-btn"
              disabled={loading || !selectedItem}
              onClick={() =>
                selectedItem && void runFetch(selectedItem, config, { triggerPreflight, maxWidth, authMode })
              }
            >
              {loading ? '测试中...' : '重新测试'}
            </button>
          </div>

          {result && (
            <div className={`result-bar ${result.ok ? 'ok' : 'err'}`}>
              <span>{result.statusCodeLabel}</span>
              <span>{result.durationMs}ms</span>
              <span>{formatBytes(result.blobSize)}</span>
            </div>
          )}

          <label className="lab-row">
            <div>
              <div className="lab-label">触发 OPTIONS Preflight</div>
              <div className="lab-desc">附带 X-Demo-Request-Id 自定义请求头</div>
            </div>
            <input
              type="checkbox"
              checked={triggerPreflight}
              onChange={(e) => handlePreflightToggle(e.target.checked)}
            />
          </label>

          <div className="lab-row">
            <div>
              <div className="lab-label">一次性 Token 鉴权</div>
              <div className="lab-desc">切到「错 Token」直观看 HTTP 401 拦截</div>
            </div>
            <div className="segmented small">
              {(['bearer', 'query', 'invalid'] as LoopbackAuthMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={authMode === mode ? 'active' : ''}
                  onClick={() => handleAuthModeChange(mode)}
                >
                  {mode === 'bearer' ? 'Bearer' : mode === 'query' ? 'Query' : '错 Token'}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="ghost-btn" onClick={() => void handleTestTraversal()}>
            测试 ../ 路径穿越拦截 (HTTP 403)
          </button>

          {traversalLog && <div className="traversal-banner">{traversalLog}</div>}

          <div className="inspector">
            <div className="insp-line">
              <span>H5 Origin:</span> <code>{window.location.origin}</code>
            </div>
            <div className="insp-line">
              <span>Loopback API:</span> <code>{config.baseUrl}</code>
            </div>
            {result && (
              <>
                <div className="insp-line">
                  <span>Request URL:</span> <code>{result.requestUrl}</code>
                </div>
                {Object.entries(result.headers).map(([k, v]) => (
                  <div key={k} className="insp-line">
                    <span>{k}:</span> <code>{v}</code>
                  </div>
                ))}
              </>
            )}
          </div>
        </section>
      )}
    </main>
  );
};
