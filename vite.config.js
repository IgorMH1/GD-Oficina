import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  root: path.resolve('codigo-do-sistema/telas-do-sistema'),
  plugins: [react()],
  build: {
    outDir: path.resolve('dist/telas-prontas'),
    emptyOutDir: true
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3456',
        changeOrigin: false
      }
    }
  }
});