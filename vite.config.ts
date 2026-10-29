import { defineConfig, loadEnv } from 'vite'
import { assertPublicKeyOnly } from './src/auth/config.ts'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  assertPublicKeyOnly(loadEnv(mode, '.', 'VITE_'))
  return { plugins: [react(), tailwindcss()] }
})
