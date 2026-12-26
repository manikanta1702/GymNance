import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    // Dev only: send /api calls to the local API server.
    // This lets a phone reach the API through the same tunnel as the client.
    proxy: {
      "/api": "http://127.0.0.1:5000",
    },
  },
})