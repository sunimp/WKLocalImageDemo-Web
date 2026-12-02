# WKLocalImageDemo-Web

配套 [WKLocalImageDemo](https://github.com/sunimp/WKLocalImageDemo) 的独立 React 18 HTTPS H5 页面，部署在 GitHub Pages（`https://sunimp.github.io/WKLocalImageDemo-Web/`）。

保留真实 `https://sunimp.github.io` Origin（不隔离 Cookie / LocalStorage），通过标准 `fetch()` 访问 iOS 宿主提供的本机 Loopback HTTP Server（`http://127.0.0.1:<port>`，W3C / WebKit 豁免 HTTPS Mixed Content），完整演示本地 Bundle / 沙盒图片读取、CORS 白名单、`OPTIONS` Preflight、一次性 Token 鉴权、ImageIO 下采样、CoreImage 实时二维码、`Range 206` 音频流、离线 JSON API 与 `ETag 304`。

## 开发与构建

```bash
npm install
npm run build   # 产出静态文件到 docs/，供 GitHub Pages (main:/docs) 直接托管
```

## License

MIT © 2026 Sun
