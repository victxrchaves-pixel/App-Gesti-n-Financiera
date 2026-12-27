import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// En «tauri ios dev» con un iPhone de verdad, Tauri pasa la IP del Mac para que el móvil llegue al servidor.
const hostTauri = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.TAURI_DEV_HOST;

// Configuración pensada para Tauri: puerto fijo y sin abrir el navegador.
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'neto-offline',
      apply: 'build',
      enforce: 'post',
      async generateBundle(_, bundle) {
        const archivos = [
          'index.html',
          'manifest.webmanifest',
          'icons/neto192.png',
          'icons/neto512.png',
          ...Object.keys(bundle).filter((x) => /\.(js|css)$/.test(x)),
        ];
        const sw = await this.fs.readFile('src/sw.txt', { encoding: 'utf8' });
        this.emitFile({
          type: 'asset',
          fileName: 'neto-sw.js',
          source:
            'const VERSION=' +
            JSON.stringify(crypto.randomUUID()) +
            ', ASSETS=' +
            JSON.stringify(archivos) +
            ';\n' +
            sw,
        });
      },
    },
  ],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    host: hostTauri || false,
    hmr: hostTauri ? { protocol: 'ws', host: hostTauri, port: 1421 } : undefined,
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: ['es2022', 'safari16'], outDir: 'dist' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
