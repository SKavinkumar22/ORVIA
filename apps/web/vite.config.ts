
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

function localArtwork(path: string) {
  return JSON.stringify(
    existsSync(new URL(`./public${path}`, import.meta.url))
      ? `url("${path}")`
      : '',
  )
}

export default defineConfig(({ mode }) => ({
  publicDir: 'public',
  define: {
    'import.meta.env.ORVIA_AUTH_ARTWORK': localArtwork('/images/auth/space-travel-auth-hero.png'),
    'import.meta.env.ORVIA_DASHBOARD_ARTWORK': localArtwork('/images/dashboard/passenger-dashboard.png'),
  },
  devtools: mode === 'inspect' ? { apply: 'serve' } : false,
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [react(), tailwindcss()],
}))
