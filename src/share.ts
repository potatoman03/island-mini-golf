import { HOLES, PAR } from './holes'

const versus = (n: number) => (n === 0 ? 'Level par' : `${Math.abs(n)} ${n < 0 ? 'under' : 'over'} par`)

const SCALE = 1.5

/** Draws the finished round as a portrait picture, with the last island as its backdrop. */
export async function scorecard(shoot: (w: number, h: number) => HTMLCanvasElement, player: string, scores: number[]) {
  await document.fonts.ready
  const W = 1080, H = 1350, c = document.createElement('canvas')
  c.width = W * SCALE
  c.height = H * SCALE
  const g = c.getContext('2d')!
  g.scale(SCALE, SCALE)
  const title = (px: number) => (g.font = `${px}px Caprasimo, Georgia, serif`)
  const body = (px: number) => (g.font = `600 ${px}px "Figtree Variable", system-ui, sans-serif`)
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#ffdcb8')
  sky.addColorStop(0.55, '#f5bfb4')
  sky.addColorStop(1, '#c5b6cf')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  g.drawImage(shoot(W * SCALE, H * SCALE), 0, 0, W, H)

  g.textAlign = 'center'
  title(120)
  g.fillStyle = '#b8552f'
  g.fillText('Skylinks', W / 2, 156)
  g.fillStyle = '#fff3da'
  g.fillText('Skylinks', W / 2, 148)

  const row = Math.min(76, 560 / HOLES.length), h = 330 + row * HOLES.length, x = 80, y = H - h - 80, w = W - 160
  g.fillStyle = '#fff3da'
  g.beginPath()
  g.roundRect(x, y, w, h, 44)
  g.fill()
  const total = scores.reduce((a, b) => a + b, 0), L = x + 56, R = x + w - 56
  g.fillStyle = '#3b2417'
  g.textAlign = 'left'
  title(64)
  g.fillText(player, L, y + 98, w - 330)
  g.textAlign = 'right'
  title(84)
  g.fillText(String(total), R, y + 104)
  body(32)
  g.fillStyle = '#6d4b36'
  g.fillText('strokes', R, y + 148)
  g.textAlign = 'left'
  g.fillText(versus(total - PAR), L, y + 148)
  HOLES.forEach((o, i) => {
    const ly = y + 200 + row * i
    g.fillStyle = '#ead2a8'
    g.fillRect(L, ly, R - L, 3)
    g.fillStyle = '#3b2417'
    body(34)
    g.textAlign = 'left'
    g.fillText(o.name, L, ly + row / 2 + 14)
    g.textAlign = 'right'
    g.fillText(String(scores[i]), R, ly + row / 2 + 14)
    g.fillStyle = '#6d4b36'
    g.fillText(`par ${o.par}`, R - 110, ly + row / 2 + 14)
  })
  g.fillStyle = '#c23a28'
  body(34)
  g.textAlign = 'center'
  g.fillText(`Can you beat it? ${location.host}`, W / 2, y + h - 48)
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.93))
  return blob && new File([blob], 'skylinks-scorecard.jpg', { type: 'image/jpeg' })
}

/** Opens the share sheet, or saves the picture and copies the text where there is none. Returns what to tell the player. */
export async function share(file: File | null, text: string) {
  const url = location.origin
  const touch = matchMedia('(pointer: coarse)').matches
  if (navigator.share && touch) {
    const withCard = file && navigator.canShare?.({ files: [file] })
    try {
      // iPhone drops the link when a file is attached unless it is part of the text.
      await navigator.share(withCard ? { files: [file], text: `${text} ${url}` } : { text, url })
      return null
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null
    }
  }
  const copied = await navigator.clipboard?.writeText(`${text} ${url}`).then(() => true, () => false)
  if (file) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  return file ? (copied ? 'Saved and copied' : 'Picture saved') : copied ? 'Copied' : 'Sharing is blocked here'
}
