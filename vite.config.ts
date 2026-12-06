import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const config = defineConfig({
server: {
    host: '127.0.0.1',
    port: 3000,
    allowedHosts: ['52-74-200-241.sslip.io'],
  },
  preview: {
    host: '127.0.0.1',
    port: 3000,
    allowedHosts: ['52-74-200-241.sslip.io'],
  },
  resolve: { tsconfigPaths: true },
  plugins: [devtools(), tailwindcss(), tanstackStart(), viteReact()],
})

export default config
