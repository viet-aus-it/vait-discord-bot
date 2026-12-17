import path from 'node:path';

import copy from 'rollup-plugin-copy';
import { defineConfig } from 'tsdown';

const isProductionBuild = () => process.env.NODE_ENV === 'production';

const binPath = path.resolve('bin');

const outputPath = path.resolve('build');

const cowPath = path.resolve('node_modules', 'cowsay', 'cows', 'default.cow');

export default defineConfig({
  platform: 'node',
  target: 'node24',
  unbundle: false,
  minify: true,
  entry: [
    path.resolve(binPath, 'main.ts'),
    path.resolve(binPath, 'broadcast-reminder.ts'),
    path.resolve(binPath, 'autobump.ts'),
    path.resolve(binPath, 'birthday-announcements.ts'),
    path.resolve(binPath, 'cleanup-expired-referrals.ts'),
    path.resolve(binPath, 'telemetry.ts'),
  ],
  outDir: path.resolve(outputPath, 'server'),
  format: ['cjs', 'esm'],
  dts: false,
  sourcemap: isProductionBuild() ? 'inline' : false,
  clean: true,
  plugins: [
    copy({
      verbose: true,
      targets: [
        {
          src: [cowPath],
          dest: [path.resolve(outputPath, 'cows')],
        },
      ],
    }),
  ],
});
