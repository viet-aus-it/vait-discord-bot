import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    coverage: {
      enabled: true,
      provider: 'v8',
      clean: true,
      include: ['src/**/*.ts'],
      exclude: [
        '**/generated/**',
        'src/shared/lib/random.*',
        'src/config.ts',
        'src/shared/discord/deploy-command.ts',
        'src/shared/db/**.ts',
        'src/shared/discord/client.ts',
        'src/*-commands/index.ts',
      ],
    },
    env: {
      TOKEN: 'test-token',
      CLIENT_ID: 'test-client-id',
    },
    clearMocks: true,
    setupFiles: ['./test/mocks/database/per-file-db.ts', './test/mocks/msw/setup.ts'],
    globalSetup: ['./test/mocks/database/globalSetup.ts'],
  },
});
