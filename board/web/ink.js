// Draws the blood, the strokes and the pieces with the graphics card. The canvas renderer in `ui.web` does not draw
// strokes.
import { STRIDE, STROKE } from './ui/abi.js'
import { plainRenderer } from './plain.js'

// The position of the first square. Refer to `MARGIN` and `STRIP` in window.blood.
const BOARD = [24, 34], SQUARE = 60, CELL = [1, 0.5]
// The types of lines, and the distance between two dots of a piece. Refer to pieces.blood.
const ROUND = 1, SOLID = 2, PITCH = 1.5

const HEAD = '#version 300 es\nprecision highp float;\n'

// A stroke is a rectangle from `a` to `b`. The edge of each rectangle is exact, also between two pixels.
const STROKES = [`${HEAD}
uniform vec2 size, shift;
uniform float scale;
uniform bool isMask;
layout(location = 0) in vec2 a;
layout(location = 1) in vec2 b;
layout(location = 2) in float breadth;
layout(location = 3) in vec4 ink;
layout(location = 4) in float kind;
out vec2 at;
flat out vec2 box;
flat out vec4 color;
flat out float isRound;
void main() {
  vec2 way = b - a;
  float far = length(way);
  way = far > 0.0 ? way / far : vec2(1, 0);
  isRound = kind == ${ROUND}.0 ? 1.0 : 0.0;
  box = vec2(far * 0.5 + breadth * isRound, breadth) * scale;
  // The mask of a piece has no gaps between the dots.
  if (isMask) box = kind == ${SOLID}.0 ? vec2(${PITCH / 2} * scale + 0.4) : vec2(-1);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  at = corner * (box + 1.0);
  vec2 point = shift + (a + b) * 0.5 + (way * at.x + vec2(-way.y, way.x) * at.y) / scale;
  gl_Position = vec4(point / size * vec2(2, -2) + vec2(-1, 1), 0, 1);
  vec3 light = ink.a > 0.0 ? ink.rgb / ink.a : vec3(0);
  color = vec4(mix(light * 12.92, 1.055 * pow(light, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, light)) * ink.a, ink.a);
}`, `${HEAD}
in vec2 at;
flat in vec2 box;
flat in vec4 color;
flat in float isRound;
out vec4 pixel;
void main() {
  vec2 inside = clamp(min(at + 0.5, box) - max(at - 0.5, -box), 0.0, 1.0);
  float disc = clamp(box.y + 0.5 - length(vec2(max(abs(at.x) - box.x + box.y, 0.0), at.y)), 0.0, 1.0);
  pixel = color * (isRound > 0.0 ? disc : inside.x * inside.y);
}`]

// Each cell of a stain has the quantity of blood and the time at which it arrives. Refer to `Stain` in gore.blood.
const STAINS = [`${HEAD}
uniform vec2 size, origin, extent;
out vec2 at, cell;
void main() {
  cell = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  at = origin + cell * extent;
  gl_Position = vec4((at + vec2(${BOARD})) / size * vec2(2, -2) + vec2(-1, 1), 0, 1);
}`, `${HEAD}
uniform sampler2D stain;
uniform float ms, dry, left;
in vec2 at, cell;
out vec4 pixel;
vec3 rgb(int hex) { return vec3(hex >> 16, hex >> 8 & 255, hex & 255) / 255.0; }
void main() {
  vec2 blood = texture(stain, cell).rg;
  // There are seven colors, from the edge of the blood to its deepest part.
  float depth = (blood.r - 0.2) * 2.6, soft = max(fwidth(depth), 1e-4), next = floor(depth + 0.5);
  float level = clamp(next - 1.0 + clamp((depth - next) / soft + 0.5, 0.0, 1.0), 0.0, 6.0) / 6.0;
  ivec2 square = ivec2(at / ${SQUARE}.0);
  bool isLight = (square.x + square.y) % 2 == 0;
  vec3 fresh = isLight ? mix(rgb(0x74101f), rgb(0xae152e), level) : mix(rgb(0x560914), rgb(0x921026), level);
  vec3 old = isLight ? mix(rgb(0x3f0a13), rgb(0x561019), level) : mix(rgb(0x2c070d), rgb(0x400a13), level);
  float alpha = clamp(depth / soft + 0.5, 0.0, 1.0) * clamp((ms - blood.g) / 12.0, 0.0, 1.0) * left;
  pixel = vec4(mix(fresh, old, dry) * alpha, alpha);
}`]

// One line of an image has 10 numbers. Refer to `line` in pieces.blood.
const LINE = 10 * 4

