import './soundmenu.css'
import type { Audio, Choice } from './audio'
import { TRACKS } from './sound/tracks'

const PLACE: Record<keyof typeof TRACKS, string> = {
  start: 'Start screen', windmill: 'Windmill Meadow', gorge: 'Cascade Gorge', sunset: 'Sunset Point', airmail: 'Airmail Bay',
  geyser: 'Geyser Springs', mine: 'Runaway Mine', pinball: 'Pinball Falls', castle: 'Cloud Castle', end: 'Scorecard',
}
const ICON = (on: boolean) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" fill="currentColor"/>${on ? '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>' : '<path d="m16 9.5 5 5m0-5-5 5"/>'}</svg>`

/** The sound button and the panel it opens. */
export function soundMenu(audio: Audio, button: HTMLButtonElement, closed: () => void) {
  const s = audio.settings
  const row = (id: Choice, name: string, place: string) =>
    `<label class="tune"><input type="radio" name="tune" value="${id}"${s.track === id ? ' checked' : ''}><span><b>${name}</b><small>${place}</small></span></label>`
  const slider = (id: 'music' | 'effects', name: string) =>
    `<label class="level"><span>${name}</span><input id="s-${id}" type="range" min="0" max="100" step="5" value="${Math.round(s[id] * 100)}"><output for="s-${id}"></output></label>`
  const box = document.createElement('dialog')
  box.id = 'sound'
  box.setAttribute('aria-labelledby', 's-title')
  const iphone = /iPhone|iPad/.test(navigator.userAgent)
  box.innerHTML = `
    <header><h2 id="s-title">Sound</h2><button class="icon" id="s-close" aria-label="Close"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header>
    <label class="switch"><span>All sound</span><input id="s-on" type="checkbox" role="switch"${s.on ? ' checked' : ''}></label>
    ${iphone ? '<p>No sound? Check that your iPhone is not on silent.</p>' : ''}
    <div class="levels">${slider('music', 'Music')}${slider('effects', 'Effects')}</div>
    <h3 id="s-tune">Tune</h3><div class="tunes" role="radiogroup" aria-labelledby="s-tune">${row('auto', 'Match the island', 'A new tune on every hole')}${Object.entries(TRACKS).map(([id, t]) => row(id as Choice, t.name, PLACE[id as keyof typeof TRACKS])).join('')}</div>`
  document.body.append(box)
  const on = box.querySelector<HTMLInputElement>('#s-on')!

  const draw = () => {
    const loud = s.on && s.music + s.effects > 0
    button.innerHTML = ICON(loud)
    button.setAttribute('aria-label', loud ? 'Sound settings' : 'Sound settings, sound is off')
    on.checked = s.on
    box.classList.toggle('off', !s.on)
    for (const id of ['music', 'effects'] as const) {
      const i = box.querySelector<HTMLInputElement>(`#s-${id}`)!
      i.style.setProperty('--at', `${i.value}%`)
      i.nextElementSibling!.textContent = i.value === '0' ? 'Off' : i.value
    }
  }
  // Moving any control turns sound back on: the player clearly wants to hear it.
  on.onchange = () => (audio.set({ on: on.checked }), draw())
  for (const id of ['music', 'effects'] as const) {
    const i = box.querySelector<HTMLInputElement>(`#s-${id}`)!
    i.oninput = () => (audio.set({ [id]: Number(i.value) / 100, on: true }), draw())
    if (id === 'effects') i.onchange = () => audio.bumper()
  }
  box.querySelector<HTMLElement>('.tunes')!.onchange = (e) => {
    audio.set({ track: (e.target as HTMLInputElement).value as Choice, on: true, ...(s.music === 0 ? { music: 0.6 } : {}) })
    box.querySelector<HTMLInputElement>('#s-music')!.value = String(Math.round(s.music * 100))
    draw()
  }
  button.setAttribute('aria-haspopup', 'dialog')
  button.onclick = () => {
    audio.click()
    box.showModal()
    box.querySelector('.tune:has(:checked)')?.scrollIntoView({ block: 'nearest' })
  }
  box.querySelector<HTMLElement>('#s-close')!.onclick = () => box.close()
  box.onclick = (e) => {
    if (e.target === box) box.close()
  }
  // The game listens for arrow keys and space too.
  box.addEventListener('keydown', (e) => e.stopPropagation())
  box.onclose = closed
  draw()
}
