import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
const lab=process.env.VITE_CLOUD_LAB_URL
if(lab&&(!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(lab)))throw new Error('Origem do laboratório inválida')
export default defineConfig({
  plugins: [react(), {
    name: 'preview-csp', apply: 'build',
    transformIndexHtml: () => [{
      tag: 'meta', attrs: {'http-equiv':'Content-Security-Policy',content:`default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src https://accounts.google.com/gsi/ https://central-estudos-preview.onrender.com${lab?' '+lab:''}; style-src 'self' https://accounts.google.com/gsi/style; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'`}, injectTo:'head-prepend',
    }],
  }],
  base: './',
  server: { host: 'localhost', port: 8000, strictPort: true },
  preview: { host: 'localhost', port: 8000, strictPort: true },
})
