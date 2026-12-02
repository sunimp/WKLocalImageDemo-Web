import React, { useState } from 'react';
import { formatBytes } from '../schemeClient';
import type { LocalImageItem, NativeLoopbackConfig } from '../types';

interface Props {
  config: NativeLoopbackConfig;
  selectedItem: LocalImageItem | null;
}

export const SchemePlayground: React.FC<Props> = ({ config, selectedItem }) => {
  const [qrText, setQrText] = useState('https://github.com/sunimp/WKLocalImageDemo');
  const [rangeResult, setRangeResult] = useState<string | null>(null);
  const [apiOutput, setApiOutput] = useState<string | null>(null);
  const [cachedETag, setCachedETag] = useState<string | null>(null);
  const [etagLog, setEtagLog] = useState<string | null>(null);

  const authHeaders = { Authorization: `Bearer ${config.token}` };

  const handleTestRange = async () => {
    const url = `${config.baseUrl}/media/demo-chord.wav`;
    const res = await fetch(url, {
      mode: 'cors',
      headers: { ...authHeaders, Range: 'bytes=0-4095' },
    });
    const buf = await res.arrayBuffer();
    const contentRange = res.headers.get('content-range') || '-';
    setRangeResult(`HTTP ${res.status} · 收到 ${buf.byteLength} B · Content-Range: ${contentRange}`);
  };

  const handleGetDeviceAPI = async () => {
    const res = await fetch(`${config.baseUrl}/api/device-info`, {
      mode: 'cors',
      headers: authHeaders,
    });
    const json = await res.json();
    setApiOutput(`GET /api/device-info (${res.status})\n${JSON.stringify(json, null, 2)}`);
  };

  const handlePostEchoAPI = async () => {
    const payload = {
      from: `Real HTTPS (${window.location.origin})`,
      selectedFile: selectedItem?.fileName ?? 'none',
      sentAt: new Date().toISOString(),
    };
    const res = await fetch(`${config.baseUrl}/api/echo`, {
      method: 'POST',
      mode: 'cors',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    setApiOutput(`POST /api/echo (${res.status})\n${JSON.stringify(json, null, 2)}`);
  };

  const handleTestETag = async () => {
    if (!selectedItem) return;
    const url = `${config.baseUrl}/images/${selectedItem.scope}/${encodeURIComponent(selectedItem.relativePath)}`;
    const headers: Record<string, string> = { ...authHeaders };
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

  const qrUrl = `${config.baseUrl}/generate/qr?text=${encodeURIComponent(qrText)}&size=220&token=${encodeURIComponent(config.token)}`;
  const audioUrl = `${config.baseUrl}/media/demo-chord.wav?token=${encodeURIComponent(config.token)}`;

  return (
    <div className="play-grid">
      <section className="play-card">
        <div className="play-head">
          <span className="play-title">① CoreImage 实时生成二维码 PNG</span>
          <span className="metric-chip">/generate/qr</span>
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
              由 Native <code>CIQRCodeGenerator</code> 渲染 PNG 经 <code>127.0.0.1</code> 返回
            </div>
          </div>
        </div>
      </section>

      <section className="play-card">
        <div className="play-head">
          <span className="play-title">② Range 206 分片流式音频</span>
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
          <div className="muted-sm">点击 GET 读设备状态，或 POST 实测读取 HTTP Body</div>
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
    </div>
  );
};
