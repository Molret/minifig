import { describe, expect, it } from 'vitest'
import {
  applyStrokeWidths,
  generateStrokeOutline,
  outlineToSvgPath,
  processStroke,
  sampleStroke,
  simplifyStroke,
  smoothStroke,
  type BrushPoint,
} from './brush'

describe('brush stroke processing', () => {
  it('samples long segments at a stable spacing and preserves endpoints', () => {
    const sampled = sampleStroke([{ x: 0, y: 0 }, { x: 10, y: 0 }], 2)
    expect(sampled.map((point) => point.x)).toEqual([0, 2, 4, 6, 8, 10])
    expect(sampled.every((point) => point.y === 0)).toBe(true)
  })

  it('interpolates time and pressure while sampling', () => {
    const sampled = sampleStroke(
      [
        { x: 0, y: 0, time: 0, pressure: 0.2 },
        { x: 10, y: 0, time: 100, pressure: 0.8 },
      ],
      5,
    )
    expect(sampled[1]).toMatchObject({ x: 5, time: 50, pressure: 0.5 })
  })

  it('smooths noise while preserving the first and last points', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 5, y: 8 },
      { x: 10, y: 0 },
    ]
    const smoothed = smoothStroke(points, 1)
    expect(smoothed[0]).toEqual(points[0])
    expect(smoothed[2]).toEqual(points[2])
    expect(smoothed[1].y).toBeLessThan(8)
    expect(smoothed[1].y).toBeGreaterThanOrEqual(0)
  })

  it('uses RDP to remove redundant points without flattening corners', () => {
    const points: BrushPoint[] = [
      { x: 0, y: 0 },
      { x: 2, y: 0.05 },
      { x: 4, y: -0.05 },
      { x: 6, y: 5 },
      { x: 8, y: 5 },
    ]
    const simplified = simplifyStroke(points, 0.2)
    expect(simplified.length).toBeLessThan(points.length)
    expect(simplified).toContainEqual({ x: 6, y: 5 })
    expect(simplified[0]).toEqual(points[0])
    expect(simplified[simplified.length - 1]).toEqual(points[points.length - 1])
  })

  it('makes higher pressure wider and clamps invalid pressure values', () => {
    const points = applyStrokeWidths(
      [
        { x: 0, y: 0, pressure: -1 },
        { x: 1, y: 0, pressure: 1 },
        { x: 2, y: 0, pressure: 3 },
      ],
      { size: 20, minSize: 4, pressureInfluence: 1, velocityInfluence: 0 },
    )
    expect(points[1].width).toBeGreaterThan(points[0].width)
    expect(points.every((point) => point.width >= 4 && point.width <= 20)).toBe(true)
  })

  it('simulates a thinner stroke for faster movement without pressure data', () => {
    const slow = applyStrokeWidths(
      [
        { x: 0, y: 0, time: 0 },
        { x: 2, y: 0, time: 20 },
      ],
      { size: 20, pressureInfluence: 0, velocityInfluence: 1 },
    )
    const fast = applyStrokeWidths(
      [
        { x: 0, y: 0, time: 0 },
        { x: 20, y: 0, time: 20 },
      ],
      { size: 20, pressureInfluence: 0, velocityInfluence: 1 },
    )
    expect(fast[1].width).toBeLessThan(slow[1].width)
  })

  it('creates a closed outline and SVG path for a regular stroke', () => {
    const weighted = applyStrokeWidths(
      [{ x: 0, y: 0 }, { x: 20, y: 0 }],
      { size: 10 },
    )
    const outline = generateStrokeOutline(weighted)
    const path = outlineToSvgPath(outline)
    expect(outline).toHaveLength(4)
    expect(path).toMatch(/^M /)
    expect(path).toMatch(/ Z$/)
    expect(path).not.toMatch(/NaN|Infinity/)
  })

  it('turns a single click into a circular dab', () => {
    const result = processStroke([{ x: 12, y: 8, pressure: 1 }], { size: 14 })
    expect(result.outline).toHaveLength(16)
    expect(result.path).toMatch(/^M /)
    expect(result.path).toMatch(/ Z$/)
  })

  it('returns the same geometry for brush paint and eraser masks', () => {
    const result = processStroke(
      [
        { x: 0, y: 0, time: 0 },
        { x: 10, y: 4, time: 16 },
        { x: 20, y: 0, time: 32 },
      ],
      { size: 12, smoothing: 0.6, simplify: 0.2 },
    )
    expect(result.eraserPath).toBe(result.path)
    expect(result.points.length).toBeGreaterThan(1)
    expect(result.path).not.toMatch(/NaN|Infinity/)
  })

  it('handles empty, duplicate and invalid input safely', () => {
    expect(processStroke([])).toEqual({
      points: [],
      outline: [],
      path: '',
      eraserPath: '',
    })
    const result = processStroke([
      { x: Number.NaN, y: 1 },
      { x: 2, y: 2 },
      { x: 2, y: 2 },
    ])
    expect(result.points).toHaveLength(1)
    expect(result.path).not.toMatch(/NaN|Infinity/)
  })
})
