import { useEffect, useRef, type RefObject } from 'react'
import { reduced } from './motion.ts'

const vertex = `attribute vec2 p; varying vec2 uv;
void main() { uv = vec2(p.x + 1., 1. - p.y) / 2.; gl_Position = vec4(p, 0., 1.); }`

// Room round hanging clothes to move into, as a part of their size.
const room = .15

// Every pixel looks a little to one side for its colour.
// On a drawing, the mask says how far it may move.
// Hanging clothes need no mask: they are held at the top and get looser towards the hem.
// A gust crosses the rail, so neighbours move one after another, and light shifts over the folds.
const fragment = `precision highp float;
varying vec2 uv; uniform sampler2D image, mask; uniform float time, aspect, loose, along;
void main() {
  if (loose > 0.) {
    vec2 at = (uv - .5) * ${1 + 2 * room} + .5;
    float down = smoothstep(.04, 1.1, at.y);
    float t = time - along * 1.4;
    float gust = .3 + .7 * smoothstep(-.5, 1., .65 * sin(t * .6) + .35 * sin(t * .37 + 1.));
    float fold = at.x * 8. + at.y * 5. - t * 2.2;
    float give = loose * gust * down;
    vec2 pull = vec2(.05 * sin(t * 1.25 - at.y * 1.5) + .025 + .011 * sin(fold), .014 * sin(at.x * 5. - t * 1.6));
    vec2 from = at + give * pull;
    vec2 inside = step(vec2(0.), from) * step(from, vec2(1.));
    vec4 cloth = texture2D(image, from) * inside.x * inside.y;
    gl_FragColor = vec4(min(cloth.rgb * (1. + .16 * give * cos(fold)), cloth.a), cloth.a);
    return;
  }
  float push = texture2D(mask, uv).r * .0125;
  float x = uv.x * aspect;
  float gust = .6 + .4 * sin(time * .55 + x * 2.6);
  float ripple = time * 1.7 + x * 11. + uv.y * 7.;
  vec2 bend = vec2(sin(ripple) + .35 * sin(ripple * 1.7 + 1.3), .6 * sin(ripple * .8 + 2.));
  gl_FragColor = texture2D(image, uv + push * gust * bend * vec2(1. / aspect, 1.));
}`

function shrink(image: HTMLImageElement) {
  const small = document.createElement('canvas')
  const scale = Math.min(1, image.offsetHeight * Math.min(devicePixelRatio, 2) / image.naturalHeight)
  small.width = Math.round(image.naturalWidth * scale)
  small.height = Math.round(image.naturalHeight * scale)
  const context = small.getContext('2d')!
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, small.width, small.height)
  return small
}

type Painter = ReturnType<typeof createPainter>
let painter: Painter | undefined | null

// Browsers allow only a few WebGL contexts, so every drawing shares this one.
function createPainter() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true })
  if (!gl) return null
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(program, 0, 'p')
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const where = { time: at('time'), aspect: at('aspect'), loose: at('loose'), along: at('along') }
  gl.uniform1i(at('mask'), 1)

  function load(image: HTMLImageElement | HTMLCanvasElement) {
    const texture = gl!.createTexture()
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, texture)
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, image)
    for (const side of [gl!.TEXTURE_WRAP_S, gl!.TEXTURE_WRAP_T]) gl!.texParameteri(gl!.TEXTURE_2D, side, gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR)
    return texture
  }

  function draw(image: WebGLTexture, mask: WebGLTexture, time: number, target: CanvasRenderingContext2D, loose: number, along: number) {
    if (gl!.isContextLost()) return false
    const { width, height } = target.canvas
    if (canvas.width < width) canvas.width = width
    if (canvas.height < height) canvas.height = height
    gl!.viewport(0, 0, width, height)
    gl!.activeTexture(gl!.TEXTURE1)
    gl!.bindTexture(gl!.TEXTURE_2D, mask)
    gl!.activeTexture(gl!.TEXTURE0)
    gl!.bindTexture(gl!.TEXTURE_2D, image)
    gl!.uniform1f(where.time, time)
    gl!.uniform1f(where.aspect, width / height)
    gl!.uniform1f(where.loose, loose)
    gl!.uniform1f(where.along, along)
    gl!.clear(gl!.COLOR_BUFFER_BIT)
    gl!.drawArrays(gl!.TRIANGLES, 0, 3)
    target.clearRect(0, 0, width, height)
    target.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height)
    return true
  }

  return { load, draw, unload: (texture: WebGLTexture) => gl.deleteTexture(texture) }
}

