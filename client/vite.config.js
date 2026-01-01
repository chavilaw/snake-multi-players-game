import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    // Proxy websocket and /api to the backend during development
    proxy: {
      // socket.io default path is /socket.io
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true
      },
      // optional API proxy example
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        secure: false
      }
    }
  }
});