// Draws the blood, the strokes and the pieces. `readStain` gives the cells of one splash, and `readImage` the lines
// of one image.
export function inkRenderer(canvas, width, height, readStain, readImage) {
  const gl = canvas.getContext('webgl2', { antialias: false })
  if (!gl) return plainRenderer(canvas, width, readImage)
  // If the graphics card stops, start the page again.
  canvas.addEventListener('webglcontextlost', () => location.reload())

  const strokes = program(gl, STROKES), stains = program(gl, STAINS), textures = new Map()
  const none = gl.createVertexArray()

  // Makes a list of rectangles. Each part of `layout` is the number of its values, their type and their position.
  function rectangles(stride, layout) {
    const it = { list: gl.createVertexArray(), buffer: gl.createBuffer(), count: 0 }
    gl.bindVertexArray(it.list)
    gl.bindBuffer(gl.ARRAY_BUFFER, it.buffer)
    for (const [i, [count, type, at]] of layout.entries()) {
      gl.vertexAttribPointer(i, count, type, false, stride, at)
      gl.enableVertexAttribArray(i)
      gl.vertexAttribDivisor(i, 1)
    }
    return it
  }
  function fill(it, data, count) {
    gl.bindBuffer(gl.ARRAY_BUFFER, it.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    it.count = count
  }
  function paint(it, x, y, isPiece) {
    gl.bindVertexArray(it.list)
    gl.uniform2f(strokes.shift, x, y)
    // A piece is solid. Thus, first remove all that is below it.
    if (isPiece) {
      gl.uniform1i(strokes.isMask, 1)
      gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, it.count)
      gl.uniform1i(strokes.isMask, 0)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, it.count)
  }
  const { FLOAT, HALF_FLOAT } = gl
  const lines = rectangles(STRIDE.stroke, [[2, FLOAT, STROKE.ctrl], [2, FLOAT, STROKE.endW], [1, FLOAT, STROKE.endW + 8], [4, HALF_FLOAT, STROKE.ink]])

  // The images on the screen. If an image is not necessary, a new image uses its memory again.
  const images = new Map(), unused = []
  function image(rev, index) {
    if (images.has(rev)) return images.get(rev)
    const it = unused.pop() ?? rectangles(LINE, [[2, FLOAT, 0], [2, FLOAT, 8], [1, FLOAT, 16], [4, FLOAT, 20], [1, FLOAT, 36]])
    const data = readImage(index)
    fill(it, data, data.byteLength / LINE)
    images.set(rev, it)
    return it
  }

  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  // Sends the blood of a new splash to the graphics card one time.
  function texture(id, index, columns, rows) {
    if (textures.has(id)) return textures.get(id)
    const it = gl.createTexture()
    textures.set(id, it)
    gl.bindTexture(gl.TEXTURE_2D, it)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, columns, rows, 0, gl.RG, gl.FLOAT, readStain(index, columns * rows * 2))
    for (const [name, value] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) {
      gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], gl[value])
    }
    return it
  }

  // The strokes of `ui.web`. They change rarely.
  function setStrokes({ strokes: data, strokeCount }) { fill(lines, data, strokeCount) }

  function draw(blood, list) {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)

    gl.useProgram(stains.id)
    gl.bindVertexArray(none)
    gl.uniform2f(stains.size, width, height)
    const ids = new Set()
    for (const [index, [id, left, top, columns, rows, ms, dry, rest]] of blood.entries()) {
      ids.add(id)
      gl.bindTexture(gl.TEXTURE_2D, texture(id, index, columns, rows))
      if (ms < 0) continue
      gl.uniform2f(stains.origin, left * CELL[0], top * CELL[1])
      gl.uniform2f(stains.extent, columns * CELL[0], rows * CELL[1])
      gl.uniform1f(stains.ms, ms)
      gl.uniform1f(stains.dry, dry)
      gl.uniform1f(stains.left, rest)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
    for (const [id, it] of textures) {
      if (ids.has(id)) continue
      gl.deleteTexture(it)
      textures.delete(id)
    }

    gl.useProgram(strokes.id)
    gl.uniform2f(strokes.size, width, height)
    gl.uniform1f(strokes.scale, canvas.width / width)
    paint(lines, 0, 0, false)

    const shown = new Set(list.map(([rev]) => rev))
    for (const [rev, it] of images) {
      if (shown.has(rev)) continue
      images.delete(rev)
      unused.push(it)
    }
    for (const [index, [rev, x, y]] of list.entries()) paint(image(rev, index), x, y, rev & 1n)
  }

  return { setStrokes, draw }
}

// Makes a program. The result has the location of each uniform.
function program(gl, sources) {
  const id = gl.createProgram()
  for (const [i, source] of sources.entries()) {
    const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(id, shader)
  }
  gl.linkProgram(id)
  if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(id) || 'The shader has an error.')
  const it = { id }
  for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(id, i)
    it[name] = gl.getUniformLocation(id, name)
  }
  return it
}
