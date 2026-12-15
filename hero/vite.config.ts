import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';

// Builds a single script + stylesheet that the static index.html loads
// into <div id="hero-root">. Output: ../js/hero/hero.js and hero.css.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: '../js/hero',
    emptyOutDir: true,
    lib: { entry: 'src/main.tsx', name: 'AmbrandHero', formats: ['es'], fileName: () => 'hero.js' },
    rollupOptions: { output: { assetFileNames: 'hero[extname]' } },
  },
});
