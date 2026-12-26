// Connects the board to the HTTP API of the table. The board is WebAssembly, made from Blood.
import { EV } from './ui/abi.js'
import { semantics } from './ui/host.js'
import { drawQuads2d, labels } from './ui/render.js'
import { openWindow } from './ui/window.js'
import { inkRenderer } from './ink.js'
import { hearEnd, hearMove } from './sound.js'

// The panel is at the right side of the board. If the window is narrow, the panel is below it.
const isTall = innerWidth < innerHeight
const [WIDTH, HEIGHT] = isTall ? [528, 1144] : [792, 572]
const NEWS = 1, POLL_MS = 250
// The keys of the board for the arrow keys. Refer to `STEPS` in state.blood.
const STEPS = { ArrowLeft: 2, ArrowRight: 3, ArrowUp: 4, ArrowDown: 5 }
const ROLES = { watcher: 0, host: 1, white: 2, black: 3 }
const WATCHER = { role: 'watcher', token: '' }

const canvas = document.getElementById('page')
const ink = document.getElementById('ink')
const access = document.getElementById('access')
const status = document.getElementById('status')
const ctx = canvas.getContext('2d')

// The server prints a link that ends with #host=. The user of that link is the host.
// The browser does not send this part of the link. Other users get a token when they join.
let seat = JSON.parse(sessionStorage.getItem('seat')) ?? WATCHER
const hostToken = new URLSearchParams(location.hash.slice(1)).get('host')
if (hostToken) {
  take({ role: 'host', token: hostToken })
  history.replaceState(null, '', location.pathname)
}

document.documentElement.style.setProperty('--w', WIDTH)
document.documentElement.style.setProperty('--h', HEIGHT)

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const wasm = await (await fetch('board.wasm')).arrayBuffer()
const board = await openWindow(wasm, WIDTH, HEIGHT, calm)
const blood = board.exports
const buffer = { at: 0, size: 0 }

function take(next) {
  seat = next
  sessionStorage.setItem('seat', JSON.stringify(seat))
}

// --- draw the board ---

let frameId = 0, timer = 0, wakeId = 0
const sync = semantics(access, null, step, null)
const pen = inkRenderer(ink, WIDTH, HEIGHT, readStain, readImage)

// Sends an event to the board.
function step(kind = 0, mods = 0, a = 0, b = 0) {
  clearTimeout(wakeId)
  const now = performance.now(), frame = board.step(now, kind, mods, a, b)
  drawPage(frame)
  pen.setStrokes(frame)
  sync(frame, false)
  const { wakeup } = frame
  if (wakeup.kind !== 'idle') wakeId = setTimeout(step, wakeup.kind === 'at' ? Math.max(wakeup.deadline - now, 0) : 16)
  hearMove(blood.take_sounds(board.handle))
  animate()
  sendOrders()
}

// Draws the pieces and the blood. While they move, this is the only work of each frame.
function animate() {
  cancelAnimationFrame(frameId)
  clearTimeout(timer)
  const delay = blood.animate(board.handle, performance.now())
  pen.draw(readStains(), readImages())
  if (delay === 1) frameId = requestAnimationFrame(animate)
  else if (delay) timer = setTimeout(animate, delay)
}

// Draws the squares and the text, but only if they changed.
let drawn = []
function drawPage(frame) {
  const parts = [frame.quads, frame.runBytes, frame.text, frame.clips]
  if (parts.every((it, i) => isSame(it, drawn[i]))) return
  drawn = parts.map(it => it.slice())
  const scale = canvas.width / WIDTH
  drawQuads2d(ctx, frame, WIDTH, HEIGHT, scale)
  labels(ctx, frame.runs, WIDTH, HEIGHT, scale, 'all', false)
}

