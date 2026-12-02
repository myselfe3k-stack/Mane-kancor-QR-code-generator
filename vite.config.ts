import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

// `npm run dev:https` serves over HTTPS on your LAN so phone cameras work
// (browsers only allow camera access on https:// or localhost).
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'https' ? [basicSsl()] : [])],
  // Listen on IPv4 and IPv6 so both http://localhost and http://127.0.0.1 work.
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: {
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          xlsx: ['xlsx'],
          scanner: ['html5-qrcode'],
        },
      },
    },
  },
}));
