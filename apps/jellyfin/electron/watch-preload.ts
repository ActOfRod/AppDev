/// <reference lib="dom" />
import { ipcRenderer } from 'electron'

export function installWatchHistory() {
  const tracked = new WeakMap<HTMLVideoElement, { url: string; time: number; clock: number; played: number; reported: number }>()
  const documents = (doc: Document): Document[] => [doc, ...Array.from(doc.querySelectorAll('iframe')).flatMap(frame => { try { return frame.contentDocument ? documents(frame.contentDocument) : [] } catch { return [] } })]
  window.addEventListener('DOMContentLoaded', () => {
    setInterval(() => {
      const now = performance.now()
      for (const doc of documents(document)) for (const video of Array.from(doc.querySelectorAll('video'))) {
        const url = location.href
        let state = tracked.get(video)
        if (!state || state.url !== url) { state = { url, time: video.currentTime, clock: now, played: 0, reported: 0 }; tracked.set(video, state) }
        const rect = video.getBoundingClientRect()
        const playing = !video.paused && !video.ended && video.readyState >= 2 && video.currentTime > state.time && rect.width >= 240 && rect.height >= 130
        if (playing) state.played += Math.min(2000, now - state.clock)
        state.time = video.currentTime; state.clock = now
        if (!playing || state.played < 20000 || state.reported && now - state.reported < 15000) continue
        state.reported = now
        const meta = (key: string) => doc.querySelector<HTMLMetaElement>(`meta[property="${key}"]`)?.content
        ipcRenderer.send('history:playback', { title: meta('og:title') || doc.title || document.title, artwork: meta('og:image') || video.poster, progress: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : undefined })
      }
    }, 1000)
  })
}
