const { spawn } = require('node:child_process')
const { writeFile } = require('node:fs/promises')
const path = require('node:path')

module.exports = async function afterSign(context) {
  if (context.electronPlatformName !== 'win32') return
  const manifest = path.join(context.appOutDir, 'resources', 'valvefin-vmp.json')
  await writeFile(manifest, JSON.stringify({ signed: false }))
  if (!process.env.EVS_ACCOUNT_NAME || !process.env.EVS_PASSWORD) return
  await new Promise((resolve, reject) => {
    const child = spawn('python', ['-m', 'castlabs_evs.vmp', 'sign-pkg', context.appOutDir], { stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, EVS_PASSWD: process.env.EVS_PASSWORD, EVS_NO_ASK: '1' } })
    child.once('error', reject)
    child.once('exit', (code) => code === 0 ? resolve() : reject(new Error(`EVS signing failed (${code})`)))
  })
  await writeFile(manifest, JSON.stringify({ signed: true }))
}
