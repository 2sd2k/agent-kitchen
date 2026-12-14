import { PLATFORM_COLOR, PLATFORM_LABEL } from '../hooks/shared.ts'

// Node strips TypeScript before serving this self-contained browser function.
export function mount() {
  const INTERVAL = 1000
  const select = document.querySelector('select')!
  const scene = document.querySelector('main')!
  const text = document.querySelector('output')!
  const settings = new URLSearchParams(location.search)
  const filters = [...document.querySelectorAll<HTMLButtonElement>('button[data-room]')]
  const platforms = filters.map(button => button.value)
  let room = settings.get('room') ?? 'all'
  let menu = ''
  let lastPicture = ''
  const choose = (key: string) => {
    room = key
    if (room !== 'all') settings.set('room', room)
    else settings.delete('room')
    history.replaceState(null, '', '?' + settings)
    void refresh()
  }
  for (const button of filters) button.onclick = () => choose(button.value)
  select.onchange = () => choose(select.value)
  let serial = 0
  async function refresh() {
    const version = ++serial
    const query = new URLSearchParams({ room, w: String(scene.clientWidth), h: String(scene.clientHeight) })
    try {
      const response = await fetch('/view?' + query)
      if (!response.ok) throw new Error('offline')
      const data = await response.json()
      if (version !== serial) return
      if (!platforms.includes(room) && room && !data.keys.includes(room)) {
        choose('all')
        return
      }
      for (const button of filters) button.setAttribute('aria-pressed', String(button.value === room))
      const next = data.keys.join()
      if (next !== menu) {
        const options = data.keys.map((id: string) => new Option(id.split('-')[0] + ' · ' + id.split('-')[1]?.slice(0, 6), id))
        select.replaceChildren(new Option('Session', '-'), new Option('Follow latest', ''), ...options)
        select.options[0]!.disabled = true
        menu = next
      }
      select.value = platforms.includes(room) ? '-' : room
      if (text.textContent !== data.summary) text.textContent = data.summary
      if (lastPicture === data.picture) return
      const img = new Image()
      img.alt = data.summary
      const src = URL.createObjectURL(new Blob([data.picture], { type: 'image/svg+xml' }))
      img.src = src
      try {
        await img.decode()
        if (version === serial) {
          scene.replaceChildren(img)
          lastPicture = data.picture
        }
      } finally {
        URL.revokeObjectURL(src)
      }
    } catch {
      if (version === serial) text.textContent = 'Disconnected · retrying'
    }
  }
  void refresh()
  setInterval(() => { if (!document.hidden) void refresh() }, INTERVAL)
}

const buttons = Object.entries(PLATFORM_COLOR).map(([platform, color]) =>
  '<button data-room value="' + platform + '" style="--ink:' + color + '">' +
  PLATFORM_LABEL[platform as keyof typeof PLATFORM_LABEL] + '</button>').join('')

export const page = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Agent Kitchen</title>
<style>
* { box-sizing:border-box }
body { margin:0; height:100dvh; display:flex; flex-direction:column; background:#201825; color:#fff6e6; font:15px monospace }
header { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:12px; background:#39283f }
strong { color:#ffd166; letter-spacing:.06em }
nav { display:flex; gap:5px; flex-wrap:wrap }
button { background:#21182a; color:inherit; border:1px solid #775778; font:inherit; border-radius:6px; min-height:36px; cursor:pointer; padding:7px 9px }
button:before { content:""; display:inline-block; width:9px; height:9px; background:var(--ink); margin-right:7px }
button[aria-pressed=true] { box-shadow:inset 0 -3px var(--ink); border-color:var(--ink); background:#4f3959 }
button:focus-visible,select:focus-visible { outline:2px solid #fff6e6; outline-offset:2px }
select { background:#21182a; color:inherit; border:1px solid #b9a9c4; font:inherit; padding:8px; border-radius:6px }
output { margin-left:auto; color:#96e1c6; font-size:14px }
main { flex:auto; min-height:0; display:grid; place-items:center; grid-template:100% / 100% }
img { width:100%; height:100%; object-fit:contain }
</style>
<header><strong>AGENT KITCHEN</strong><nav aria-label="Platforms"><button data-room value="all" aria-pressed="true" style="--ink:#ffd166">All agents</button>${buttons}</nav><select aria-label="Session"><option value="-" disabled selected>Session</option><option value="">Follow latest</option></select>
<output aria-live="polite">Connecting…</output></header><main></main><script src="/viewer.js" defer></script></html>`
