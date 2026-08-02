export type BrushPoint = {
  x: number
  y: number
  time?: number
  pressure?: number
}

export type StrokePoint = BrushPoint & {
  width: number
}

export type BrushOptions = {
  size?: number
  minSize?: number
  spacing?: number
  smoothing?: number
  simplify?: number
  velocityInfluence?: number
  pressureInfluence?: number
  simulatedPressure?: number
}

export type ProcessedStroke = {
  points: StrokePoint[]
  outline: BrushPoint[]
  path: string
  eraserPath: string
}

const EPSILON = 1e-6

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const distance = (a: BrushPoint, b: BrushPoint) =>
  Math.hypot(b.x - a.x, b.y - a.y)

const interpolate = (a: BrushPoint, b: BrushPoint, t: number): BrushPoint => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  time:
    a.time === undefined && b.time === undefined
      ? undefined
      : (a.time ?? b.time ?? 0) + ((b.time ?? a.time ?? 0) - (a.time ?? b.time ?? 0)) * t,
  pressure:
    a.pressure === undefined && b.pressure === undefined
      ? undefined
      : (a.pressure ?? b.pressure ?? 0.5) +
        ((b.pressure ?? a.pressure ?? 0.5) - (a.pressure ?? b.pressure ?? 0.5)) * t,
})

const cleanPoints = (points: BrushPoint[]): BrushPoint[] =>
  points
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    .map<BrushPoint>((point) => ({
      ...point,
      pressure:
        point.pressure === undefined ? undefined : clamp(point.pressure, 0, 1),
    }))
    .filter(
      (point, index, source) =>
        index === 0 ||
        distance(point, source[index - 1]) > EPSILON ||
        point.pressure !== source[index - 1].pressure,
    )

export function sampleStroke(points: BrushPoint[], spacing = 2): BrushPoint[] {
  const source = cleanPoints(points)
  if (source.length < 2 || spacing <= EPSILON) return source

  const result = [source[0]]
  let carried = 0
  let segmentStart = source[0]

  for (let index = 1; index < source.length; index += 1) {
    const segmentEnd = source[index]
    let segmentLength = distance(segmentStart, segmentEnd)

    while (carried + segmentLength >= spacing && segmentLength > EPSILON) {
      const t = (spacing - carried) / segmentLength
      const sampled = interpolate(segmentStart, segmentEnd, t)
      result.push(sampled)
      segmentStart = sampled
      segmentLength = distance(segmentStart, segmentEnd)
      carried = 0
    }

    carried += segmentLength
    segmentStart = segmentEnd
  }

  const last = source[source.length - 1]
  if (distance(result[result.length - 1], last) > EPSILON) result.push(last)
  return result
}

export function smoothStroke(points: BrushPoint[], amount = 0.5): BrushPoint[] {
  const source = cleanPoints(points)
  if (source.length < 3 || amount <= 0) return source

  const strength = clamp(amount, 0, 1)
  const passes = Math.max(1, Math.round(strength * 4))
  let result = source

  for (let pass = 0; pass < passes; pass += 1) {
    result = result.map((point, index, current) => {
      if (index === 0 || index === current.length - 1) return point
      const previous = current[index - 1]
      const next = current[index + 1]
      const average = interpolate(previous, next, 0.5)
      return {
        ...point,
        x: point.x + (average.x - point.x) * strength * 0.5,
        y: point.y + (average.y - point.y) * strength * 0.5,
        pressure:
          point.pressure === undefined
            ? average.pressure
            : point.pressure +
              ((average.pressure ?? point.pressure) - point.pressure) *
                strength *
                0.25,
      }
    })
  }

  return result
}

const distanceToSegmentSquared = (
  point: BrushPoint,
  start: BrushPoint,
  end: BrushPoint,
) => {
  const dx = end.x - start.x
  const dy = end.y - start.y
  if (Math.abs(dx) < EPSILON && Math.abs(dy) < EPSILON) {
    return (point.x - start.x) ** 2 + (point.y - start.y) ** 2
  }
  const t = clamp(
    ((point.x - start.x) * dx + (point.y - start.y) * dy) /
      (dx * dx + dy * dy),
    0,
    1,
  )
  return (point.x - (start.x + t * dx)) ** 2 + (point.y - (start.y + t * dy)) ** 2
}

