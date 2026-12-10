/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Firebase SDK 本身就接近 1 MB，調高提示門檻
  build: { chunkSizeWarningLimit: 1200 },
  test: {
    environment: 'node',
  },
})
