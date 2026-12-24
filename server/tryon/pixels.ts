export const clamp = (value: number) => Math.min(1, Math.max(0, value))

// Four-connected foreground. The queue holds only pixel indices, even for a full-frame mask.
export function* regions(mask: Uint8Array, width: number) {
  const seen = new Uint8Array(mask.length)
  const queue = new Uint32Array(mask.length)
  let size = 0
  function visit(i: number) {
    if (!seen[i] && mask[i]! >= 128) {
      seen[i] = 1
      queue[size++] = i
    }
  }
  for (let start = 0; start < mask.length; start++) {
    if (seen[start] || mask[start]! < 128) continue
    size = 0
    visit(start)
    for (let n = 0; n < size; n++) {
      const i = queue[n]!, x = i % width
      if (x) visit(i - 1)
      if (x < width - 1) visit(i + 1)
      if (i >= width) visit(i - width)
      if (i + width < mask.length) visit(i + width)
    }
    yield queue.slice(0, size)
  }
}

export function largestArea(mask: Uint8Array, width: number) {
  let largest = new Uint32Array(0)
  for (const area of regions(mask, width)) {
    if (area.length > largest.length) largest = area
  }
  const out = Buffer.alloc(mask.length)
  for (const i of largest) out[i] = 255
  return out
}

function meanPass(from: Float32Array, to: Float32Array, radius: number,
                  lines: number, length: number, step: number, stride: number) {
  for (let line = 0; line < lines; line++) {
    const start = line * stride
    let sum = 0, n = 0
    for (let i = 0; i < Math.min(radius, length); i++) {
      sum += from[start + i * step]!
      n++
    }
    for (let i = 0; i < length; i++) {
      if (i + radius < length) {
        sum += from[start + (i + radius) * step]!
        n++
      }
      if (i > radius) {
        sum -= from[start + (i - radius - 1) * step]!
        n--
      }
      to[start + i * step] = sum / n
    }
  }
}

// In-place square mean. One scratch plane serves all six means in the guided filter.
export function box(data: Float32Array, width: number, radius: number, scratch = new Float32Array(data.length)) {
  const height = data.length / width
  meanPass(data, scratch, radius, height, width, 1, width)
  meanPass(scratch, data, radius, width, height, width, 1)
}

export function snapToEdges(mask: Buffer, rgb: Buffer, width: number) {
  const radius = 9, eps = 0.0004
  const intensity = new Float32Array(mask.length)
  const mean = new Float32Array(mask.length)
  const coverage = new Float32Array(mask.length)
  const a = new Float32Array(mask.length), b = new Float32Array(mask.length)
  const scratch = new Float32Array(mask.length)
  for (let i = 0; i < mask.length; i++) {
    intensity[i] = (0.3 * rgb[3 * i]! + 0.59 * rgb[3 * i + 1]! + 0.11 * rgb[3 * i + 2]!) / 255
    mean[i] = intensity[i]!
    coverage[i] = mask[i]! / 255
    a[i] = mean[i]! * coverage[i]!
    b[i] = mean[i]! * mean[i]!
  }
  for (const plane of [mean, coverage, a, b]) box(plane, width, radius, scratch)
  // Reuse the product planes for the slope and intercept. Keep each Float32 rounding step.
  for (let i = 0; i < mask.length; i++) {
    const m = mean[i]!, p = coverage[i]!
    a[i] = (a[i]! - m * p) / (b[i]! - m * m + eps)
    b[i] = p - a[i]! * m
  }
  box(a, width, radius, scratch)
  box(b, width, radius, scratch)
  const result = Buffer.alloc(mask.length)
  for (let i = 0; i < mask.length; i++) {
    result[i] = Math.fround(255 * clamp(a[i]! * intensity[i]! + b[i]!))
  }
  return result
}
