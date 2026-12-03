import assert from 'node:assert/strict'
import { readFile, mkdtemp, mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import ts from 'typescript'
import { Readable } from 'node:stream'
import { EventEmitter } from 'node:events'

const module = { exports: {} }
let addresses = [{ address: '93.184.216.34', family: 4 }], status = 200, mime = 'image/png', body = Buffer.from('artwork'), dnsError = false
const requests = [], require = createRequire(import.meta.url)
vm.runInNewContext(ts.transpileModule(await readFile(new URL('../electron/watch-history.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, { exports: module.exports, require: name => {
  if (name === 'node:dns/promises') return { lookup: async () => { if (dnsError) throw Error('DNS failure'); return addresses } }
  if (name === 'node:https') return { get: (options, callback) => { requests.push(options); const request = new EventEmitter(); queueMicrotask(() => { const response = Readable.from([body]); response.statusCode = status; response.headers = { 'content-type': mime, location: 'https://127.0.0.1/secret' }; callback(response) }); return request } }
  return require(name)
}, URL, Buffer, AbortSignal })
const { cleanWatchTitle, watchUrl, mergeWatch, WatchHistory, publicArtworkAddress } = module.exports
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
  const blocked = ['0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.31.1.1', '192.0.0.9', '192.0.2.1', '192.88.99.1', '192.168.1.1', '198.18.0.1', '198.51.100.1', '203.0.113.1', '224.0.0.1', '255.255.255.255', '::', '::1', '::ffff:127.0.0.1', '::ffff:8.8.8.8', '64:ff9b::7f00:1', '100::1', '2001::1', '2001:db8::1', '2002:7f00:1::', '3fff::1', 'fc00::1', 'fe80::1', 'ff02::1']
  for (const address of blocked) assert.equal(publicArtworkAddress(address), false, address)
  for (const address of ['8.8.8.8', '93.184.216.34', '2606:4700:4700::1111', '2001:4860:4860::8888']) assert.equal(publicArtworkAddress(address), true, address)
  const recordArt = async artwork => { history.clear(); requests.length = 0; await history.record(service, 'https://x/watch/1', { title: 'Film', artwork }); return history.snapshot().entries[0].artwork }
  for (const address of blocked) { addresses = [{ address, family: address.includes(':') ? 6 : 4 }]; assert.equal(await recordArt('https://cdn.example/art'), undefined); assert.equal(requests.length, 0, address) }
  for (const url of ['http://93.184.216.34/art', 'http://x/art', 'https://127.0.0.1/art', 'https://2130706433/art', 'https://[::1]/art', 'https://[::ffff:127.0.0.1]/art', 'https://user:pass@cdn.example/art']) { assert.equal(await recordArt(url), undefined); assert.equal(requests.length, 0, url) }
  addresses = [{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.1', family: 4 }]; assert.equal(await recordArt('https://cdn.example/art'), undefined); assert.equal(requests.length, 0)
  addresses = []; assert.equal(await recordArt('https://cdn.example/art'), undefined); assert.equal(requests.length, 0)
  dnsError = true; assert.equal(await recordArt('https://cdn.example/art'), undefined); assert.equal(requests.length, 0); dnsError = false
  addresses = [{ address: '93.184.216.34', family: 4 }]
  assert.equal(await recordArt('https://cdn.example/art'), 'data:image/png;base64,YXJ0d29yaw==')
  assert.equal(requests.length, 1); assert.equal(requests[0].hostname, '93.184.216.34'); assert.equal(requests[0].servername, 'cdn.example'); assert.deepEqual(Object.keys(requests[0].headers), ['Host']); assert.equal(requests[0].headers.Host, 'cdn.example'); assert.notEqual(requests[0].rejectUnauthorized, false)
  assert.equal(new WatchHistory(directory).snapshot().entries[0].artwork, 'data:image/png;base64,YXJ0d29yaw==')
  status = 302; assert.equal(await recordArt('https://cdn.example/redirect'), undefined); assert.equal(requests.length, 1)
  status = 200; mime = 'image/svg+xml'; assert.equal(await recordArt('https://cdn.example/art'), undefined)
  mime = 'image/png'; body = Buffer.alloc(2_000_001); assert.equal(await recordArt('https://cdn.example/art'), undefined)
  console.log('PASS artwork SSRF guard: HTTPS only; private/reserved IPv4/IPv6 literals and DNS answers, mixed/empty/failed DNS refused before requests; public DNS pinned to validated IP with original TLS name/Host; redirects rejected; raster size limits and offline cache preserved')
  console.log('PASS watch history: title suffix cleaning; canonical URL/title dedupe per service; newest 30; empty/corrupt state; opt-out, clear/remove, persistence/offline artwork cleanup, progress and login/private/sensitive URL/artwork rejection')
} finally { await rm(directory, { recursive: true, force: true }) }
