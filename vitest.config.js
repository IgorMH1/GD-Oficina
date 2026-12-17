import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'testes/testes-de-regras/**/*.test.js',
      'testes/testes-do-banco-e-servidor/**/*.test.js'
    ],
    exclude: ['testes/testes-na-tela/**', 'node_modules/**', 'dist/**']
  }
});