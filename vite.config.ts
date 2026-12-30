import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: {
      '@core': fileURLToPath(new URL('./core', import.meta.url)),
      '@assets': fileURLToPath(new URL('./assets', import.meta.url)),
    },
    dedupe: ['react', 'react-dom', 'three'],
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
    // Opened in a browser, this server shows the phone page, answered by the running app.
    proxy: { '/api': 'http://127.0.0.1:2946' },
  },
  // The Draco loader finds its decoder next to its own file, so it cannot be prebundled.
  optimizeDeps: { exclude: ['three/addons/loaders/DRACOLoader.js'] },
  envPrefix: ['VITE_', 'TAURI_'],
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'vendor-three'
          if (id.includes('node_modules/react')) return 'vendor-react'
        },
      },
    },
  },
})
