import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import { lookup } from 'node:dns/promises'
import { get } from 'node:https'
import { BlockList, isIP } from 'node:net'

const privateAddresses = new BlockList()
for (const [address, prefix] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) privateAddresses.addSubnet(address, prefix, 'ipv4')
for (const [address, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) privateAddresses.addSubnet(address, prefix, 'ipv6')
const globalIPv6 = new BlockList()
globalIPv6.addSubnet('2000::', 3, 'ipv6')
export function publicArtworkAddress(address: string) {
  const family = isIP(address)
  return family === 4 ? !privateAddresses.check(address, 'ipv4') : family === 6 && !address.includes('%') && globalIPv6.check(address, 'ipv6') && !privateAddresses.check(address, 'ipv6')
}
async function artworkBytes(url: URL) {
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Unsafe artwork URL')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const family = isIP(host)
  const addresses = family ? [{ address: host, family }] : await lookup(host, { all: true, verbatim: true })
  if (!addresses.length || addresses.some(value => !publicArtworkAddress(value.address))) throw Error('Non-public artwork host')
  const address = addresses.find(value => value.family === 4) ?? addresses[0]
  return new Promise<{ type: string; data: Buffer }>((resolve, reject) => {
    const request = get({ hostname: address.address, servername: family ? undefined : host, port: url.port || 443, path: url.pathname + url.search, headers: { Host: url.host }, signal: AbortSignal.timeout(8000) }, async response => {
      try {
        const type = response.headers['content-type']?.split(';')[0] ?? ''
        if (response.statusCode !== 200 || !/^image\/(jpeg|png|webp|avif)$/.test(type) || Number(response.headers['content-length']) > 2_000_000) { response.destroy(); throw Error('Invalid artwork response') }
        const chunks: Buffer[] = []; let size = 0
        for await (const value of response) { const chunk = Buffer.from(value); size += chunk.length; if (size > 2_000_000) { response.destroy(); throw Error('Artwork too large') } chunks.push(chunk) }
        resolve({ type, data: Buffer.concat(chunks) })
      } catch (error) { reject(error) }
    })
    request.on('error', reject)
  })
}

export type WatchEntry = { id: string; serviceId: string; serviceName: string; title: string; url: string; timestamp: number; progress?: number; duration?: number; artwork?: string }
export type WatchState = { remember: boolean; entries: WatchEntry[] }
export function cleanWatchTitle(title: string, service: string) {
  const names = [service, 'Netflix', 'Prime Video', 'Amazon Prime Video', 'Disney+', 'Hulu', 'Max', 'YouTube'].map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return title.replace(/\s+/g, ' ').trim().replace(new RegExp(`\\s*[|–—-]\\s*(?:${names})\\s*$`, 'i'), '').replace(/^Watch\s+/i, '').trim().slice(0, 180)
}
export function watchUrl(value: string) {
  const url = new URL(value)
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || /(?:login|log-in|signin|sign-in|signup|sign-up|auth|account|incognito|private)(?:[/?#=_-]|$)/i.test(url.pathname + url.search + url.hash)) throw Error('Private or sign-in page')
  if (/(?:token|password|secret|session|credential)[^=]*=/i.test(url.hash)) throw Error('Sensitive URL')
  for (const key of [...url.searchParams.keys()]) {
    if (/token|password|secret|session|credential/i.test(key)) throw Error('Sensitive URL')
    if (/^(utm_|fbclid$|gclid$|ref$)/i.test(key)) url.searchParams.delete(key)
  }
  if (!/^#!?\//.test(url.hash)) url.hash = ''
  url.searchParams.sort()
  return url.href
}
export function mergeWatch(entries: WatchEntry[], entry: WatchEntry) {
  return [entry, ...entries.filter(e => !(e.serviceId === entry.serviceId && (e.url === entry.url || e.title.toLocaleLowerCase() === entry.title.toLocaleLowerCase())))].sort((a, b) => b.timestamp - a.timestamp).slice(0, 30)
}
export class WatchHistory {
  private remember = true
  private entries: WatchEntry[] = []
  private generation = 0
  private directory: string
  constructor(private profile: string) {
    this.directory = path.join(profile, 'watch-artwork')
    try {
      const data = JSON.parse(readFileSync(path.join(profile, 'watch-history.json'), 'utf8'))
      this.remember = data.remember !== false
      for (const e of Array.isArray(data.entries) ? data.entries.slice(0, 30).reverse() : []) {
        if (typeof e.title !== 'string' || typeof e.serviceId !== 'string' || !/^[a-z0-9-]{1,64}$/.test(e.serviceId) || typeof e.serviceName !== 'string' || !Number.isFinite(e.timestamp) || typeof e.id !== 'string') continue
        try { this.entries = mergeWatch(this.entries, { ...e, url: watchUrl(e.url), artwork: /^[a-f0-9]{64}$/.test(e.artwork) ? e.artwork : undefined }) } catch { /* invalid saved entry */ }
      }
    } catch { /* first launch or corrupt history */ }
  }
  snapshot(): WatchState {
    return { remember: this.remember, entries: this.entries.map(e => {
      let artwork: string | undefined
      try { if (e.artwork) { const saved = JSON.parse(readFileSync(path.join(this.directory, e.artwork), 'utf8')); if (/^image\/(jpeg|png|webp|avif)$/.test(saved.type) && typeof saved.data === 'string' && saved.data.length <= 2800000) artwork = `data:${saved.type};base64,${saved.data}` } } catch { /* missing offline artwork */ }
      return { ...e, artwork }
    }) }
  }
  private save() {
    mkdirSync(this.profile, { recursive: true, mode: 0o700 })
    writeFileSync(path.join(this.profile, 'watch-history.json'), JSON.stringify({ remember: this.remember, entries: this.entries }), { mode: 0o600 })
    try { for (const name of readdirSync(this.directory)) if (/^[a-f0-9]{64}$/.test(name) && !this.entries.some(e => e.artwork === name)) unlinkSync(path.join(this.directory, name)) } catch { /* no artwork yet */ }
  }
  configure(remember: unknown) { if (typeof remember !== 'boolean') throw Error('Invalid history setting'); this.remember = remember; this.generation++; this.save(); return this.snapshot() }
  clear() { this.generation++; this.entries = []; this.save(); return this.snapshot() }
  remove(id: unknown) { if (typeof id !== 'string') throw Error('Invalid history entry'); this.generation++; this.entries = this.entries.filter(e => e.id !== id); this.save(); return this.snapshot() }
  async record(service: { id: string; name: string }, url: string, value: unknown) {
    if (!this.remember || !value || typeof value !== 'object') return
    const data = value as Record<string, unknown>
    if (typeof data.title !== 'string' || /incognito|private browsing|sign in|log in|login/i.test(data.title)) return
    let canonical: string
    try { canonical = watchUrl(url) } catch { return }
    const title = cleanWatchTitle(data.title, service.name)
    if (!title || title.toLowerCase() === service.name.toLowerCase()) return
    const id = createHash('sha256').update(service.id + canonical).digest('hex')
    const entry: WatchEntry = { id, serviceId: service.id, serviceName: service.name, title, url: canonical, timestamp: Date.now(), artwork: this.entries.find(e => e.id === id)?.artwork }
    if (typeof data.progress === 'number' && Number.isFinite(data.progress) && data.progress >= 0) entry.progress = data.progress
    if (typeof data.duration === 'number' && Number.isFinite(data.duration) && data.duration > 0) entry.duration = data.duration
    this.entries = mergeWatch(this.entries, entry); this.save()
    const generation = this.generation
    if (typeof data.artwork !== 'string' || data.artwork.length > 4096 || entry.artwork) return
    try {
      const art = new URL(data.artwork, url)
      const { type, data: bytes } = await artworkBytes(art)
      if (!this.remember || generation !== this.generation || !this.entries.includes(entry)) return
      const filename = createHash('sha256').update(art.href).digest('hex')
      mkdirSync(this.directory, { recursive: true, mode: 0o700 })
      writeFileSync(path.join(this.directory, filename), JSON.stringify({ type, data: bytes.toString('base64') }), { mode: 0o600 })
      entry.artwork = filename; this.save()
    } catch { /* recording never depends on remote artwork */ }
  }
}
