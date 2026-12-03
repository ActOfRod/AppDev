/// <reference lib="dom" />
import { ipcRenderer } from 'electron'

export function installWatchHistory() {
  if (!process.isMainFrame) return
  const tracked = new WeakMap<HTMLVideoElement, { url: string; src: string; title: string; pageTitle: string; time: number; clock: number; played: number; reported: number }>()
  window.addEventListener('DOMContentLoaded', () => {
    setInterval(() => {
      const now = performance.now()
      const doc = document
      const meta = (key: string) => doc.querySelector<HTMLMetaElement>(`meta[property="${key}"]`)?.content
      const title = meta('og:title') || doc.title
      for (const video of Array.from(doc.querySelectorAll('video'))) {
        const url = location.href
        let state = tracked.get(video)
        if (!state || state.url !== url || state.src !== video.currentSrc || state.title !== title || state.pageTitle !== doc.title) { state = { url, src: video.currentSrc, title, pageTitle: doc.title, time: video.currentTime, clock: now, played: 0, reported: 0 }; tracked.set(video, state) }
        const rect = video.getBoundingClientRect()
        let visible = true
        for (let element: Element | null = video; element; element = element.parentElement) {
          const style = getComputedStyle(element)
          if (style.display === 'none' || Number(style.opacity) === 0 || element === video && (style.visibility === 'hidden' || style.visibility === 'collapse')) { visible = false; break }
        }
        const playing = visible && !video.paused && !video.ended && video.readyState >= 2 && video.currentTime > state.time && rect.width >= 240 && rect.height >= 130
        if (playing) state.played += Math.min(2000, now - state.clock)
        state.time = video.currentTime; state.clock = now
        if (!playing || state.played < 20000 || state.reported && now - state.reported < 15000) continue
        state.reported = now
        ipcRenderer.send('history:playback', { title, artwork: meta('og:image') || video.poster, progress: video.currentTime, duration: Number.isFinite(video.duration) ? video.duration : undefined })
      }
    }, 1000)
  })
}