export function simplifyStroke(points: BrushPoint[], tolerance = 1): BrushPoint[] {
  const source = cleanPoints(points)
  if (source.length < 3 || tolerance <= 0) return source

  const keep = new Uint8Array(source.length)
  keep[0] = 1
  keep[source.length - 1] = 1
  const stack: Array<[number, number]> = [[0, source.length - 1]]
  const threshold = tolerance * tolerance

  while (stack.length) {
    const [start, end] = stack.pop()!
    let furthest = -1
    let maximum = threshold
    for (let index = start + 1; index < end; index += 1) {
      const candidate = distanceToSegmentSquared(
        source[index],
        source[start],
        source[end],
      )
      if (candidate > maximum) {
        maximum = candidate
        furthest = index
      }
    }
    if (furthest >= 0) {
      keep[furthest] = 1
      stack.push([start, furthest], [furthest, end])
    }
  }

  return source.filter((_, index) => keep[index])
}

export function applyStrokeWidths(
  points: BrushPoint[],
  options: BrushOptions = {},
): StrokePoint[] {
  const source = cleanPoints(points)
  const size = Math.max(EPSILON, options.size ?? 16)
  const minSize = clamp(options.minSize ?? size * 0.25, EPSILON, size)
  const velocityInfluence = clamp(options.velocityInfluence ?? 0.65, 0, 1)
  const pressureInfluence = clamp(options.pressureInfluence ?? 0.8, 0, 1)
  const fallbackPressure = clamp(options.simulatedPressure ?? 0.6, 0, 1)
  let filteredPressure = source[0]?.pressure ?? fallbackPressure

  return source.map((point, index) => {
    const previous = source[Math.max(0, index - 1)]
    const elapsed = Math.max(1, (point.time ?? index * 16) - (previous.time ?? Math.max(0, index - 1) * 16))
    const velocity = index === 0 ? 0 : distance(previous, point) / elapsed
    const velocityPressure = 1 / (1 + velocity * 7)
    const suppliedPressure = point.pressure ?? fallbackPressure
    const targetPressure =
      suppliedPressure * pressureInfluence +
      velocityPressure * velocityInfluence * (1 - pressureInfluence)
    filteredPressure += (targetPressure - filteredPressure) * 0.45
    const width = minSize + (size - minSize) * clamp(filteredPressure, 0, 1)
    return { ...point, width }
  })
}

const unitNormal = (points: StrokePoint[], index: number) => {
  const previous = points[Math.max(0, index - 1)]
  const next = points[Math.min(points.length - 1, index + 1)]
  const dx = next.x - previous.x
  const dy = next.y - previous.y
  const length = Math.hypot(dx, dy) || 1
  return { x: -dy / length, y: dx / length }
}

export function generateStrokeOutline(points: StrokePoint[]): BrushPoint[] {
  if (!points.length) return []
  if (points.length === 1) {
    const radius = points[0].width / 2
    return Array.from({ length: 16 }, (_, index) => {
      const angle = (index / 16) * Math.PI * 2
      return {
        x: points[0].x + Math.cos(angle) * radius,
        y: points[0].y + Math.sin(angle) * radius,
      }
    })
  }

  const left: BrushPoint[] = []
  const right: BrushPoint[] = []
  points.forEach((point, index) => {
    const normal = unitNormal(points, index)
    const radius = point.width / 2
    left.push({ x: point.x + normal.x * radius, y: point.y + normal.y * radius })
    right.push({ x: point.x - normal.x * radius, y: point.y - normal.y * radius })
  })
  return [...left, ...right.reverse()]
}

const number = (value: number) =>
  Number(value.toFixed(3)).toString()

export function outlineToSvgPath(outline: BrushPoint[]): string {
  if (!outline.length) return ''
  if (outline.length === 1) {
    return `M ${number(outline[0].x)} ${number(outline[0].y)} Z`
  }

  let path = `M ${number(outline[0].x)} ${number(outline[0].y)}`
  for (let index = 1; index < outline.length; index += 1) {
    const point = outline[index]
    const next = outline[(index + 1) % outline.length]
    path += ` Q ${number(point.x)} ${number(point.y)} ${number((point.x + next.x) / 2)} ${number((point.y + next.y) / 2)}`
  }
  return `${path} Z`
}

export function processStroke(
  input: BrushPoint[],
  options: BrushOptions = {},
): ProcessedStroke {
  const sampled = sampleStroke(input, options.spacing ?? 2)
  const smoothed = smoothStroke(sampled, options.smoothing ?? 0.45)
  const simplified = simplifyStroke(smoothed, options.simplify ?? 0.35)
  const points = applyStrokeWidths(simplified, options)
  const outline = generateStrokeOutline(points)
  const path = outlineToSvgPath(outline)
  return { points, outline, path, eraserPath: path }
}
