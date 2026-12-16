import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react(), {
    name: 'preview-csp', apply: 'build',
    transformIndexHtml: () => [{
      tag: 'meta', attrs: {'http-equiv':'Content-Security-Policy',content:"default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src https://accounts.google.com/gsi/ https://central-estudos-preview.onrender.com; style-src 'self' https://accounts.google.com/gsi/style; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'"}, injectTo:'head-prepend',
    }],
  }],
  base: './',
  server: { host: 'localhost', port: 8000, strictPort: true },
  preview: { host: 'localhost', port: 8000, strictPort: true },
})
