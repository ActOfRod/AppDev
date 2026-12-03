import { useEffect, useState } from 'react'
import type { WatchState } from '../../electron/watch-history'

export function WatchSettings() {
  const api = window.jellyfinDesktop?.history
  const [state, setState] = useState<WatchState>(), [error, setError] = useState('')
  useEffect(() => { let active = true; void api?.state().then(s => { if (active) setState(s) }).catch(() => { if (active) setError('Watch history unavailable.') }); return () => { active = false } }, [api])
  if (!api) return null
  const change = (action: Promise<WatchState>) => { setError(''); void action.then(setState).catch(() => setError('Unable to save watch history. Check available disk space.')) }
  return <section className="section watch-settings"><h2>Watch history</h2><p className="muted">Only on this device. Service titles, artwork and playback links are saved after 20 seconds of video. Nothing is sent to ValveFin. Turning this off keeps existing history until you clear it.</p><div className="toolbar"><button className="ghost" disabled={!state} aria-pressed={state?.remember} onClick={() => change(api.configure(!state?.remember))}>Remember what I watch in services: {state?.remember ? 'On' : 'Off'}</button><button className="ghost" onClick={() => { localStorage.removeItem('valvefin.recent.hidden'); window.dispatchEvent(new Event('valvefin:history-clear')); change(api.clear()) }}>Clear watch history</button></div>{error && <p role="alert">{error}</p>}</section>
}
