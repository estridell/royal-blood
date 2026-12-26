// Draws the pieces if the browser has no WebGL 2. It has the same functions as ink.js, but there are no pools of blood.
import { STRIDE, STROKE } from './ui/abi.js'
import { decodeHalf } from './ui/render.js'

const ROUND = 1, SOLID = 2, PITCH = 1.5

export function plainRenderer(canvas, width, readImage) {
  const ctx = canvas.getContext('2d')
  let lines = image([]), images = new Map()

  // An image has one path for each color, and one path for its shape.
  function image(data) {
    const it = { colors: new Map(), shape: new Path2D() }
    for (let i = 0; i < data.length; i += 10) {
      const [ax, ay, bx, by, half, r, g, b, a, kind] = data.subarray(i, i + 10)
      const color = `color(srgb-linear ${r} ${g} ${b} / ${a})`
      if (!it.colors.has(color)) it.colors.set(color, new Path2D())
      if (kind === ROUND) it.colors.get(color).arc(bx, by, half, 0, 2 * Math.PI)
      else it.colors.get(color).rect(ax, ay - half, bx - ax, half * 2)
      it.colors.get(color).closePath()
      if (kind === SOLID) it.shape.rect((ax + bx - PITCH) / 2, ay - PITCH / 2, PITCH, PITCH)
    }
    return it
  }

  function paint({ colors, shape }, x, y) {
    const scale = canvas.width / width
    ctx.setTransform(scale, 0, 0, scale, x * scale, y * scale)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fill(shape)
    ctx.globalCompositeOperation = 'source-over'
    for (const [color, path] of colors) {
      ctx.fillStyle = color
      ctx.fill(path)
    }
  }

  function setStrokes({ strokes, strokeCount }) {
    const data = new DataView(strokes.buffer, strokes.byteOffset), size = STRIDE.stroke
    lines = image(Float32Array.from({ length: strokeCount * 10 }, (_, i) => {
      const at = Math.floor(i / 10) * size, k = i % 10
      if (k < 2) return data.getFloat32(at + STROKE.ctrl + k * 4, true)
      if (k < 5) return data.getFloat32(at + STROKE.endW + (k - 2) * 4, true)
      return k < 9 ? decodeHalf(data.getUint16(at + STROKE.ink + (k - 5) * 2, true)) : 0
    }))
  }

  function draw(blood, list) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    paint(lines, 0, 0)
    images = new Map(list.map(([rev], index) => [rev, images.get(rev) ?? image(readImage(index))]))
    for (const [rev, x, y] of list) paint(images.get(rev), x, y)
  }

  return { setStrokes, draw }
}
