import { describe, expect, it } from 'vitest'
import {
  calculateImageLayout,
  clampCrop,
  imageMaskToSvg,
  normalizeImageFilters,
  resolveImageMask,
  serializeImageFilters,
} from './image-utils'

describe('clampCrop', () => {
  it('returns a full-image crop by default', () => {
    expect(clampCrop(undefined)).toEqual({ x: 0, y: 0, width: 1, height: 1 })
  })

  it('keeps the crop inside normalized source bounds', () => {
    expect(clampCrop({ x: 0.9, y: -0.4, width: 0.4, height: 2 })).toEqual({
      x: 0.6,
      y: 0,
      width: 0.4,
      height: 1,
    })
  })

  it('recovers from non-finite values and enforces a minimum size', () => {
    expect(
      clampCrop({ x: Number.NaN, y: Infinity, width: -2, height: 0 }, 0.1),
    ).toEqual({ x: 0, y: 0, width: 0.1, height: 0.1 })
  })
})

describe('calculateImageLayout', () => {
  const source = { width: 400, height: 200 }
  const frame = { x: 10, y: 20, width: 100, height: 100 }

  it('fits the entire image and centers letterboxing', () => {
    expect(calculateImageLayout(source, frame, 'fit')).toEqual({
      mode: 'fit',
      sourceRect: { x: 0, y: 0, width: 400, height: 200 },
      destinationRect: { x: 10, y: 45, width: 100, height: 50 },
      clipRect: frame,
    })
  })

  it('fills the frame by cropping the source around its center', () => {
    expect(calculateImageLayout(source, frame, 'fill')).toEqual({
      mode: 'fill',
      sourceRect: { x: 100, y: 0, width: 200, height: 200 },
      destinationRect: frame,
      clipRect: frame,
    })
  })

  it('stretches a user crop across the frame', () => {
    expect(
      calculateImageLayout(source, frame, 'stretch', {
        x: 0.25,
        y: 0.1,
        width: 0.5,
        height: 0.8,
      }),
    ).toEqual({
      mode: 'stretch',
      sourceRect: { x: 100, y: 20, width: 200, height: 160 },
      destinationRect: frame,
      clipRect: frame,
    })
  })

  it('keeps original pixel dimensions centered in the frame', () => {
    expect(
      calculateImageLayout(
        { width: 40, height: 20 },
        { x: 100, y: 50, width: 100, height: 80 },
        'original',
      ).destinationRect,
    ).toEqual({ x: 130, y: 80, width: 40, height: 20 })
  })

  it('rejects invalid source or frame dimensions', () => {
    expect(() =>
      calculateImageLayout({ width: 0, height: 20 }, frame, 'fit'),
    ).toThrow(RangeError)
    expect(() =>
      calculateImageLayout(source, { ...frame, height: Number.NaN }, 'fill'),
    ).toThrow(RangeError)
  })
})

describe('image masks', () => {
  const frame = { x: 10, y: 20, width: 160, height: 100 }

  it('resolves a centered circle constrained by the frame', () => {
    const mask = resolveImageMask({ type: 'circle', radius: 999 }, frame)
    expect(mask).toEqual({
      type: 'circle',
      centerX: 90,
      centerY: 70,
      radius: 50,
    })
    expect(imageMaskToSvg(mask)).toEqual({
      element: 'circle',
      attributes: { cx: 90, cy: 70, r: 50 },
    })
  })

  it('clamps rectangular masks and their corner radius', () => {
    const mask = resolveImageMask(
      { type: 'rect', x: 140, y: 30, width: 80, height: 60, radius: 50 },
      frame,
    )
    expect(mask).toEqual({
      type: 'rect',
      x: 140,
      y: 30,
      width: 30,
      height: 60,
      radius: 15,
    })
    expect(imageMaskToSvg(mask)).toEqual({
      element: 'rect',
      attributes: {
        x: 140,
        y: 30,
        width: 30,
        height: 60,
        rx: 15,
        ry: 15,
      },
    })
  })
})

describe('visual image filters', () => {
  it('normalizes unsafe and out-of-range filter values', () => {
    expect(
      normalizeImageFilters({
        brightness: 8,
        contrast: -1,
        saturation: Number.NaN,
        grayscale: 2,
        sepia: -2,
        hueRotate: -30,
        blur: 120,
        opacity: 2,
      }),
    ).toEqual({
      brightness: 4,
      contrast: 0,
      saturation: 1,
      grayscale: 1,
      sepia: 0,
      hueRotate: 330,
      blur: 100,
      opacity: 1,
    })
  })

  it('serializes deterministic CSS and SVG representations', () => {
    const result = serializeImageFilters({
      brightness: 1.2,
      contrast: 0.8,
      saturation: 1.5,
      grayscale: 0.25,
      sepia: 0.4,
      hueRotate: 45,
      blur: 3,
      opacity: 0.7,
    })

    expect(result.cssFilter).toBe(
      'brightness(1.2) contrast(0.8) saturate(1.5) grayscale(0.25) sepia(0.4) hue-rotate(45deg) blur(3px) opacity(0.7)',
    )
    expect(result.svgPrimitives).toContain('<feGaussianBlur stdDeviation="3"/>')
    expect(result.svgPrimitives).toContain('<feColorMatrix type="hueRotate" values="45"/>')
    expect(result.svgPrimitives).toContain('<feFuncA type="linear" slope="0.7"/>')
    expect(JSON.parse(JSON.stringify(result.values))).toEqual(result.values)
  })
})