function isSame(a, b) {
  if (a.length !== b?.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

// The blood on the board. Refer to `read_stains` in exports.blood.
function readStains() {
  const size = 8 * 8
  room(size * 4)
  const count = blood.read_stains(board.handle, buffer.at, size)
  const numbers = new Float32Array(blood.memory.buffer, buffer.at, size)
  return Array.from({ length: count }, (_, i) => numbers.slice(i * 8, i * 8 + 8))
}

function readStain(index, size) {
  room(size * 4)
  blood.read_stain(board.handle, index, buffer.at, size)
  return new Float32Array(blood.memory.buffer, buffer.at, size)
}

// The number and the position of each image. Refer to `read_images`.
function readImages() {
  const size = 2 * 80
  room(size * 8)
  const count = blood.read_images(board.handle, buffer.at, size)
  const { buffer: bytes } = blood.memory
  const numbers = new BigUint64Array(bytes, buffer.at, size), places = new Uint32Array(bytes, buffer.at, size * 2)
  return Array.from({ length: count }, (_, i) => [numbers[i * 2], places[i * 4 + 2] / 256, places[i * 4 + 3] / 256])
}

function readImage(index) {
  const size = 10 * 1500
  room(size * 4)
  const count = blood.read_image(board.handle, index, buffer.at, size)
  return new Float32Array(blood.memory.buffer, buffer.at, count)
}

new ResizeObserver(([{ contentRect }]) => {
  for (const it of [canvas, ink]) {
    it.width = Math.round(contentRect.width * devicePixelRatio)
    it.height = Math.round(contentRect.height * devicePixelRatio)
  }
  drawn = []
  access.style.transform = `scale(${contentRect.width / WIDTH})`
  step()
}).observe(canvas)

canvas.parentElement.addEventListener('pointermove', e => {
  const box = canvas.getBoundingClientRect(), points = 16 * WIDTH / box.width
  step(EV.move, 0, Math.round((e.clientX - box.x) * points), Math.round((e.clientY - box.y) * points))
})
canvas.parentElement.addEventListener('pointerleave', () => step(EV.move, 0, -16, -16))

// After a click with a pointer, remove the focus. If not, an arrow key shows a frame on the square.
access.addEventListener('click', e => { if (e.detail) e.target.blur() })

addEventListener('keydown', e => {
  if (!STEPS[e.key] || e.ctrlKey || e.metaKey || e.altKey) return
  e.preventDefault()
  step(EV.hotkey, 0, STEPS[e.key])
})

// --- communicate with the table ---

// Gets `size` bytes in the memory of the module.
// A call to the module can replace `memory.buffer`. After a call, get `memory.buffer` again.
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

let shown = '', last
async function look() {
  try {
    const game = await (await fetch('api/game')).text()
    if (game !== shown) {
      show(shown = game)
      const now = JSON.parse(game)
      hearEnd(last, now, sideOf(seat.role, now))
      checkSeat(last = now)
    }
    explain(last)
  } catch {
    say('There is no connection to the table.', true)
  }
}

const sideOf = (role, game) => role === 'host' ? game.host : role === 'watcher' ? '' : role

function say(words, isBad) {
  status.textContent = words
  status.classList.toggle('bad', isBad)
}

// Writes the text below the board: a problem, or how to play with a friend.
function explain(game) {
  const { notice, address, white, black } = game
  if (notice) return say(notice, true)
  if (seat.role === 'watcher' && !white && !black) return say('Click "join" to play.', false)
  if (seat.role !== 'host' || white || black) return say('', false)
  const invite = address ? `send this link: ${address}` : 'start this command: build/royal-blood --public'
  say(`Tell your agent to join, or select a plugin. To play with a friend, ${invite}`, false)
}

// The host can remove the opponent, or change sides.
function checkSeat(game) {
  if (seat.role !== 'white' && seat.role !== 'black') return
  const side = game.host === 'white' ? 'black' : 'white'
  if (game[side] && side === seat.role) return
  take(game[side] ? { ...seat, role: side } : WATCHER)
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

document.fonts.ready.then(() => {
  drawn = []
  step()
})
showSeat()
for (;;) {
  await look()
  await new Promise(resolve => setTimeout(resolve, POLL_MS))
}
