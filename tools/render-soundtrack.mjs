/**
 * Records tunes to WAV using the game's own audio code, and prints their levels.
 *   npm run dev   (in another terminal)
 *   node tools/render-soundtrack.mjs out [seconds] [tune ...]
 * Set CHROME to a browser path if Chrome is not installed in the usual place.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const [out = 'out', seconds = '75', ...ids] = process.argv.slice(2)
const url = process.env.URL ?? 'http://localhost:5173'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
const page = await browser.newPage()
await page.route('**/', (r) => r.fulfill({ contentType: 'text/html', body: '<p>render</p>' }))
await page.goto(url)
const all = ids.length ? ids : await page.evaluate(async () => Object.keys((await import('/src/sound/tracks.ts')).TRACKS))
for (const id of all) {
  const { b64, clipped } = await page.evaluate(async ([id, s]) => {
    const { renderTrack } = await import('/src/sound/music.ts')
    const b = await renderTrack(id, s), n = b.length, l = b.getChannelData(0), r = b.getChannelData(1), v = new DataView(new ArrayBuffer(44 + n * 4))
    const text = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
    text(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true)
    v.setUint32(24, 44100, true); v.setUint32(28, 176400, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); text(36, 'data'); v.setUint32(40, n * 4, true)
    let clipped = 0
    for (let i = 0; i < n; i++) {
      if (Math.abs(l[i]) >= 1 || Math.abs(r[i]) >= 1) clipped++
      v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true)
      v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i])) * 32767, true)
    }
    const u = new Uint8Array(v.buffer)
    let t = ''
    for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768))
    return { b64: btoa(t), clipped }
  }, [id, Number(seconds)])
  const f = `${out}/${id}.wav`
  writeFileSync(f, Buffer.from(b64, 'base64'))
  // ffmpeg is optional. Its summary comes last, after a line for every moment.
  const run = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const log = run.status === 0 ? run.stderr.split('\n').slice(-15).join('\n') : ''
  const levels = log && `loudness ${/I:\s+(\S+) LUFS/.exec(log)?.[1]} LUFS, range ${/LRA:\s+(\S+)/.exec(log)?.[1]} LU, peak ${/Peak:\s+(\S+)/.exec(log)?.[1]} dBFS`
  console.log(`${id.padEnd(9)} ${levels}, clipped samples ${clipped}`)
}
await browser.close()
