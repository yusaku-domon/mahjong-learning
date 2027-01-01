import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

const WORKER = 'sw.js';
const sha = (body: string | Uint8Array) => createHash('sha256').update(body).digest('hex');
/** Every file in a folder with its SHA-256, in a fixed order. */
export function sumsOf(folder: string): Record<string, string> {
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && !f.name.startsWith('.'));
  const paths = files.map(f => join(f.parentPath, f.name).slice(folder.length + 1).split(sep).join('/')).filter(p => p !== WORKER).sort();
  return Object.fromEntries(paths.map(p => [p, sha(readFileSync(join(folder, p)))]));
}
/** The worker for these files. It changes whenever one of them does, which is how a browser sees a new version. */
export const fillIn = (source: string, sums: Record<string, string>): string =>
  source.replace('__VERSION__', () => sha(JSON.stringify(sums)).slice(0, 12)).replace('__FILES__', () => JSON.stringify(sums, null, 1));
/** Writes the worker that keeps the app on the device, once everything else is built. */
export function offline(): Plugin {
  let folder = '';
  return {
    name: 'offline', apply: 'build',
    configResolved(config) { folder = resolve(config.root, config.build.outDir); },
    closeBundle() { writeFileSync(join(folder, WORKER), fillIn(readFileSync(new URL('./sw.js', import.meta.url), 'utf8'), sumsOf(folder))); },
  };
}
