import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/WKLocalImageDemo-Web/',
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    sourcemap: false,
  },
});
