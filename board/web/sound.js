// Plays a sound for each event. Push M to set the sound to off or on.
import * as noise from './noise.js'
import { playCall } from './trumpet.js'

let audio, isMuted = localStorage.getItem('muted') === 'yes'

// A browser permits sound only after the user clicks on the page.
addEventListener('pointerdown', () => {
  if (!audio) {
    audio = new AudioContext()
    prepare()
  }
  audio.resume()
})
addEventListener('keydown', e => {
  if (e.key !== 'm' || e.ctrlKey || e.metaKey) return
  isMuted = !isMuted
  localStorage.setItem('muted', isMuted ? 'yes' : 'no')
})

// It takes some time to make a sound. Thus, a different thread makes the next sounds before they are necessary.
const READY = 3, ready = { knock: [], splat: [], blade: [] }
const worker = new Worker('noise-worker.js', { type: 'module' })
worker.onmessage = ({ data: { name, wave } }) => ready[name].push(wave)

const order = name => worker.postMessage({ name, rate: audio.sampleRate })
function prepare() { for (const name in ready) for (let i = 0; i < READY; i++) order(name) }

function play(name, at) {
  const wave = ready[name].shift() ?? noise[name](audio.sampleRate)
  const buffer = new AudioBuffer({ length: wave.length, sampleRate: audio.sampleRate })
  buffer.copyToChannel(wave, 0)
  const source = new AudioBufferSourceNode(audio, { buffer })
  source.connect(audio.destination)
  source.start(at)
  order(name)
}

// Plays the sounds of a move when its piece lands. The board supplies `events`.
export function hearMove(events) {
  if (!audio || isMuted || !events) return
  const at = audio.currentTime + (events >> 3) / 1000
  if (events & 1) play('knock', at)
  if (events & 2) play('splat', at)
  if (events & 4) play('blade', at + 0.12)
}

// Plays trumpets at the end of a game. `side` is the color of the user. A watcher hears the winner.
export function hearEnd(before, after, side) {
  if (!audio || isMuted || !before) return
  const isOver = after.moves.length > 0 && !after.legal.length && before.legal.length > 0
  if (!isOver) return
  const { winner } = after, result = !winner ? 'draw' : !side || side === winner ? 'win' : 'loss'
  playCall(audio, result, audio.currentTime + (after.moves.length > before.moves.length ? 0.9 : 0))
}
