import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// GitHub Pages deployment: set base to '/<repo-name>/' when deploying
const base = process.env.GITHUB_PAGES ? `/${process.env.GITHUB_REPOSITORY?.split('/')[1] || 'central-de-estudos'}/` : '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    // PWA disabled due to workbox-build compatibility issue with Node.js
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      '/auth': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/catalogo': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/conteudo': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/disciplinas': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/jobs': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/operacoes': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
      '/integracoes': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'react-router-dom'],
          ui: ['lucide-react', 'clsx', 'tailwind-merge'],
        },
      },
    },
  },
})