import { useState } from 'react'

type Capabilities = { widevine: string; hardwareDecode: string; vmpSigned: boolean; scaleFactor: number; serviceZoom: number; flags: string }
export function PlaybackCapabilities() {
  const [native, setNative] = useState<Capabilities>(), [levels, setLevels] = useState<Record<string, string>>({}), [hdcp, setHdcp] = useState('Not checked'), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const probe = async () => {
    setBusy(true); setError(''); setLevels({}); setHdcp('Not supported')
    try {
      if (!window.jellyfinDesktop?.capabilities) throw Error('Playback capabilities require the desktop application.')
      setNative(await window.jellyfinDesktop.capabilities())
      for (const robustness of ['SW_SECURE_CRYPTO', 'SW_SECURE_DECODE', 'HW_SECURE_ALL']) {
        try {
          const access = await navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{ initDataTypes: ['cenc'], videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"', robustness }] }])
          const keys = await access.createMediaKeys() as MediaKeys & { getStatusForPolicy?: (policy: { minHdcpVersion: string }) => Promise<string> }
          setLevels(old => ({ ...old, [robustness]: 'Accepted' }))
          if (robustness === 'SW_SECURE_CRYPTO' && keys.getStatusForPolicy) { try { setHdcp(`HDCP 2.2: ${await keys.getStatusForPolicy({ minHdcpVersion: '2.2' })}`) } catch { setHdcp('Policy query unavailable') } }
        } catch { setLevels(old => ({ ...old, [robustness]: 'Not accepted' })) }
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to check playback capabilities.') }
    finally { setBusy(false) }
  }
  return <section className="section capabilities"><p className="eyebrow">ABOUT · THIS DEVICE</p><h2>Playback capabilities</h2><p className="muted">An honest look at your playback path. Capability acceptance is not a promise of a provider’s resolution.</p><button className="ghost" disabled={busy} onClick={() => void probe()}>{busy ? 'Checking…' : native ? 'Check again' : 'Check playback capabilities'}</button>{error && <p role="alert">{error}</p>}{native && <><dl><div><dt>Widevine CDM</dt><dd>{native.widevine}</dd></div><div><dt>Hardware video decode</dt><dd>{native.hardwareDecode}</dd></div><div><dt>VMP signed</dt><dd>{native.vmpSigned ? 'Yes · build signing record' : 'No · unsigned distribution'}</dd></div><div><dt>Output policy</dt><dd>{hdcp}</dd></div>{['SW_SECURE_CRYPTO', 'SW_SECURE_DECODE', 'HW_SECURE_ALL'].map(level => <div key={level}><dt>{level}</dt><dd>{levels[level] || 'Checking…'}</dd></div>)}<div><dt>Display / service zoom</dt><dd>{window.devicePixelRatio}× device pixels · OS scale {native.scaleFactor}× · zoom {native.serviceZoom.toFixed(2)}×</dd></div></dl><p className="muted">GPU feature status is not evidence of the decoder a particular stream selects. Widevine robustness, the CDM/platform, VMP, license-server policy, plan, codecs and the display’s HDCP chain decide what Prime Video or Netflix will offer. No DRM bypass or platform spoofing.</p><p className="capabilities-flags">Linux feature flags: {native.flags || 'Platform defaults'}</p></>}</section>
}
