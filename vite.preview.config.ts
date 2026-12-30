import { fileURLToPath, URL } from 'node:url'
import { defineConfig, mergeConfig } from 'vite'
import base from './vite.config'

// The app's screens in a browser: native calls are mocked, site requests go through this server.
export default mergeConfig(
  base,
  defineConfig({
    resolve: { alias: { '@tauri-apps/plugin-http': fileURLToPath(new URL('./src/preview/http.ts', import.meta.url)) } },
    server: {
      port: 1421,
      strictPort: false,
      proxy: {
        '/__site': {
          target: 'https://www.citadelsc.com',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/__site/, ''),
          headers: { 'x-citadelle-app': process.env.npm_package_version ?? '', 'user-agent': 'CitadelleApp' },
          // The site refuses images requested from another site's page.
          configure: (proxy) => {
            proxy.on('proxyReq', (req) => {
              req.removeHeader('referer')
              req.removeHeader('origin')
            })
          },
        },
      },
    },
  }),
)
