import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

const rootDir = fileURLToPath(new URL('.', import.meta.url))
// Keep this fallback aligned with frontend/.env and src/services/api.js.
const DEFAULT_API_BASE_URL = 'https://lubricate-movable-dawdler.ngrok-free.dev'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, rootDir, '')
  const backendTarget = (env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, '')
  const isHttpsTarget = backendTarget.startsWith('https://')
  const proxyAgent = isHttpsTarget
    ? new https.Agent({ keepAlive: true, maxSockets: 6 })
    : new http.Agent({ keepAlive: true, maxSockets: 6 })

  const stripMediaPipeSourceMap = {
    name: 'strip-mediapipe-sourcemap',
    enforce: 'pre',
    load(id) {
      const cleanId = id.split('?')[0].replace(/\\/g, '/')
      if (cleanId.endsWith('@mediapipe/tasks-vision/vision_bundle.mjs')) {
        const raw = fs.readFileSync(cleanId, 'utf8')
        return { code: raw.replace(/\/\/# sourceMappingURL=.*$/gm, ''), map: null }
      }
      return null
    }
  }

  return {
    plugins: [stripMediaPipeSourceMap, react()],
    cacheDir: '.vite-cache',
    resolve: {
      dedupe: ['react', 'react-dom']
    },
    optimizeDeps: {
      include: ['i18next', 'react-i18next', 'pdfjs-dist', 'mammoth', 'tesseract.js'],
      exclude: ['@mediapipe/tasks-vision']
    },
    server: {
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
          agent: proxyAgent,
          proxyTimeout: 20000,
          timeout: 20000,
          headers: {
            'ngrok-skip-browser-warning': 'true'
          }
        },
        '/pincode-api': {
          target: 'https://api.postalpincode.in',
          changeOrigin: true,
          secure: true,
          rewrite: (path) => path.replace(/^\/pincode-api/, '')
        }
      }
    }
  }
})
