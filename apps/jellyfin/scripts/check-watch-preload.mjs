import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import ts from 'typescript'

const callbacks = {}, messages = [], module = { exports: {} }
let clock = 0, scan
const location = { href: 'https://fixture.test/watch/1' }
const video = { currentTime: 0, duration: 120, paused: false, ended: false, readyState: 4, poster: '', getBoundingClientRect: () => ({ width: 640, height: 360 }) }
const document = { title: 'Watch Fixture | Netflix', querySelectorAll: selector => selector === 'video' ? [video] : [], querySelector: () => null }
vm.runInNewContext(ts.transpileModule(await readFile(new URL('../electron/watch-preload.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
  exports: module.exports, require: name => { assert.equal(name, 'electron'); return { ipcRenderer: { send: (...args) => messages.push(args) } } },
  window: { addEventListener: (name, callback) => { callbacks[name] = callback } }, document, location,
  performance: { now: () => clock }, setInterval: callback => { scan = callback },
})
module.exports.installWatchHistory(); callbacks.DOMContentLoaded()
const tick = (seconds, advance = true) => { for (let i = 0; i < seconds; i++) { clock += 1000; if (advance) video.currentTime++; scan() } }
tick(20); assert.equal(messages.length, 0)
tick(1); assert.equal(messages.length, 1); assert.equal(messages[0][0], 'history:playback'); assert.equal(messages[0][1].progress, 21)
video.paused = true; tick(60, false); assert.equal(messages.length, 1)
video.paused = false; tick(1); assert.equal(messages.length, 2)
video.ended = true; tick(60); assert.equal(messages.length, 2)
video.ended = false; tick(60, false); assert.equal(messages.length, 2)
location.href = 'https://fixture.test/watch/2'; tick(20); assert.equal(messages.length, 2)
tick(1); assert.equal(messages.length, 3)
video.getBoundingClientRect = () => ({ width: 100, height: 50 }); tick(60); assert.equal(messages.length, 3)
document.querySelectorAll = () => []; tick(60); assert.equal(messages.length, 3)
console.log('PASS watch preload: real progress threshold, periodic updates, paused/ended/stalled/undersized/empty videos excluded, resume and URL changes reset correctly')
