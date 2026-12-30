/**
 * Install the packed library in an empty project, then compile and run a program that uses it, the
 * way a user would. Finds mistakes that the tests on the sources cannot see, such as types that are
 * missing from the package.
 *
 *     pnpm build && node scripts/test-package.ts
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const project = mkdtempSync(join(tmpdir(), 'moonboard-ble-'));
const tsc = join(root, 'node_modules/typescript/bin/tsc');

function run(command: string, args: string[], cwd: string): void {
  execFileSync(command, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
}

try {
  run('pnpm', ['pack', '--pack-destination', project], root);
  const tarball = readdirSync(project).find((name) => name.endsWith('.tgz'));
  writeFileSync(join(project, 'package.json'), '{ "private": true, "type": "module" }');
  copyFileSync(join(root, 'test/package/consumer.ts'), join(project, 'consumer.ts'));
  run('npm', ['install', '--no-audit', '--no-fund', `./${tarball}`], project);

  const options = ['--strict', '--target', 'es2022', '--lib', 'es2022,dom', 'consumer.ts'];
  run('node', [tsc, '--module', 'esnext', '--moduleResolution', 'bundler', ...options], project);
  run('node', [tsc, '--module', 'nodenext', ...options], project);
  run('node', ['consumer.js'], project);
  console.log('The package works.');
} finally {
  rmSync(project, { recursive: true, force: true });
}
