import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

// base relativa: el artifact sirve los archivos desde su propia carpeta
export default defineConfig({
  base: './',
  plugins: [react(), tailwind()],
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  test: { environment: 'node' },
} as any);
