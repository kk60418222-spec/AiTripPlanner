import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
// Configure the dev server port here. Change `port` to your preferred port.
// If you want Vite to error when the port is in use, set `strictPort: true`.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Explicit HMR websocket port to avoid conflicts when multiple dev servers/processes run
    hmr: {
      // choose a port unlikely to collide; change if you still see conflicts
      port: 24680,
    },
  },
  // Help Vite pre-bundle common deps for faster cold-starts
  optimizeDeps: {
    include: ['react', 'react-dom'],
  },
})