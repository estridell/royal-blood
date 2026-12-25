// Makes a sound for each event. Push M to set the sound to off or on.
let audio, isMuted = localStorage.getItem('muted') === 'yes'

// A browser permits sound only after the user clicks on the page.
addEventListener('pointerdown', () => { audio ??= new AudioContext(); audio.resume() })
addEventListener('keydown', e => {
  if (e.key !== 'm' || e.ctrlKey || e.metaKey) return
  isMuted = !isMuted
  localStorage.setItem('muted', isMuted ? 'yes' : 'no')
})

function fade(node, at, length, volume) {
  const gain = audio.createGain()
  gain.gain.setValueAtTime(volume, at)
  gain.gain.exponentialRampToValueAtTime(0.001, at + length)
  node.connect(gain).connect(audio.destination)
  node.start(at)
  node.stop(at + length)
}

// A drum sound. The frequency and the volume decrease together.
function drum(at, from, to, length, volume) {
  const tone = audio.createOscillator()
  tone.type = 'triangle'
  tone.frequency.setValueAtTime(from, at)
  tone.frequency.exponentialRampToValueAtTime(to, at + length)
  fade(tone, at, length, volume)
}

function snap(at, length, volume) {
  const noise = audio.createBufferSource()
  noise.buffer = audio.createBuffer(1, audio.sampleRate * length, audio.sampleRate)
  noise.buffer.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1 })
  fade(noise, at, length, volume)
}

// Small speakers do not play low frequencies. Thus, each sound has a part above 500 Hz.
const SOUNDS = {
  move(at) { drum(at, 950, 520, 0.16, 0.65); drum(at, 320, 160, 0.16, 0.35); snap(at, 0.04, 0.2) },
  capture(at) { drum(at, 760, 340, 0.24, 0.6); drum(at, 240, 90, 0.24, 0.3); snap(at, 0.12, 0.35) },
  check(at) { drum(at, 880, 780, 0.2, 0.7); drum(at + 0.13, 1175, 1040, 0.3, 0.7) },
  end(at) { for (const [i, note] of [784, 622, 392].entries()) drum(at + i * 0.18, note, note * 0.9, 0.7, 0.7) },
}

const men = game => game.fen.split(' ')[0].replace(/[^a-z]/gi, '').length

// Makes the sound for the change from `before` to `after`.
export function hear(before, after) {
  if (!audio || isMuted || !before) return
  const hasMoved = after.moves.length > before.moves.length
  const isOver = after.moves.length > 0 && !after.legal.length && before.legal.length > 0
  if (!hasMoved && !isOver) return
  const name = isOver ? 'end' : after.status === 'check' ? 'check' : men(after) < men(before) ? 'capture' : 'move'
  SOUNDS[name](audio.currentTime)
}
