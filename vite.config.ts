import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// Libraries every screen needs, in files of their own: they change far less
// often than the app, so after a deploy a browser still has them cached
// (hashed names under /assets/, cached for good by nginx) and only fetches
// the app's own code again. Only packages that the first screen loads
// anyway are listed: putting one that only a lazy page uses (pdfjs-dist,
// qrcode, react-i18next's <Trans>) in here would add it to every first load.
const VENDOR_CHUNKS: Record<string, string[]> = {
  react: ['react', 'react-dom', 'scheduler', 'react-router', 'react-router-dom', 'use-sync-external-store'],
  vendor: ['@tanstack/query-core', '@tanstack/react-query', 'axios', 'i18next', 'i18next-browser-languagedetector', 'react-hot-toast', 'goober'],
}
const chunkOfPackage = new Map(Object.entries(VENDOR_CHUNKS).flatMap(([chunk, pkgs]) => pkgs.map(p => [p, chunk] as const)))

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const m = id.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//)
          return m ? chunkOfPackage.get(m[1]) : undefined
        },
      },
    },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      // Uploaded client-item photos live on the Go server (see
      // r.Static("/uploads", "./uploads") in main.go), not as a frontend
      // asset — without this, requests for /uploads/... hit Vite's own
      // static serving instead of being forwarded, and just 404.
      '/uploads': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})