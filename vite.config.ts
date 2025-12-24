/// <reference types="vitest/config" />
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  server: {
    port: 3000,
    open: true
  },

  // Vitest configuration
  // Teaching point: By configuring tests here, they share the same path aliases
  // and build settings as your application. No duplicate config to maintain!
  test: {
    // Use happy-dom for faster DOM operations (vs jsdom)
    environment: 'happy-dom',

    // Enable global test functions (describe, it, expect) without imports
    globals: true,

    // Where to find test files
    include: ['src/**/*.{test,spec}.{ts,tsx}'],

    // Setup files run before each test file
    setupFiles: ['./src/test/setup.ts'],

    // Coverage configuration (run with --coverage flag)
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.ts', 'src/**/*.vue'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.spec.ts',
        'src/test/**',
        'src/main.ts'
      ]
    }
  }
})
