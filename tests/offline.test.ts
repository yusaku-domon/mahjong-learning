import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { fillIn, sumsOf } from '../tools/offline';

const source = readFileSync('tools/sw.js', 'utf8'), HOME = 'https://example.test/app/';
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const sums = (files: Record<string, string>) => Object.fromEntries(Object.entries(files).map(([p, text]) => [p, sha(text)]));
/** Runs the worker for some files, against a server that has others. */
function worker(files: Record<string, string>, server: Record<string, string>, store = new Map<string, Map<string, Response>>()) {
  const on: Record<string, (event: unknown) => void> = {}, asked: string[] = [], did: string[] = [];
  const fetch = async (what: string | { url: string }) => {
    const url = typeof what === 'string' ? what : what.url, path = url.split('?')[0]!.slice(HOME.length);
    asked.push(path);
    return path in server ? new Response(server[path]) : new Response('', { status: 404 });
  };
  const open = async (name: string) => {
    const kept = store.get(name) ?? store.set(name, new Map()).get(name)!;
    return { put: async (key: string, r: Response) => { kept.set(key, r); }, match: async (key: string) => kept.get(key)?.clone() };
  };
  const self = { location: { href: HOME + 'sw.js' }, clients: { claim: async () => { did.push('claim'); } }, skipWaiting: () => did.push('skip'), addEventListener: (name: string, f: (event: unknown) => void) => { on[name] = f; } };
  runInNewContext(fillIn(source, sums(files)), { self, caches: { open, keys: async () => [...store.keys()], delete: async (name: string) => store.delete(name) }, fetch, crypto, URL, Response, Uint8Array });
  const run = async (name: string) => { let done: Promise<unknown> | undefined; on[name]!({ waitUntil: (p: Promise<unknown>) => { done = p; } }); await done; };
  const get = async (url: string, method = 'GET') => { let answer: Promise<Response> | undefined; on.fetch!({ request: { url, method }, respondWith: (p: Promise<Response>) => { answer = p; } }); return answer && (await answer).text(); };
  return { run, get, store, asked, did, say: (data: unknown) => on.message!({ data }) };
}
const V1 = { 'index.html': 'one', 'assets/a.js': 'a', 'fonts/b.woff2': 'b' }, V2 = { ...V1, 'index.html': 'two' };
describe('the worker that keeps the app', () => {
  it('answers from the device, without asking the server', async () => {
    const w = worker(V1, V1);
    await w.run('install');
    w.asked.length = 0;
    expect(await Promise.all([w.get(HOME), w.get(HOME + '?x=1'), w.get(HOME + 'index.html'), w.get(HOME + 'assets/a.js'), w.get(HOME + 'fonts/b.woff2')])).toEqual(['one', 'one', 'one', 'a', 'b']);
    expect(w.asked).toEqual([]);
  });
  it('leaves everything else alone', async () => {
    const w = worker(V1, V1);
    await w.run('install');
    for (const url of ['https://example.test/other/', 'https://other.test/app/index.html', HOME + 'missing.js']) expect(await w.get(url), url).toBeUndefined();
    expect(await w.get(HOME, 'POST')).toBeUndefined();
  });
  it('takes no version that is mixed or not whole', async () => {
    for (const server of [V1, { 'index.html': 'two' }]) {
      const w = worker(V2, server);
      await expect(w.run('install')).rejects.toThrow();
      expect(w.store.size).toBe(0);
    }
  });
  it('waits to be asked, and then clears away its own old files only', async () => {
    const store = new Map([['other-app', new Map<string, Response>()]]), old = worker(V1, V1, store);
    await old.run('install');
    const w = worker(V2, V2, store);
    await w.run('install');
    expect([w.did, store.size, await old.get(HOME), await w.get(HOME)]).toEqual([[], 3, 'one', 'two']);
    w.say('something');
    expect(w.did).toEqual([]);
    w.say('switch');
    await w.run('activate');
    expect([w.did, [...store.keys()][0], store.size, await w.get(HOME)]).toEqual([['skip', 'claim'], 'other-app', 2, 'two']);
  });
});
describe('the list of files', () => {
  let folder = '';
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  it('has every file but the worker, and a version that changes with them', () => {
    folder = mkdtempSync(join(tmpdir(), 'mahjong-offline-'));
    mkdirSync(join(folder, 'assets'));
    for (const [name, text] of [['index.html', 'x'], ['assets/a.js', 'y'], ['sw.js', 'z'], ['.DS_Store', 'q']] as const) writeFileSync(join(folder, name), text);
    const before = sumsOf(folder), first = fillIn(source, before);
    expect(before).toEqual({ 'assets/a.js': sha('y'), 'index.html': sha('x') });
    expect(first).not.toMatch(/__(VERSION|FILES)__/);
    expect(fillIn(source, sumsOf(folder))).toBe(first);
    writeFileSync(join(folder, 'assets/a.js'), 'changed');
    const version = (text: string) => /VERSION = '(\w+)'/.exec(text)![1];
    expect(version(fillIn(source, sumsOf(folder)))).not.toBe(version(first));
  });
});
describe('the app on the home screen', () => {
  it('has the files that the manifest and the page name', () => {
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { icons: { src: string; sizes: string }[] };
    const sizeOf = (path: string) => { const png = readFileSync('public/' + path); return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`; };
    for (const { src, sizes } of manifest.icons) expect(sizeOf(src)).toBe(sizes);
    expect(readFileSync('index.html', 'utf8')).toContain('rel="apple-touch-icon" href="/icons/icon-180.png"');
    expect(sizeOf('icons/icon-180.png')).toBe('180x180');
  });
});
