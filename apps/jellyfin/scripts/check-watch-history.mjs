import assert from 'node:assert/strict'
import { readFile, mkdtemp, mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import ts from 'typescript'

const module = { exports: {} }
vm.runInNewContext(ts.transpileModule(await readFile(new URL('../electron/watch-history.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, { exports: module.exports, require: createRequire(import.meta.url), URL, Buffer, fetch, AbortSignal })
const { cleanWatchTitle, watchUrl, mergeWatch, WatchHistory } = module.exports
assert.equal(cleanWatchTitle(' Watch The Long Way  | Netflix ', 'Netflix'), 'The Long Way')
assert.equal(cleanWatchTitle('A film – Disney+', 'Disney+'), 'A film')
assert.equal(cleanWatchTitle('A - Film', 'Netflix'), 'A - Film')
assert.equal(cleanWatchTitle('', 'Max'), '')
assert.equal(watchUrl('https://example.test/watch/1?utm_source=app&v=2#play'), 'https://example.test/watch/1?v=2')
assert.equal(watchUrl('https://example.test/#/watch/2'), 'https://example.test/#/watch/2')
for (const url of ['javascript:alert(1)', 'https://x/login', 'https://x/ap/signin', 'https://x/watch?token=secret', 'https://user:pass@x/watch', 'https://x/private/1', 'https://x/#/login', 'https://x/#access_token=secret']) assert.throws(() => watchUrl(url))
const entry = (i, patch = {}) => ({ id: String(i), serviceId: 'netflix', serviceName: 'Netflix', title: 'Film ' + i, url: 'https://example.test/watch/' + i, timestamp: i, ...patch })
let entries = []
for (let i = 0; i < 40; i++) entries = mergeWatch(entries, entry(i))
assert.equal(entries.length, 30); assert.equal(entries[0].id, '39')
entries = mergeWatch(entries, entry(50, { url: entries[0].url })); assert.equal(entries.length, 30)
entries = mergeWatch(entries, entry(51, { title: entries[0].title.toUpperCase() })); assert.equal(entries.length, 30)
assert.equal(mergeWatch([entry(1)], entry(2, { serviceId: 'prime', title: 'Film 1' })).length, 2)
const directory = await mkdtemp(path.join(os.homedir(), 'valvefin-watch-test-'))
try {
  let history = new WatchHistory(directory)
  assert.equal(history.snapshot().remember, true); assert.equal(history.snapshot().entries.length, 0)
  const service = { id: 'netflix', name: 'Netflix' }
  for (const data of [null, {}, { title: 'Sign in | Netflix' }, { title: 'Private browsing' }, { title: 'Netflix' }]) await history.record(service, 'https://x/watch/1', data)
  assert.equal(history.snapshot().entries.length, 0)
  history.configure(false); await history.record(service, 'https://x/watch/1', { title: 'Film' }); assert.equal(history.snapshot().entries.length, 0)
  history.configure(true); await history.record(service, 'https://x/watch/1', { title: 'Film | Netflix', progress: 23, duration: 120, artwork: 'file:///etc/passwd' })
  assert.equal(history.snapshot().entries[0].title, 'Film'); assert.equal(history.snapshot().entries[0].progress, 23); assert.equal(history.snapshot().entries[0].artwork, undefined)
  history = new WatchHistory(directory); assert.equal(history.snapshot().entries.length, 1)
  const artworkDirectory = path.join(directory, 'watch-artwork'), filename = 'f'.repeat(64)
  await mkdir(artworkDirectory)
  await writeFile(path.join(artworkDirectory, filename), JSON.stringify({ type: 'image/png', data: 'iVBORw0KGgo=' }))
  const saved = JSON.parse(await readFile(path.join(directory, 'watch-history.json'), 'utf8')); saved.entries[0].artwork = filename
  await writeFile(path.join(directory, 'watch-history.json'), JSON.stringify(saved))
  history = new WatchHistory(directory); assert.equal(history.snapshot().entries[0].artwork, 'data:image/png;base64,iVBORw0KGgo=')
  await writeFile(path.join(artworkDirectory, filename), JSON.stringify({ type: 'image/svg+xml', data: 'unsafe' }))
  assert.equal(history.snapshot().entries[0].artwork, undefined)
  assert.throws(() => history.configure('yes')); assert.throws(() => history.remove(null))
  history.remove(history.snapshot().entries[0].id); assert.equal(history.snapshot().entries.length, 0)
  assert.equal((await readdir(artworkDirectory)).length, 0)
  await history.record(service, 'https://x/watch/1', { title: 'Film' }); history.clear(); assert.equal(history.snapshot().entries.length, 0)
  assert.ok(existsSync(path.join(directory, 'watch-history.json')))
  await writeFile(path.join(directory, 'watch-history.json'), '{broken'); assert.equal(new WatchHistory(directory).snapshot().entries.length, 0)
  console.log('PASS watch history: title suffix cleaning; canonical URL/title dedupe per service; newest 30; empty/corrupt state; opt-out, clear/remove, persistence/offline artwork cleanup, progress and login/private/sensitive URL/artwork rejection')
} finally { await rm(directory, { recursive: true, force: true }) }
