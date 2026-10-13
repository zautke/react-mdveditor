import path from 'path'
import { existsSync, readFileSync } from 'fs'
import { homedir } from 'os'
import { defineConfig, loadEnv } from 'vite'
import type { UserConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { themePrePaintScript } from '@abmex/ui/theme-toggle'
import { mdeServerPlugin } from './src/lib/vite-plugin-mde-server'
import { THEME_STORAGE_KEY } from './src/lib/theme-storage-key'
import { waitForSidecarHealthy } from './scripts/sidecar-health.mjs'

function parsePort(value: string | undefined, fallback: number): number {
  const port = Number.parseInt(value ?? '', 10)
  return Number.isFinite(port) ? port : fallback
}

function loadDevHttpsConfig(env: Record<string, string | undefined>) {
  // Config SSoT: honor the cert/key paths declared in .env first. These resolve
  // identically on the host and inside the dev container (cwd === repo root),
  // so HTTPS works in both without duplicating certs into docker/dev-https.
  if (
    env.MDE_DEV_HTTPS === 'true' &&
    env.MDE_DEV_TLS_CERT_PATH &&
    env.MDE_DEV_TLS_KEY_PATH
  ) {
    const certFile = path.resolve(__dirname, env.MDE_DEV_TLS_CERT_PATH)
    const keyFile = path.resolve(__dirname, env.MDE_DEV_TLS_KEY_PATH)
    if (existsSync(certFile) && existsSync(keyFile)) {
      return {
        cert: readFileSync(certFile),
        key: readFileSync(keyFile),
      }
    }
  }

  const candidateDirs = [
    path.resolve(homedir(), '.local', 'state', 'mdeditor', 'dev-https'),
    path.resolve(__dirname, 'docker/dev-https'),
  ]

  for (const dir of candidateDirs) {
    const certFile = path.resolve(dir, 'server.crt')
    const keyFile = path.resolve(dir, 'server.key')

    if (!existsSync(certFile) || !existsSync(keyFile)) {
      continue
    }

    return {
      cert: readFileSync(certFile),
      key: readFileSync(keyFile),
    }
  }

  return undefined
}

export default defineConfig(async ({ mode, command }): Promise<UserConfig> => {
  // Real process env wins over the .env file. The .env file is baked into the dev
  // image, and its values are host-shaped (Windows paths, 127.0.0.1 origins); the
  // container gets the correct values injected by compose. Loading .env last would
  // override them and point the /api/db proxy at the container's own loopback.
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const appPort = parsePort(env.MDE_APP_PORT, 5200)
  const devPort = parsePort(env.MDE_DEV_PORT, 5250)
  const sidecarPort = parsePort(
    env.MDE_SIDECAR_INTERNAL_PORT ?? env.MDE_URL_SIDECAR_PORT,
    5280,
  )
  const host = env.MDE_HOST ?? 'localhost'
  const sidecarOrigin =
    env.MDE_EXTRACT_PROXY_ORIGIN ?? `http://localhost:${sidecarPort}`
  const dbSidecarOrigin = env.MDE_DB_PROXY_ORIGIN
  if (command === 'serve') {
    if (!dbSidecarOrigin) throw new Error('MDE_DB_PROXY_ORIGIN must be configured')
    // Retrying gate, not a single probe: a rejection here aborts config loading
    // and kills the dev server, which `restart: unless-stopped` then turns into
    // a crash loop. See waitForSidecarHealthy for the full rationale.
    await waitForSidecarHealthy(dbSidecarOrigin, {
      onRetry: ({ attempt, error }) => {
        console.warn(
          `[mde] db sidecar at ${dbSidecarOrigin} not ready ` +
            `(attempt ${attempt}: ${error.message}); retrying…`,
        )
      },
    })
  }

  return {
    plugins: [
      react({
        jsxRuntime: 'automatic'
      }),
      tailwindcss(),
      mdeServerPlugin(),
      {
        // Theme pre-paint: applies the stored (or OS) theme before first paint.
        name: 'mde-theme-pre-paint',
        transformIndexHtml: () => [
          { tag: 'script', children: themePrePaintScript(THEME_STORAGE_KEY, 'class'), injectTo: 'head-prepend' },
        ],
      },
    ],
    resolve: {
      // The linked @abmex/ui kit carries its own react copy; two Reacts = null dispatcher.
      dedupe: ['react', 'react-dom', 'react/jsx-runtime'],
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: devPort,
      host: true,
      origin: env.MDE_DEV_ORIGIN,
      allowedHosts: [host, 'localhost', '127.0.0.1'],
      https: loadDevHttpsConfig(env),
      proxy: {
        '/api/extract': {
          target: sidecarOrigin,
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/api/, ''),
        },
        '/api/db': {
          target: dbSidecarOrigin ?? 'http://127.0.0.1:1',
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/api\/db/, ''),
        },
        '/api/modules': {
          target: env.MDE_MODULES_PROXY_ORIGIN ?? 'http://127.0.0.1:1',
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/api\/modules/, ''),
        },
      },
    },
    preview: {
      port: appPort,
      host: true,
      allowedHosts: [host, 'localhost', '127.0.0.1'],
    },
    build: {
      minify: 'esbuild',
      sourcemap: false,
      target: 'esnext',
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom'],
            markdown: ['react-markdown', 'react-syntax-highlighter', 'remark-gfm', 'rehype-raw', 'rehype-slug'],
            'react-preview': ['react-runner']
          }
        }
      }
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-markdown']
    }
  }
})
