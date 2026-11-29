import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022', sourcemap: false, ...(mode === 'manual' ? { rolldownOptions: { output: { codeSplitting: false, entryFileNames: 'assets/rightful-v3.js', assetFileNames: 'assets/rightful-v3.[ext]' } } } : {}) },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'regression/**/*.test.js'],
    restoreMocks: true,
  },
}));
