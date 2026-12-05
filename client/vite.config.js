import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups'
    },
    proxy: {
      '/api/accounts': {
        target: 'http://localhost:5000',
        changeOrigin: true
      },
      '/api/tradingview-scanner': {
        target: 'https://scanner.tradingview.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace('/api/tradingview-scanner', '')
      }
    }
  }
})
