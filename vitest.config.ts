import { defineConfig, type ViteUserConfig } from 'vitest/config';

const config: ViteUserConfig = defineConfig({
  test: {
    coverage: {
      include: ['src'],
      thresholds: { 100: true },
    },
  },
});

export default config;
