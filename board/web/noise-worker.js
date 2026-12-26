// Makes sounds in a different thread. Thus, the movement on the screen does not stop. Refer to sound.js.
import * as noise from './noise.js'

onmessage = ({ data: { name, rate } }) => {
  const wave = noise[name](rate)
  postMessage({ name, wave }, [wave.buffer])
}
