import { useEffect, useRef, useState } from 'react'
import type { LauncherService } from '../../electron/service-types'
import type { WatchEntry } from '../../electron/watch-history'
import { getResumeItems, itemImageUrl, loadSession, type JellyfinItem } from '../lib/jellyfin'
import { nextItems } from '../lib/catalog'
import { watchingRows } from '../lib/homeRows'
import { useControllerNavigation } from '../hooks/useControllerNavigation'

type Recent = { id: string; title: string; service: LauncherService; artwork?: string; timestamp: number; progress?: number; duration?: number; item?: JellyfinItem }
function fromService(e: WatchEntry): Recent { return { ...e, service: { id: e.serviceId, name: e.serviceName, url: e.url } } }
function hiddenRecent(): string[] { try { const value = JSON.parse(localStorage.getItem('valvefin.recent.hidden') || '[]'); return Array.isArray(value) ? value.filter(v => typeof v === 'string').slice(0, 100) : [] } catch { return [] } }
export function LauncherHome({ services, open, add, jellyfin, navigation }: { services: LauncherService[]; open: (s: LauncherService) => void; add: () => void; jellyfin: (i: JellyfinItem) => void; navigation: boolean }) {
  const [history, setHistory] = useState<Recent[]>([]), [resume, setResume] = useState<Recent[]>([]), [hidden, setHidden] = useState(hiddenRecent)
  const [featured, setFeatured] = useState<Recent>(), [previous, setPrevious] = useState<Recent>(), [error, setError] = useState('')
  const lastFocus = useRef(''), [revision, setRevision] = useState(0)
  useEffect(() => {
    const api = window.jellyfinDesktop?.history
    let active = true
    const refresh = () => { void api?.state().then(s => { if (active) setHistory(s.entries.map(fromService)) }).catch(() => undefined) }
    refresh(); const unsubscribe = api?.subscribe(refresh)
    const clear = () => { setHidden([]); setRevision(n => n + 1) }
    window.addEventListener('valvefin:history-clear', clear)
    return () => { active = false; unsubscribe?.(); window.removeEventListener('valvefin:history-clear', clear) }
  }, [])
  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      const session = loadSession(); if (!session) { setResume([]); return }
      const timeout = setTimeout(() => { if (active) { active = false; setResume([]) } }, 5000)
      void Promise.all([getResumeItems(session), nextItems(session)]).then(([items, next]) => {
        if (!active) return
        const merged = watchingRows(items, next, true).resume
        setResume(merged.map(item => ({ id: `jellyfin:${session.serverId}:${session.userId}:${item.Id}`, title: item.Name, service: { id: 'jellyfin', name: 'Jellyfin', url: '' }, item, timestamp: Date.parse(item.UserData?.LastPlayedDate || '') || 0, artwork: itemImageUrl(session, item, { type: 'Backdrop', maxWidth: 1920 }) || itemImageUrl(session, item, { type: 'Thumb', maxWidth: 960 }) || itemImageUrl(session, item, { maxWidth: 800 }) || undefined, progress: (item.UserData?.PlaybackPositionTicks || 0) / 1e7, duration: (item.RunTimeTicks || 0) / 1e7 })))
      }).catch(() => { if (active) setResume([]) }).finally(() => clearTimeout(timeout))
    }, 100)
    return () => { active = false; clearTimeout(timer) }
  }, [revision])
  const recent = [...history, ...resume.filter(r => r.timestamp > 0 && !hidden.includes(r.id + ':' + r.timestamp))].sort((a, b) => b.timestamp - a.timestamp).slice(0, 30)
  const select = (entry: Recent) => { setFeatured(old => { if (old?.id !== entry.id) setPrevious(old); return entry }) }
  const active = featured && (featured.item || history.some(r => r.id === featured.id) || services.some(s => s.id === featured.service.id)) ? featured : recent[0] ?? (services[0] ? { id: services[0].id, service: services[0], title: services[0].name, timestamp: 0 } : undefined)
  const activate = (entry: Recent) => entry.item ? jellyfin(entry.item) : open(entry.service)
  const remove = async () => {
    const id = (document.activeElement as HTMLElement)?.dataset.recent
    const entry = recent.find(r => r.id === id); if (!entry) return
    const index = recent.indexOf(entry)
    try {
      if (entry.item) { const next = [entry.id + ':' + entry.timestamp, ...hidden].slice(0, 100); localStorage.setItem('valvefin.recent.hidden', JSON.stringify(next)); setHidden(next) }
      else { const state = await window.jellyfinDesktop?.history?.remove(entry.id); if (state) setHistory(state.entries.map(fromService)) }
      setFeatured(undefined)
      requestAnimationFrame(() => { const cards = document.querySelectorAll<HTMLElement>('[data-recent]'); (cards[Math.min(index, cards.length - 1)] ?? document.querySelector<HTMLElement>('.service-tile'))?.focus() })
    } catch { setError('Unable to remove this item from local history.') }
  }
  useControllerNavigation(navigation, { y: () => void remove() })
  useEffect(() => {
    const restore = () => { const node = Array.from(document.querySelectorAll<HTMLElement>('[data-launcher-key]')).find(el => el.dataset.launcherKey === lastFocus.current); (node ?? document.querySelector<HTMLElement>('.service-tile'))?.focus() }
    const frame = requestAnimationFrame(restore)
    return () => cancelAnimationFrame(frame)
  }, [navigation])
  const focus = (entry: Recent, node: HTMLElement) => { lastFocus.current = node.dataset.launcherKey || ''; select(entry); node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }) }
  const cards = (items: Recent[], name: string) => <section className="launcher-row" aria-label={name}><div className="launcher-row-heading"><h2>{name}</h2>{name === 'Recently watched' && <span>Y · Remove from history</span>}</div>{items.length ? <div className="launcher-rail recent-rail">{items.map(entry => <button className="history-card" key={entry.id} data-launcher-key={name + entry.id} data-recent={name === 'Recently watched' ? entry.id : undefined} onMouseEnter={() => select(entry)} onFocus={e => focus(entry, e.currentTarget)} onClick={() => activate(entry)}><div className="history-art">{entry.artwork ? <img src={entry.artwork} alt="" onError={e => { e.currentTarget.style.visibility = 'hidden' }} /> : <div className={'history-placeholder service-' + entry.service.id}>{entry.service.name}</div>}<span className={'platform-chip chip-' + entry.service.id}><span className="on-prefix">on </span>{entry.service.name}</span>{!!entry.duration && <span className="history-progress"><span style={{ width: `${Math.min(100, (entry.progress || 0) / entry.duration * 100)}%` }} /></span>}</div><strong>{entry.title}</strong></button>)}</div> : <div className="history-empty"><span className="history-empty-icon">↻</span><div><strong>A little more you, every time.</strong><p>Your films and shows appear here after you watch. Saved only on this device.</p></div></div>}</section>
  return <div className="launcher-home">
    <section className="launcher-hero" aria-label="Featured title">
      {previous?.artwork && <img className="hero-art hero-art-previous" src={previous.artwork} alt="" />}
      {active?.artwork && <img key={active.artwork} className="hero-art" src={active.artwork} alt="" />}
      <div className="hero-original" aria-hidden="true"><i /><i /><i /></div><div className="hero-scrim" />
      <div className="launcher-hero-copy" key={active?.id}><p className="eyebrow">{active?.timestamp ? 'PICK UP WHERE YOU LEFT OFF' : 'YOUR EVENING, UNLIMITED'}</p><h1>{active?.title || 'Your next great watch.'}</h1><p className="hero-subtitle">{active?.timestamp ? 'A familiar world. One more chapter.' : 'All your worlds. One place to begin.'}</p>{active && <><span className={'platform-chip hero-platform chip-' + active.service.id}>on {active.service.name}</span><button className="primary hero-action" onClick={() => activate(active)}>{active.timestamp ? '▶ Resume' : 'Open ' + active.service.name}</button></>}</div><span className="hero-caption">CURATED BY YOU · VALVEFIN</span>
    </section>
    {cards(recent, 'Recently watched')}
    <section className="launcher-row" aria-label="Your apps"><div className="launcher-row-heading"><h2>Your apps</h2><span>All your worlds, together</span></div><div className="launcher-rail app-rail launcher-grid">{services.map(service => <button key={service.id} data-launcher-key={service.id} className={`service-tile service-${service.custom ? 'custom' : service.id}`} onMouseEnter={() => select({ id: service.id, title: service.name, service, timestamp: 0 })} onFocus={e => focus({ id: service.id, title: service.name, service, timestamp: 0 }, e.currentTarget)} onClick={() => open(service)}><span className="service-wordmark">{service.name}</span><span>{service.id === 'jellyfin' ? 'Your personal cinema' : service.custom ? 'Your service' : 'Open service'}</span></button>)}<button className="service-tile service-add" data-launcher-key="add" onClick={add}><span className="service-wordmark">+</span><span>Add custom service</span></button></div></section>
    {!!resume.length && cards(resume, 'Continue in Jellyfin')}{error && <p role="alert">{error}</p>}
  </div>
}
