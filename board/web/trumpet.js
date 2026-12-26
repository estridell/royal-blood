// Trumpets for the end of a game. The page makes this sound: there is no sound file.
// All three calls start with the same three notes. Then the notes go up, go down, or lose their way.
// A royal trumpet has no valves: each pitch is a multiple of one low note.
// A note is [start, length, multiples]. The times are in seconds.
const LOW = 130.8
const CALLS = {
  win: {
    notes: [[0, 0.08, [3]], [0.15, 0.08, [3]], [0.3, 0.08, [3]], [0.45, 0.24, [4, 3]], [0.75, 0.24, [5, 4]], [1.05, 1.3, [6, 5, 4]]],
    bright: 1, swell: 1.3,
  },
  loss: {
    notes: [[0, 0.12, [3]], [0.22, 0.12, [3]], [0.44, 0.12, [3]], [0.66, 0.46, [2.4]], [1.2, 0.46, [2.25]], [1.76, 1.4, [2, 1.5, 1.2]]],
    bright: 0.6, swell: 0.5, fall: -60,
  },
  draw: {
    notes: [[0, 0.08, [3]], [0.15, 0.08, [3]], [0.3, 0.08, [3]], [0.48, 1.4, [4]]],
    bright: 0.85, swell: 0.6, slide: 0.7, wobble: 60,
  },
}

const PLAYERS = [{ cents: -3, late: 0 }, { cents: 4, late: 0.009 }]

export function playCall(audio, name, at) {
  const call = CALLS[name], out = hall(audio)
  for (const [start, length, multiples] of call.notes) {
    const isLast = start === call.notes.at(-1)[0]
    multiples.forEach((multiple, part) => PLAYERS.forEach((player, i) => {
      const level = 0.17 / Math.sqrt(multiples.length) * (part ? 0.8 : 1)
      const late = player.late + part * 0.004
      blow(audio, out, { hertz: LOW * multiple, level, length, isLast, call, cents: player.cents, at: at + start + late, rate: 5.2 + 0.3 * i + 0.1 * part })
    }))
  }
}

// One player blows one note. The tone becomes brighter when the note becomes louder, as in a real trumpet.
function blow(audio, out, { hertz, level, length, isLast, call, cents, at, rate }) {
  const end = at + length, stop = end + 0.25, calm = at + Math.min(0.13, length)
  const reed = new OscillatorNode(audio, { type: 'sawtooth', frequency: hertz })
  const tone = new BiquadFilterNode(audio, { type: 'lowpass', frequency: hertz, Q: 0.8 })
  const bell = new BiquadFilterNode(audio, { type: 'peaking', frequency: 1500, Q: 0.8, gain: 9 })
  const thin = new BiquadFilterNode(audio, { type: 'lowshelf', frequency: 600, gain: -9 })
  const loud = new GainNode(audio, { gain: 0 })
  reed.connect(tone).connect(bell).connect(thin).connect(loud).connect(out)

  // The lips find the pitch a short time after the note starts.
  reed.detune.setValueAtTime(cents - 60, at)
  reed.detune.linearRampToValueAtTime(cents + 8, at + 0.035)
  reed.detune.linearRampToValueAtTime(cents, at + 0.08)

  const open = f => Math.min(9000, hertz * 1.2 + f * 3000 * call.bright)
  tone.frequency.setValueAtTime(open(0), at)
  tone.frequency.linearRampToValueAtTime(open(1.15), at + 0.04)
  tone.frequency.linearRampToValueAtTime(open(0.7), calm)
  loud.gain.setValueAtTime(0, at)
  loud.gain.linearRampToValueAtTime(level, at + 0.028)
  loud.gain.linearRampToValueAtTime(level * 0.75, calm)

  if (isLast) {
    tone.frequency.linearRampToValueAtTime(open(0.8 * call.swell), end)
    loud.gain.linearRampToValueAtTime(level * 0.8 * call.swell, end)
    const shake = new OscillatorNode(audio, { frequency: rate })
    const depth = new GainNode(audio, { gain: 0 })
    depth.gain.setValueAtTime(0, at + 0.25)
    depth.gain.linearRampToValueAtTime(call.wobble ?? 14, at + 0.7)
    shake.connect(depth).connect(reed.detune)
    shake.start(at)
    shake.stop(stop)
    if (call.fall) {
      reed.detune.setValueAtTime(cents, end - 0.45)
      reed.detune.linearRampToValueAtTime(cents + call.fall, end + 0.1)
    }
    if (call.slide) {
      reed.frequency.setValueAtTime(hertz, at + 0.22)
      reed.frequency.exponentialRampToValueAtTime(hertz * call.slide, at + 0.75)
    }
  }
  tone.frequency.setTargetAtTime(open(0), end, 0.03)
  loud.gain.setTargetAtTime(0, end, 0.02)
  reed.start(at)
  reed.stop(stop)
}

// A large stone room: the direct sound and an echo of noise that becomes quiet.
function hall(audio) {
  const rate = audio.sampleRate, echo = new AudioBuffer({ length: 1.6 * rate, numberOfChannels: 2, sampleRate: rate })
  for (let side = 0; side < 2; side++) {
    const wave = echo.getChannelData(side)
    let soft = 0
    for (let i = 0; i < wave.length; i++) {
      soft += 0.35 * (Math.random() * 2 - 1 - soft)
      wave[i] = i < 0.012 * rate ? 0 : soft * Math.exp(-4.2 * i / rate)
    }
  }
  const input = new GainNode(audio), room = new ConvolverNode(audio, { buffer: echo }), wet = new GainNode(audio, { gain: 0.25 })
  input.connect(audio.destination)
  input.connect(room).connect(wet).connect(audio.destination)
  return input
}
