// The sounds of the pieces: a wood knock, a wet splat and a blade. The page makes them: there are no sound files.
import { SPLATS } from './splats.js'

const START = 0.0007
const chance = (from, to) => from + (to - from) * Math.random()

// The tones of a wood block: [hertz, milliseconds, level, phase]. Together they make one short knock.
const WOOD = [
  [636, 5.7, 0.824, 0.30], [583, 6.8, 0.742, -0.90], [1529, 4.3, 0.737, -1.86], [669, 4.5, 0.718, 1.49],
  [833, 4.6, 0.553, 2.10], [1388, 3.2, 0.655, -2.92], [1581, 4.0, 0.581, 0.52], [1140, 4.9, 0.498, 1.66],
  [786, 9.8, 0.324, 0.63], [2160, 4.3, 0.462, -1.62], [1231, 6.1, 0.360, 3.09], [518, 3.9, 0.441, -1.89],
  [2032, 4.3, 0.392, -2.82], [913, 8.3, 0.219, 2.92], [2220, 5.2, 0.269, 0.74], [1946, 5.5, 0.259, 1.74],
  [101, 19.2, 0.091, 0.40], [1043, 12.2, 0.112, -0.13], [730, 11.2, 0.110, 2.72], [1309, 9.7, 0.106, 1.25],
  [85, 27.2, 0.063, -1.95], [372, 9.7, 0.093, -2.31], [993, 17.2, 0.070, 3.00], [1791, 6.9, 0.101, 0.96],
  [413, 19.0, 0.047, -1.03], [2762, 21.9, 0.024, 0.82], [2512, 22.8, 0.023, -2.33], [1889, 11.6, 0.029, 1.18],
  [141, 15.1, 0.021, 1.64], [117, 61.1, 0.007, 3.02],
]

// A piece touches the board. A different size makes each knock a little different.
export function knock(rate) {
  const wave = new Float32Array(0.25 * rate), size = chance(0.94, 1.06)
  for (const [hertz, decay, level, phase] of WOOD) ring(wave, rate, hertz * size, decay / size / 1000, 0.85 * level, phase)
  hit(wave, rate, 750, 0.7, 0.035, 0.03)
  return wave
}

// A blade goes through, and the blood slaps the board. A picture in splats.js gives the loudness of each band.
// New noise fills the picture each time, thus no two splats are the same.
let last
export function splat(rate) {
  const choices = SPLATS.filter(it => it !== last)
  const picture = last = choices[Math.floor(Math.random() * choices.length)]
  const step = Math.round(0.005 * rate), wave = new Float32Array(picture[0].length * step)
  picture.forEach((row, i) => {
    const hertz = 50 * 2 ** (i / 2), sound = hertz < 190 ? hum(wave.length, rate, hertz, i / 2) : hiss(wave.length, rate, hertz)
    let from = 0
    for (let at = 0; at < row.length; at++) {
      const next = at + 1 < row.length ? loudness(row[at + 1]) : 0, now = at ? from : loudness(row[0])
      for (let k = 0, j = at * step; k < step; k++, j++) wave[j] += sound[j] * (now + (next - now) * k / step)
      from = next
    }
  })
  for (let i = 0; i < START * rate; i++) wave[i] *= i / rate / START

  // The deep part gives the splat its weight.
  ring(wave, rate, chance(27, 34), 0.09, 0.42)
  ring(wave, rate, chance(44, 52), 0.06, 0.2)
  const peak = wave.reduce((most, it) => Math.max(most, Math.abs(it)), 0)
  return wave.map(it => it * 0.85 / peak)
}

const loudness = letter => letter === 'a' ? 0 : 0.6 * 10 ** ((2.5 * (letter.charCodeAt(0) - 97) - 66) / 20)

function hum(length, rate, hertz, phase) {
  const wave = new Float32Array(length)
  for (let i = 0; i < length; i++) wave[i] = Math.SQRT2 * Math.sin(2 * Math.PI * hertz * i / rate + phase)
  return wave
}

// Noise near one pitch, with a mean level of 1.
function hiss(length, rate, hertz) {
  const wave = noise(length)
  filter(wave, rate, hertz, 2.2)
  filter(wave, rate, hertz, 2.2)
  let sum = 0
  for (let i = 0; i < length; i++) sum += wave[i] * wave[i]
  const level = 1 / Math.sqrt(sum / length)
  for (let i = 0; i < length; i++) wave[i] *= level
  return wave
}

function noise(length) {
  const wave = new Float32Array(length)
  for (let i = 0; i < length; i++) wave[i] = 2 * Math.random() - 1
  return wave
}

// A sword leaves its sheath.
export function blade(rate) {
  const wave = new Float32Array(1.1 * rate), size = chance(0.98, 1.02)
  for (const [hertz, decay, level] of [[2340, 0.16, 0.05], [2690, 0.25, 0.17], [2698, 0.22, 0.08], [3401, 0.11, 0.045], [3792, 0.09, 0.04], [5480, 0.05, 0.02]]) {
    ring(wave, rate, hertz * size, decay, level)
  }
  ring(wave, rate, 98, 0.2, 0.12)
  hit(wave, rate, 800, 0.6, 0.08, 0.04)
  hit(wave, rate, 3300, 0.6, 0.05, 0.1)
  hit(wave, rate, 7000, 0.7, 0.03, 0.06)
  return wave
}

// Adds a tone that becomes quiet. The code turns a point around a circle that becomes smaller.
function ring(wave, rate, hertz, decay, level, phase = -Math.PI / 2) {
  const count = Math.min(wave.length, 7 * decay * rate), turn = 2 * Math.PI * hertz / rate, fade = Math.exp(-1 / decay / rate)
  const right = fade * Math.cos(turn), up = fade * Math.sin(turn)
  let x = level * Math.cos(phase), y = level * Math.sin(phase)
  for (let i = 0; i < count; i++) {
    wave[i] += x
    const next = x * right - y * up
    y = x * up + y * right
    x = next
  }
}

// Adds noise near one pitch that becomes quiet. A small `focus` lets more pitches through.
function hit(wave, rate, hertz, focus, decay, level) {
  const sound = noise(Math.min(wave.length, 6 * decay * rate))
  filter(sound, rate, hertz, focus)
  const loud = level * Math.sqrt(rate * focus / hertz)
  sound.forEach((it, i) => { wave[i] += loud * Math.min(1, i / rate / START) * Math.exp(-i / rate / decay) * it })
}

// Keeps only the sound near one pitch.
function filter(wave, rate, hertz, focus) {
  const g = Math.tan(Math.PI * hertz / rate), k = 1 / focus, a = 1 / (1 + g * (g + k))
  let low = 0, band = 0
  for (let i = 0; i < wave.length; i++) {
    const out = a * (band + g * (wave[i] - low)), next = low + g * out
    band = 2 * out - band
    low = 2 * next - low
    wave[i] = k * out
  }
}
