import { defineConfig, type UserConfig } from 'tsdown';

const config: UserConfig = defineConfig({
  entry: ['src/index.ts', 'src/web.ts'],
  platform: 'neutral',
  target: 'es2022',
  fixedExtension: false,
  dts: true,
  banner: {
    // Bundling drops these from the sources, and without them the types do not compile in projects
    // that do not already include them.
    dts: '/// <reference types="web-bluetooth" />\n/// <reference lib="esnext.disposable" />',
  },
  sourcemap: true,
  publint: { level: 'suggestion' },
  attw: { profile: 'esm-only', level: 'error' },
  failOnWarn: true,
});

export default config;
