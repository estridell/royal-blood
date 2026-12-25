// Connects the board, which is Blood compiled to WebAssembly, to the table's HTTP API.
import { EV, STRIDE } from './ui/abi.js'
import { semantics } from './ui/host.js'
import { decodeHalf, drawQuads2d, labels } from './ui/render.js'
import { openWindow } from './ui/window.js'

const WIDTH = 528, HEIGHT = 564, NEWS = 1, POLL_MS = 250
const ROLES = { watcher: 0, host: 1, white: 2, black: 3 }
const WATCHER = { role: 'watcher', token: '' }

const canvas = document.getElementById('ink')
const access = document.getElementById('access')
const status = document.getElementById('status')
const ctx = canvas.getContext('2d')

// The table prints a link that ends in #host=..., and whoever opens that link runs the game.
// A fragment never leaves the browser. Everyone else gets a token by sitting down.
let seat = JSON.parse(sessionStorage.getItem('seat')) ?? WATCHER
const hostToken = new URLSearchParams(location.hash.slice(1)).get('host')
if (hostToken) {
  take({ role: 'host', token: hostToken })
  history.replaceState(null, '', location.pathname)
}

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const wasm = await (await fetch('board.wasm')).arrayBuffer()
const board = await openWindow(wasm, WIDTH, HEIGHT, calm)
const blood = board.exports
const buffer = { at: 0, size: 0 }

function take(next) {
  seat = next
  sessionStorage.setItem('seat', JSON.stringify(seat))
}

// --- drawing ---

let frameId = 0, timer = 0
const sync = semantics(access, null, step, null)

function step(kind = 0, mods = 0, a = 0, b = 0) {
  cancelAnimationFrame(frameId)
  clearTimeout(timer)
  const frame = board.step(performance.now(), kind, mods, a, b)
  const scale = canvas.width / WIDTH
  drawQuads2d(ctx, frame, WIDTH, HEIGHT, scale)
  drawInk(frame, scale)
  labels(ctx, frame.runs, WIDTH, HEIGHT, scale, 'all', false)
  sync(frame, false)
  const { wakeup } = frame
  if (wakeup.kind === 'now') frameId = requestAnimationFrame(() => step())
  if (wakeup.kind === 'at') timer = setTimeout(step, Math.max(0, wakeup.deadline - performance.now()))
  sendOrders()
}

// The canvas renderer in `ui.web` leaves strokes to the GPU. The pieces are nothing but short
// horizontal ones, so draw those as rectangles, one path per color.
function drawInk({ strokes, strokeCount }, scale) {
  const data = new DataView(strokes.buffer, strokes.byteOffset, strokeCount * STRIDE.stroke)
  const paths = new Map()
  for (let at = 0; at < data.byteLength; at += STRIDE.stroke) {
    const x = data.getFloat32(at, true), y = data.getFloat32(at + 4, true)
    const width = data.getFloat32(at + 16, true) - x, half = data.getFloat32(at + 24, true)
    const color = data.getBigUint64(at + 40, true)
    if (!paths.has(color)) paths.set(color, new Path2D())
    paths.get(color).rect(x, y - half, width, half * 2)
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  for (const [color, path] of paths) {
    ctx.fillStyle = css(color)
    ctx.fill(path)
  }
}

// Four linear half floats, premultiplied, to a CSS color.
function css(color) {
  const [r, g, b, a] = [0n, 16n, 32n, 48n].map(shift => decodeHalf(Number((color >> shift) & 0xffffn)))
  return `color(srgb-linear ${r / a} ${g / a} ${b / a} / ${a})`
}

new ResizeObserver(([{ contentRect }]) => {
  canvas.width = Math.round(contentRect.width * devicePixelRatio)
  canvas.height = Math.round(contentRect.height * devicePixelRatio)
  access.style.transform = `scale(${contentRect.width / WIDTH})`
  step()
}).observe(canvas)

canvas.parentElement.addEventListener('pointermove', e => {
  const box = canvas.getBoundingClientRect(), points = 16 * WIDTH / box.width
  step(EV.move, 0, Math.round((e.clientX - box.x) * points), Math.round((e.clientY - box.y) * points))
})
canvas.parentElement.addEventListener('pointerleave', () => step(EV.move, 0, -16, -16))

// --- talking to the table ---

// A place in the module's memory for `size` bytes.
function room(size) {
  if (size > buffer.size) {
    if (buffer.size) blood.blood_free(buffer.at, buffer.size)
    buffer.at = blood.blood_alloc(size, 16) >>> 0
    buffer.size = size
  }
  return new Uint8Array(blood.memory.buffer, buffer.at, buffer.size)
}

function show(game) {
  const json = new TextEncoder().encode(game)
  room(json.length).set(json)
  if (blood.show_game(board.handle, buffer.at, json.length)) step(EV.hotkey, 0, NEWS)
}

function showSeat() {
  blood.set_role(board.handle, ROLES[seat.role])
  step()
}

let shown = ''
async function look() {
  try {
    const game = await (await fetch('api/game')).text()
    if (game !== shown) show(shown = game)
    status.textContent = ''
    checkSeat(JSON.parse(game))
  } catch {
    status.textContent = 'the table is offline'
  }
}

// Someone may have been asked to leave.
function checkSeat(game) {
  if (game[seat.role] !== '') return
  take(WATCHER)
  showSeat()
}

async function sendOrders() {
  const size = blood.take_order(board.handle, room(1024) && buffer.at, buffer.size)
  if (!size) return
  const orders = new TextDecoder().decode(room(size).slice(0, size)).trim().split('\n')
  for (const order of orders) {
    const at = order.indexOf(' '), name = order.slice(0, at)
    const answer = await fetch(`api/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...JSON.parse(order.slice(at)), ...(name !== 'sit' && { token: seat.token }) }),
    })
    if (name === 'sit' && answer.ok) {
      const { color, token } = await answer.json()
      take({ role: color, token })
      showSeat()
    }
  }
  await look()
}

document.getElementById('address').textContent = location.host
document.fonts.ready.then(() => step())
showSeat()
for (;;) {
  await look()
  await new Promise(resolve => setTimeout(resolve, POLL_MS))
}
