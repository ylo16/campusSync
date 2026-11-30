import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the API runs on port 4000; in Docker nginx proxies /api instead.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: { '/api': 'http://localhost:4000' },
  },
});
