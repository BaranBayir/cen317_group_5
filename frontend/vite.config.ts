import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5193',
        changeOrigin: true,
        secure: false,
      },
      '/hubs': {
        target: 'http://localhost:5193',
        changeOrigin: true,
        secure: false,
        ws: true,
      },
    },
  },
})

