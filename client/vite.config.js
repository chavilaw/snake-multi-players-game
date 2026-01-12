import { defineConfig } from 'vite';

// Get server URL from environment variable, default to localhost
const serverUrl = process.env.VITE_SERVER_URL || 'http://localhost:3000';

export default defineConfig({
  server: {
    host: '0.0.0.0', // Allow external connections (for mobile devices on same network)
    port: 5173,
    // Proxy websocket and /api to the backend during development
    proxy: {
      // socket.io default path is /socket.io
      '/socket.io': {
        target: serverUrl,
        ws: true,
        changeOrigin: true,
        secure: serverUrl.startsWith('https')
      },
      // optional API proxy example
      '/api': {
        target: serverUrl,
        changeOrigin: true,
        secure: serverUrl.startsWith('https')
      }
    }
  }
});