import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import ts from 'typescript'

const callbacks = {}, messages = [], module = { exports: {} }
let clock = 0, scan, ogTitle
const location = { href: 'https://fixture.test/watch/1' }
const video = { currentSrc: 'https://fixture.test/video1.mp4', currentTime: 0, duration: 120, paused: false, ended: false, readyState: 4, poster: '', getBoundingClientRect: () => ({ width: 640, height: 360 }) }
const iframeVideo = { ...video, get currentTime() { return video.currentTime } }
const iframe = { contentDocument: { title: 'Iframe Film', querySelectorAll: selector => selector === 'video' ? [iframeVideo] : [], querySelector: () => null } }
const document = { title: 'Watch Fixture | Netflix', querySelectorAll: selector => selector === 'video' ? [video] : selector === 'iframe' ? [iframe] : [], querySelector: selector => selector === 'meta[property="og:title"]' && ogTitle ? { content: ogTitle } : null }
const source = ts.transpileModule(await readFile(new URL('../electron/watch-preload.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const runtime = {
  exports: module.exports, require: name => { assert.equal(name, 'electron'); return { ipcRenderer: { send: (...args) => messages.push(args) } } },
  window: { addEventListener: (name, callback) => { callbacks[name] = callback } }, document, location,
  process: { isMainFrame: true }, performance: { now: () => clock }, setInterval: callback => { scan = callback },
}
vm.runInNewContext(source, runtime)
const subframe = { exports: {} }
vm.runInNewContext(source, { ...runtime, exports: subframe.exports, process: { isMainFrame: false }, window: { addEventListener() { throw Error('Subframes must not observe playback') } } })
subframe.exports.installWatchHistory()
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
video.currentSrc = 'https://fixture.test/video2.mp4'; tick(20); assert.equal(messages.length, 3)
tick(1); assert.equal(messages.length, 4)
document.title = 'Another Film'; tick(20); assert.equal(messages.length, 4)
tick(1); assert.equal(messages.length, 5); assert.equal(messages[4][1].title, 'Another Film')
ogTitle = 'Metadata Film'; tick(20); assert.equal(messages.length, 5)
tick(1); assert.equal(messages.length, 6); assert.equal(messages[5][1].title, 'Metadata Film')
document.title = 'New page title'; tick(20); assert.equal(messages.length, 6)
tick(1); assert.equal(messages.length, 7)
video.getBoundingClientRect = () => ({ width: 100, height: 50 }); tick(60); assert.equal(messages.length, 7)
document.querySelectorAll = () => []; tick(60); assert.equal(messages.length, 7)
console.log('PASS watch preload: real progress threshold, periodic updates, paused/ended/stalled/undersized/empty videos excluded, resume and URL changes reset correctly')
console.log('PASS watch preload frame isolation: subframes install no observer; main-frame observer ignores same-origin iframe videos and metadata')
console.log('PASS watch identity resets: currentSrc, URL, document title and og:title each require a fresh 20 seconds')
