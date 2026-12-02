import React, { useEffect, useRef, useState } from 'react';
import { formatBytes } from '../schemeClient';
import type { LocalImageItem } from '../types';

interface Props {
  scheme: string;
  selectedItem: LocalImageItem | null;
}

export const SchemePlayground: React.FC<Props> = ({ scheme, selectedItem }) => {
  const [qrText, setQrText] = useState('https://github.com/sunimp/WKLocalImageDemo');
  const [rangeResult, setRangeResult] = useState<string | null>(null);
  const [apiOutput, setApiOutput] = useState<string | null>(null);
  const [cachedETag, setCachedETag] = useState<string | null>(null);
  const [etagLog, setEtagLog] = useState<string | null>(null);
  const [streamStatus, setStreamStatus] = useState<string>('待测试');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleTestRange = async () => {
    const url = `${scheme}://media/demo-chord.wav`;
    const res = await fetch(url, {
      mode: 'cors',
      headers: { Range: 'bytes=0-4095' },
    });
    const buf = await res.arrayBuffer();
    const contentRange = res.headers.get('content-range') || '-';
    setRangeResult(`HTTP ${res.status} · 收到 ${buf.byteLength} B · Content-Range: ${contentRange}`);
  };

  const handleGetDeviceAPI = async () => {
    const res = await fetch(`${scheme}://api/device-info`, { mode: 'cors' });
    const json = await res.json();
    setApiOutput(`GET /api/device-info (${res.status})\n${JSON.stringify(json, null, 2)}`);
  };

  const handlePostEchoAPI = async () => {
    const payload = {
      from: `HTTPS H5 (${window.location.origin})`,
      selectedFile: selectedItem?.fileName ?? 'none',
      sentAt: new Date().toISOString(),
    };
    const res = await fetch(`${scheme}://api/echo`, {
      method: 'POST',
      mode: 'cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    setApiOutput(`POST /api/echo (${res.status})\n${JSON.stringify(json, null, 2)}`);
  };

  const handleTestETag = async () => {
    if (!selectedItem) return;
    const url = `${scheme}://${selectedItem.scope}/${encodeURIComponent(selectedItem.relativePath)}`;
    const headers: Record<string, string> = {};
    if (cachedETag) {
      headers['If-None-Match'] = cachedETag;
    }
    const start = performance.now();
    const res = await fetch(url, { mode: 'cors', headers });
    const ms = Math.round((performance.now() - start) * 100) / 100;
    const newETag = res.headers.get('etag');
    if (newETag) setCachedETag(newETag);

    if (res.status === 304) {
      setEtagLog(`HTTP 304 Not Modified · 0 B 传输 · ${ms}ms · 命中 ETag ${newETag}`);
    } else {
      const blob = await res.blob();
      setEtagLog(`HTTP ${res.status} · 传输 ${formatBytes(blob.size)} · ${ms}ms · ETag=${newETag}（再点一次测 304）`);
    }
  };

  const handleStartSlowStream = async () => {
    if (!selectedItem) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreamStatus('分块流式拉取中（1.6s）... 可随时点「Abort 取消」');

    const url = `${scheme}://stream/slow/${selectedItem.scope}/${encodeURIComponent(selectedItem.relativePath)}?chunks=8&intervalMs=200`;
    const start = performance.now();
    try {
      const res = await fetch(url, { mode: 'cors', signal: controller.signal });
      const blob = await res.blob();
      const ms = Math.round(performance.now() - start);
      setStreamStatus(`流式完成：HTTP ${res.status} · ${formatBytes(blob.size)} · ${ms}ms`);
    } catch (err) {
      const ms = Math.round(performance.now() - start);
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStreamStatus(`已安全 Abort（${ms}ms）：Native webView(_:stop:) 已清理任务，零崩溃 ✓`);
      } else {
        setStreamStatus(`异常: ${String(err)}`);
      }
    }
  };

  const qrUrl = `${scheme}://generate/qr?text=${encodeURIComponent(qrText)}&size=220`;
  const audioUrl = `${scheme}://media/demo-chord.wav`;

  return (
    <div className="play-grid">
      <section className="play-card">
        <div className="play-head">
          <span className="play-title">① CoreImage 实时生成二维码 PNG</span>
          <span className="metric-chip">generate/qr</span>
        </div>
        <div className="qr-row">
          <img src={qrUrl} alt="QR Code" className="qr-img" />
          <div className="qr-controls">
            <input
              type="text"
              className="text-input"
              value={qrText}
              onChange={(e) => setQrText(e.target.value)}
              placeholder="输入任意文本即时生成..."
            />
            <div className="muted-sm">
              由 Native <code>CIQRCodeGenerator</code> 动态渲染 PNG 经 <code>{scheme}://</code> 返回
            </div>
          </div>
        </div>
      </section>

      <section className="play-card">
        <div className="play-head">
          <span className="play-title">② Range 206 分片流式媒体</span>
          <button type="button" className="mini-btn" onClick={() => void handleTestRange()}>
            测 Range 206
          </button>
        </div>
        <audio controls src={audioUrl} className="audio-player" />
        {rangeResult && <div className="code-log">{rangeResult}</div>}
      </section>

      <section className="play-card">
        <div className="play-head">
          <span className="play-title">③ 本地离线 API（GET / POST Body）</span>
          <div className="btn-pair">
            <button type="button" className="mini-btn" onClick={() => void handleGetDeviceAPI()}>
              GET
            </button>
            <button type="button" className="mini-btn" onClick={() => void handlePostEchoAPI()}>
              POST
            </button>
          </div>
        </div>
        {apiOutput ? (
          <pre className="json-pre">{apiOutput}</pre>
        ) : (
          <div className="muted-sm">点击 GET 读设备状态，或 POST 实测读取 request.httpBody</div>
        )}
      </section>

      <section className="play-card">
        <div className="play-head">
          <span className="play-title">④ ETag / 304 Not Modified 缓存</span>
          <div className="btn-pair">
            <button type="button" className="mini-btn" onClick={() => void handleTestETag()}>
              {cachedETag ? '带 ETag 再请求' : '首次请求'}
            </button>
            {cachedETag && (
              <button
                type="button"
                className="mini-btn subtle"
                onClick={() => {
                  setCachedETag(null);
                  setEtagLog(null);
                }}
              >
                清 ETag
              </button>
            )}
          </div>
        </div>
        <div className="code-log">
          {etagLog ?? '先点「首次请求」拿 ETag，再点一次带 If-None-Match 命中 304'}
        </div>
      </section>

      <section className="play-card">
        <div className="play-head">
          <span className="play-title">⑤ 分块流式 + stop: 取消防崩溃</span>
          <div className="btn-pair">
            <button type="button" className="mini-btn" onClick={() => void handleStartSlowStream()}>
              发起慢请求
            </button>
            <button
              type="button"
              className="mini-btn danger"
              onClick={() => abortRef.current?.abort()}
            >
              Abort 取消
            </button>
          </div>
        </div>
        <div className="code-log">{streamStatus}</div>
      </section>
    </div>
  );
};
