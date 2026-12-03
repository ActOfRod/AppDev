import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import os from 'node:os'
import { authenticate } from '../src/lib/jellyfin.ts'

const directory = os.homedir() + '/.local/share/valvefin-gtv-check', shots = os.homedir() + '/shots/0.4.0'
await mkdir(directory, { recursive: true }); await mkdir(shots, { recursive: true })
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=24', '-t', '34', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', directory + '/fixture.mp4'])
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'scripts/gtv-art.svg', '-frames:v', '1', directory + '/art.png'])
let artRequests = 0
const server = createServer(async (request, response) => {
  if (request.url === '/video.mp4' || request.url === '/art.png') { const art = request.url === '/art.png'; if (art) artRequests++; response.setHeader('Content-Type', art ? 'image/png' : 'video/mp4'); response.end(await readFile(directory + (art ? '/art.png' : '/fixture.mp4'))); return }
  response.setHeader('Content-Type', 'text/html'); response.end('<!doctype html><title>Watch Blue Hour | Netflix</title><meta property="og:title" content="Watch Blue Hour | Netflix"><meta property="og:image" content="/art.png"><video style="width:640px;height:360px" src="/video.mp4" autoplay muted playsinline></video>')
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const url = `http://127.0.0.1:${server.address().port}/watch/blue-hour`, connections = [], pause = ms => new Promise(r => setTimeout(r, ms))
async function connect(port, match = () => true) {
  for (let n = 0; n < 150; n++) {
    try {
      const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(match)
      if (target) {
        const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r)
        let id = 0; const pending = new Map()
        ws.onmessage = ({ data }) => { const m = JSON.parse(data), p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result) } }
        const send = (method, params = {}) => new Promise((resolve, reject) => { const key = ++id, timer = setTimeout(() => reject(Error('CDP timeout ' + method)), 40000); pending.set(key, { resolve: value => { clearTimeout(timer); resolve(value) }, reject }); ws.send(JSON.stringify({ id: key, method, params })) })
        const c = { send, close: () => ws.close(), eval: async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value } }; connections.push(c); return c
      }
    } catch { /* startup */ }
    await pause(100)
  }
  throw Error('No debug target on ' + port)
}
async function wait(c, expression, count = 150) { for (let n = 0; n < count; n++) { if (await c.eval(expression)) return; await pause(200) } throw Error('Timed out: ' + expression) }
const req = `process.getBuiltinModule('module').createRequire(process.cwd()+'/package.json')('electron')`
const api = 'window.jellyfinDesktop', processes = []
const visualOnly = process.argv.includes('--visual-only')
let main, root
const shot = async name => { await root.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 }); await root.eval(`document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))))`); await pause(800); const result = await root.send('Page.captureScreenshot', { format: 'png' }); await writeFile(`${shots}/${name}.png`, Buffer.from(result.data, 'base64')) }
const click = async text => { await root.eval(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}).click()`); await pause(300) }
try {
  const child = spawn('dbus-run-session', ['--', 'node_modules/.bin/electron', 'dist-electron/main.js', '--no-sandbox', '--inspect=9285', '--remote-debugging-port=9286', `--user-data-dir=${directory}/profile`], { stdio: 'ignore', detached: true }); processes.push(child)
  main = await connect(9285); root = await connect(9286, t => t.type === 'page' && t.url.startsWith('file:'))
  await main.eval(`globalThis.gtvHost=${req}.BrowserWindow.getAllWindows()[0];gtvHost.setFullScreen(false);gtvHost.setContentSize(1920,1080);gtvHost.focus();true`)
  await root.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  await wait(root, `!!document.querySelector('.service-add')`)
  if (!visualOnly) {
  await root.eval(`${api}.history.clear()`)
  await root.eval(`${api}.history.configure(true)`)
  await root.eval(`${api}.services.open(${JSON.stringify({ id: 'netflix', name: 'Netflix', url })})`)
  const service = await connect(9286, t => t.url === url)
  await wait(service, `document.querySelector('video').currentTime>1`)
  await pause(4000); assert.equal((await root.eval(`${api}.history.state()`)).entries.length, 0)
  await wait(root, `${api}.history.state().then(s=>s.entries.some(e=>e.title==='Blue Hour'&&e.artwork))`, 150)
  const state = await root.eval(`${api}.history.state()`); assert.equal(state.entries.length, 1); assert.ok(state.entries[0].progress >= 20); assert.ok(state.entries[0].artwork.startsWith('data:image/png;base64,')); assert.equal(artRequests, 1)
  const recentSelector = JSON.stringify('[data-recent="' + state.entries[0].id + '"]')
  const metrics = await service.eval(`({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,video:document.querySelector('video').currentTime})`)
  const native = await main.eval(`({flags:${req}.app.commandLine.getSwitchValue('enable-features'),gpu:${req}.app.getGPUFeatureStatus(),service:${req}.webContents.getAllWebContents().find(w=>w.getURL()===${JSON.stringify(url)}).getZoomFactor(),bounds:gtvHost.getContentBounds()})`)
  assert.equal(native.service, 1); assert.ok(native.flags.includes('VaapiVideoDecoder')); assert.equal(metrics.dpr, 1)
  console.log('PASS real service video: no record before 20 s; cleaned title/progress/deep link recorded once, raster artwork cached locally; service native zoom/DPR and global VA-API flags', JSON.stringify({ metrics, native }))
  await service.eval(`document.querySelector('video').pause()`); await pause(15500)
  assert.equal((await root.eval(`${api}.history.state()`)).entries[0].timestamp, state.entries[0].timestamp)
  console.log('PASS paused service video does not refresh last-watched timestamps')
  await root.eval(`${api}.services.action('home')`); await wait(root, `!!document.querySelector('[data-recent]')`)
  await root.eval(`document.querySelector(${recentSelector}).focus()`); await shot('recent-focused')
  await root.eval(`document.querySelector(${recentSelector}).click()`); await pause(500); assert.equal(await main.eval(`${req}.webContents.getAllWebContents().filter(w=>w.getURL()===${JSON.stringify(url)}).length`), 1)
  await root.eval(`${api}.services.action('home')`); await wait(root, `!!document.querySelector('[data-recent]')`)
  await root.eval(`document.querySelector(${recentSelector}).focus()`)
  await root.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'y', code: 'KeyY' })
  await root.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'y', code: 'KeyY' })
  await root.eval(`globalThis.pad={index:0,connected:true,id:'GTV fixture',buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]};Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});true`)
  await pause(100); await root.eval(`pad.buttons[3].pressed=true`); await pause(100); await root.eval(`pad.buttons[3].pressed=false`)
  await wait(root, `!document.querySelector(${recentSelector})`)
  assert.equal((await root.eval(`${api}.history.state()`)).entries.length, 0)
  console.log('PASS recent deep link reopens the same partition/view; simulated controller Y removes local history and restores focus')
  await root.eval(`${api}.history.configure(false)`)
  await root.eval(`${api}.services.open(${JSON.stringify({ id: 'netflix', name: 'Netflix', url })})`); await pause(23000); assert.equal((await root.eval(`${api}.history.state()`)).entries.length, 0)
  await root.eval(`${api}.services.action('home')`); await root.eval(`${api}.history.configure(true)`)
  console.log('PASS opt-out does not record a real video playing beyond 20 s')
  await root.eval(`${api}.services.open(${JSON.stringify({ id: 'netflix', name: 'Netflix', url })})`); await pause(22500); await root.eval(`${api}.services.action('home')`)
  await wait(root, `!!document.querySelector('[data-recent]')`)
  }
  const memory = new Map(); globalThis.localStorage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) }
  const session = await authenticate({ serverUrl: 'http://127.0.0.1:8096', username: 'devin', password: 'devin' })
  await root.eval(`localStorage.setItem('jellyfin.livingroom.session',${JSON.stringify(JSON.stringify(session))});localStorage.setItem('valvefin.preferences',JSON.stringify({idleMinutes:0}));location.reload();true`)
  await wait(root, `!!document.querySelector('[data-recent]')`)
  await root.eval(`document.querySelector('[data-recent]').focus();scrollTo(0,0)`); await shot('launcher-hero-rows')
  await root.eval(`document.querySelector('.service-tile.service-prime').focus();scrollTo(0,0)`); await shot('app-row-focus')
  for (const [width, height] of [[1280, 720], [1920, 1080], [3840, 2160]]) {
    await root.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await root.eval(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`)
    const dimensions = await root.eval(`({width:innerWidth,scroll:document.documentElement.scrollWidth,card:document.querySelector('.service-tile').getBoundingClientRect().width})`)
    assert.ok(dimensions.scroll <= width + 1); assert.ok(dimensions.card >= 200)
  }
  await root.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  await root.eval(`document.querySelector('.service-tile.service-jellyfin').click()`); await wait(root, `!!document.querySelector('.home-screen .episode-rail .poster-card')`); await root.eval(`document.querySelector('.home-screen .episode-rail').closest('.section').scrollIntoView({block:'start'})`); await shot('jellyfin-home')
  await click('Movies'); await wait(root, `!!document.querySelector('.virtual-grid .poster-card')`); await root.eval(`document.querySelector('.poster-card').focus()`); await shot('library-grid')
  for (const [width, height] of [[1280, 720], [1920, 1080], [3840, 2160]]) {
    await root.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await root.eval(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`)
    const dimensions = await root.eval(`({width:innerWidth,scroll:document.documentElement.scrollWidth,card:document.querySelector('.poster-card').getBoundingClientRect().width,artWidth:document.querySelector('.poster-art').clientWidth,artHeight:document.querySelector('.poster-art').clientHeight,columns:getComputedStyle(document.querySelector('.virtual-grid')).gridTemplateColumns.split(' ').length,fit:getComputedStyle(document.querySelector('.poster-image')).objectFit})`)
    assert.ok(dimensions.scroll <= width + 1); assert.equal(dimensions.fit, 'cover'); assert.ok(dimensions.artHeight > dimensions.artWidth * 1.4); if (width === 1920) assert.ok(dimensions.columns >= 7 && dimensions.columns <= 8); console.log('TILE SCALE', JSON.stringify(dimensions))
  }
  await root.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
  await click('Settings'); await wait(root, `!!document.querySelector('.capabilities')`); await click('Check playback capabilities'); await wait(root, `document.querySelector('.capabilities dd') && !document.querySelector('.capabilities').textContent.includes('Checking…')`)
  await root.eval(`document.querySelector('.capabilities').scrollIntoView({block:'center'})`); await shot('capabilities')
  console.log('CAPABILITIES', await root.eval(`document.querySelector('.capabilities').innerText`))
  const gpu = await main.eval(`(async()=>{globalThis.gpuWindow=new (${req}.BrowserWindow)({show:false,webPreferences:{sandbox:true}});await gpuWindow.loadURL('chrome://gpu');return true})()`)
  assert.ok(gpu); await pause(1500)
  const gpuText = `(function read(root){return (root.innerText||root.textContent||'')+'\\n'+[...root.querySelectorAll('*')].filter(e=>e.shadowRoot).map(e=>read(e.shadowRoot)).join('\\n')})(document.body)`
  await wait(main, `gpuWindow.webContents.executeJavaScript(${JSON.stringify(gpuText)}).then(s=>/video decode/i.test(s))`)
  const report = await main.eval(`gpuWindow.webContents.executeJavaScript(${JSON.stringify(gpuText)})`); await writeFile(directory + '/chrome-gpu.txt', report); console.log('GPU REPORT', report.match(/Video Decode[^\n]*/gi))
  console.log('PASS launcher hero/rows, 720p/1080p/4K no page overflow, larger cover artwork, library navigation and capabilities panel; screenshots ' + shots)
} finally {
  for (const c of connections) c.close()
  for (const child of processes) try { process.kill(-child.pid, 'SIGTERM') } catch { /* exited */ }
  server.closeAllConnections(); server.close()
}
