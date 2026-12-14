import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)/,
            },
            {
              name: 'motion-vendor',
              test: /node_modules[\\/]framer-motion/,
            },
            {
              name: 'charts-vendor',
              test: /node_modules[\\/](recharts|d3-.*|victory-vendor)/,
            },
            {
              name: 'icons-vendor',
              test: /node_modules[\\/]react-icons/,
            },
            {
              name: 'network-vendor',
              test: /node_modules[\\/](axios|socket\.io-client|engine\.io-client)/,
            },
          ],
        },
      },
    },
  },
});
