import { defineConfig } from '@playwright/test';

const E2E_PORT = 3499;

export default defineConfig({
  testDir: './testes/testes-na-tela',
  timeout: 30000,
  use: {
    baseURL: `http://127.0.0.1:${E2E_PORT}`,
    headless: true
  },
  webServer: {
    command: 'node codigo-do-sistema/infraestrutura-do-programa/servidor-local/iniciar-servidor.js',
    url: `http://127.0.0.1:${E2E_PORT}/api/v1/health`,
    reuseExistingServer: false,
    env: {
      OFICINA_PORT: String(E2E_PORT),
      OFICINA_DATA_DIR: '.tmp/e2e-data'
    }
  }
});