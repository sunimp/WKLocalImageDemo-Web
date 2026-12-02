# WKLocalImageDemo-Web

配套 [WKLocalImageDemo](https://github.com/sunimp/WKLocalImageDemo) 的独立 React 18 HTTPS H5 页面，部署在 GitHub Pages（`https://sunimp.github.io/WKLocalImageDemo-Web/`），用于真实验证 **HTTPS Origin → iOS `WKURLSchemeHandler` (`app-local://`)** 跨源 `fetch()`、CORS Preflight、ImageIO 下采样、CoreImage 二维码、`Range 206` 音频流、离线 JSON API、`ETag 304` 与 `AbortController` 取消保护。

## 开发与构建

```bash
npm install
npm run build   # 产出静态文件到 docs/，供 GitHub Pages (main:/docs) 直接托管
```

## License

MIT © 2026 Sun