type Props = {
  image: RefObject<HTMLImageElement | null>
  active?: boolean
  /** For hanging clothes: how easily they move, about 1 for a T-shirt. Leave it out for our drawings. */
  loose?: number
}

// A light wind over one of our drawings or a hanging item. Never use it on a photo of a person. Place it next to the <img>, inside a positioned parent.
// The plain picture stays when motion is reduced, WebGL is missing or the drawing has no mask (see scripts/wind.ts).
export function Breeze({ image, active = true, loose = 0 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const img = image.current
    const canvas = ref.current
    if (!img || !canvas || !active || reduced() || !window.IntersectionObserver) return
    const target = canvas.getContext('2d')!
    let visible = false
    let frame = 0
    let last = 0
    let texture: WebGLTexture | undefined
    let mask: WebGLTexture | undefined
    let wanted = ''
    let along = 0

    function place() {
      const { objectFit, objectPosition, transform } = getComputedStyle(img!)
      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = img!
      const [x, y] = loose ? [offsetWidth * room, offsetHeight * room] : [0, 0]
      along = img!.getBoundingClientRect().left / 200
      Object.assign(canvas!.style, {
        left: offsetLeft - x + 'px', top: offsetTop - y + 'px',
        width: offsetWidth + 2 * x + 'px', height: offsetHeight + 2 * y + 'px', objectFit, objectPosition, transform,
      })
    }

    function clear() {
      cancelAnimationFrame(frame)
      for (const used of [texture, mask]) if (used) painter?.unload(used)
      texture = mask = undefined
      wanted = ''
      img!.style.opacity = ''
      canvas!.style.visibility = 'hidden'
    }

    async function start() {
      cancelAnimationFrame(frame)
      if (!visible || !img!.complete || !img!.naturalWidth) return
      if (!texture) {
        const source = img!.currentSrc
        if (wanted === source) return
        wanted = source
        const map = new Image()
        if (!loose) {
          map.src = source.replace(/([^/]+)$/, 'wind/$1')
          await map.decode().catch(() => {})
          if (wanted !== source || !map.naturalWidth) return
        }
        if (painter === undefined) painter = createPainter()
        if (!painter) return
        // A closet can show many items at once, so paint them no larger than they appear.
        const picture = loose ? shrink(img!) : img!
        texture = painter.load(picture)
        mask = loose ? texture : painter.load(map)
        const scale = 1 + (loose && 2 * room)
        canvas!.width = Math.round((loose ? picture.width : img!.naturalWidth) * scale)
        canvas!.height = Math.round((loose ? picture.height : img!.naturalHeight) * scale)
        place()
        if (!visible) return
      }
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(tick)
    }

    function tick(now: number) {
      frame = requestAnimationFrame(tick)
      // Thirty frames a second is plenty for a slow breeze and kinder to phone batteries.
      if (now - last < 30) return
      last = now
      if (!painter!.draw(texture!, mask!, now / 1000, target, loose, along)) {
        painter = null
        return clear()
      }
      if (!img!.style.opacity) {
        img!.style.opacity = '0'
        canvas!.style.visibility = 'inherit'
      }
    }

    function reload() {
      clear()
      void start()
    }

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry!.isIntersecting
      void start()
    })
    const sized = new ResizeObserver(place)
    seen.observe(img)
    sized.observe(img)
    if (img.offsetParent) sized.observe(img.offsetParent)
    img.addEventListener('load', reload)
    return () => {
      seen.disconnect()
      sized.disconnect()
      img.removeEventListener('load', reload)
      clear()
    }
  }, [image, active, loose])

  return <canvas ref={ref} className="sw-breeze" aria-hidden="true" width="1" height="1" />
}
