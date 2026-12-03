import assert from 'node:assert/strict'
import { authenticate, getItem } from '../src/lib/jellyfin.ts'
import { queryItems } from '../src/lib/catalog.ts'

const memory = new Map()
globalThis.localStorage = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) }
const session = await authenticate({ serverUrl: 'http://127.0.0.1:8096', username: 'devin', password: 'devin' })
const movie = await getItem(session, (await queryItems(session, { IncludeItemTypes: 'Movie', SearchTerm: 'Valve Test AVC' })).Items[0].Id)
movie.UserData = { ...movie.UserData, LastPlayedDate: new Date().toISOString(), PlaybackPositionTicks: 230000000 }
const target = (await (await fetch('http://localhost:29229/json/list')).json()).find(t => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r)
let id = 0, injected, previous
const pending = new Map(), pause = ms => new Promise(r => setTimeout(r, ms))
ws.onmessage = ({ data }) => { const m = JSON.parse(data), p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result) } }
const send = (method, params = {}) => new Promise((resolve, reject) => { pending.set(++id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })) })
const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description); return r.result.value }
const wait = async expression => { for (let i = 0; i < 150; i++) { if (await run(expression)) return; await pause(100) } throw Error('Timed out: ' + expression + ' ' + await run(`JSON.stringify({page:location.pathname,pending:window.resumePending?.length,requests:window.resumeRequests,history:!!window.fixtureHistory})`)) }
const click = async text => { await run(`[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===${JSON.stringify(text)}).click()`); await pause(150) }
try {
  await send('Page.enable')
  await send('Page.navigate', { url: 'http://localhost:5173/' }); await wait(`document.readyState==='complete'`)
  previous = await run(`JSON.stringify(Object.fromEntries(Object.entries(localStorage)))`)
  injected = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{
    let state={status:'idle',cursor:true,zoom:1,canBack:false,canForward:false};const listeners=new Set(),historyListeners=new Set();
    window.fixtureHistory={remember:true,entries:[{id:'service-film',serviceId:'netflix',serviceName:'Netflix',title:'Service Film',url:'https://www.netflix.com/watch/fixture',timestamp:${Date.now() - 60000}}]};
    const emit=()=>{for(const f of historyListeners)f()};window.resumePending=[];window.autoResume=false;window.resumeRequests=0;
    window.releaseResume=()=>{window.autoResume=true;for(const f of resumePending.splice(0))f()};
    const originalFetch=window.fetch.bind(window);window.fetch=async(input,options)=>{const url=String(input?.url??input);if(url.includes('/Items/Resume')||url.includes('/Shows/NextUp')){window.resumeRequests++;if(localStorage.getItem('valvefin.gtv-test.offline'))throw Error('Offline fixture');if(!autoResume)await new Promise(r=>resumePending.push(r));return Response.json({Items:url.includes('/Items/Resume')?[${JSON.stringify(movie)}]:[]})}return originalFetch(input,options)};
    window.failCapabilities=true;navigator.requestMediaKeySystemAccess=async(_key,configs)=>{if(configs[0].videoCapabilities[0].robustness==='HW_SECURE_ALL')throw Error('Unsupported');return{createMediaKeys:async()=>({getStatusForPolicy:async()=> 'output-restricted'})}};
    window.jellyfinDesktop={platform:'linux',setPlaybackActive:async()=>false,focusWindow:async()=>{},setLaunchFullscreen:async()=>{},history:{state:async()=>fixtureHistory,subscribe:f=>{historyListeners.add(f);return()=>historyListeners.delete(f)},configure:async remember=>(fixtureHistory.remember=remember,{...fixtureHistory}),clear:async()=>{fixtureHistory.entries=[];emit();return {...fixtureHistory}},remove:async id=>{fixtureHistory.entries=fixtureHistory.entries.filter(e=>e.id!==id);emit();return {...fixtureHistory}}},capabilities:async()=>{if(failCapabilities)throw Error('GPU fixture unavailable');return{widevine:'4.10 fixture',hardwareDecode:'disabled_software',vmpSigned:false,scaleFactor:1,serviceZoom:1,flags:'VaapiVideoDecoder'}},services:{state:async()=>state,subscribe:f=>{listeners.add(f);return()=>listeners.delete(f)},open:async service=>{window.lastOpened=service;state={...state,status:'active',service};for(const f of listeners)f(state);return state},action:async()=>{state={...state,status:'idle'};for(const f of listeners)f(state);return state}}};
  })()` })
  await run(`localStorage.setItem('jellyfin.livingroom.session',${JSON.stringify(JSON.stringify(session))});localStorage.removeItem('valvefin.launcher.v1');location.reload();true`)
  await wait(`!!document.querySelector('.service-tile') && window.resumePending?.length===2`)
  assert.equal(await run(`!!document.querySelector('[aria-label="Continue in Jellyfin"]')`), false)
  assert.equal(await run(`!!document.querySelector('.launcher-hero')`), true)
  await run(`releaseResume()`); await wait(`document.querySelectorAll('[aria-label="Recently watched"] [data-recent]').length===2`)
  assert.equal(await run(`document.querySelector('[data-recent]').textContent.includes('Valve Test AVC')`), true)
  await run(`document.querySelector('[data-recent="service-film"]').focus()`)
  assert.ok((await run(`document.querySelector('.launcher-hero').innerText`)).includes('on Netflix'))
  await run(`document.querySelector('[data-recent="service-film"]').click()`); await wait(`window.lastOpened?.url==='https://www.netflix.com/watch/fixture'`)
  await run(`window.jellyfinDesktop.services.action('home')`)
  await run(`document.querySelector('[data-recent^="jellyfin:"]').click()`); await wait(`!!document.querySelector('.detail-hero')`)
  assert.ok((await run(`document.querySelector('.detail-hero .title-logo')?.alt || document.querySelector('.detail-hero').innerText`)).includes('Valve Test AVC'))
  await click('Launcher'); await wait(`!!document.querySelector('.service-tile')`)
  const dismissal = `jellyfin:${session.serverId}:${session.userId}:${movie.Id}:${Date.parse(movie.UserData.LastPlayedDate)}`
  await run(`localStorage.setItem('valvefin.recent.hidden',${JSON.stringify(JSON.stringify([dismissal]))})`)
  await click('Launcher settings'); await click('Remember what I watch in services: On')
  assert.equal(await run(`fixtureHistory.remember`), false)
  await click('Clear watch history'); assert.equal(await run(`fixtureHistory.entries.length`), 0)
  assert.equal(await run(`localStorage.getItem('valvefin.recent.hidden')`), JSON.stringify([dismissal]))
  console.log('PASS clearing service history preserves Jellyfin recent dismissals in local storage')
  await click('Check playback capabilities'); await wait(`document.body.innerText.includes('GPU fixture unavailable')`)
  await run(`window.failCapabilities=false`); await click('Check playback capabilities'); await wait(`document.querySelector('.capabilities').innerText.includes('HDCP 2.2: output-restricted')`)
  assert.equal(await run(`[...document.querySelectorAll('.capabilities dl>div')].find(d=>d.textContent.includes('HW_SECURE_ALL')).querySelector('dd').textContent`), 'Not accepted')
  await run(`localStorage.setItem('valvefin.gtv-test.offline','1');location.reload();true`)
  await wait(`!!document.querySelector('.service-tile') && window.resumeRequests===2`); await pause(150)
  assert.equal(await run(`!!document.querySelector('[aria-label="Continue in Jellyfin"]')`), false)
  await run(`localStorage.removeItem('jellyfin.livingroom.session');location.reload();true`)
  await wait(`!!document.querySelector('.service-tile') && typeof resumeRequests==='number'`); await pause(300)
  assert.equal(await run(`resumeRequests`), 0)
  console.log('PASS launcher history UI: first paint while resume requests are blocked; last-watched merge order, focused platform badge, service deep link, native Jellyfin Detail, opt-out/clear, capability errors/retry/robustness/HDCP, offline and no-session rows hidden')
} finally {
  if (injected) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injected.identifier })
  if (previous) await run(`localStorage.clear();for(const [k,v] of Object.entries(${previous}))localStorage.setItem(k,v);true`)
  ws.close()
}
