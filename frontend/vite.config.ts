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
    // VitePWA({
    //   registerType: 'autoUpdate',
    //   includeAssets: ['favicon.ico', 'robots.txt'],
    //   manifest: {
    //     name: 'Central de Estudos',
    //     short_name: 'Central',
    //     description: 'Gerenciamento de estudos com NotebookLM e Google Drive',
    //     theme_color: '#A63870',
    //     background_color: '#FAF3F7',
    //     display: 'standalone',
    //     icons: [
    //       {
    //         src: `${base}icon-192.png`,
    //         sizes: '192x192',
    //         type: 'image/png',
    //       },
    //       {
    //         src: `${base}icon-512.png`,
    //         sizes: '512x512',
    //         type: 'image/png',
    //       },
    //     ],
    //   },
    // }),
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