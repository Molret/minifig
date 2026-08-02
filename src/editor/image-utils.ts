/**
 * Pure image layout helpers for the Minifig editor.
 *
 * Crop rectangles are normalized to the source image (0..1), while layout
 * rectangles use SVG user-space units. Keeping both coordinate spaces explicit
 * makes the API portable across React, SVG serialization and canvas export.
 */

export type ImageFitMode = 'fit' | 'fill' | 'stretch' | 'original'

export type Size = {
  width: number
  height: number
}

export type Rect = Size & {
  x: number
  y: number
}

export type NormalizedCrop = Rect

export type ImageLayout = {
  mode: ImageFitMode
  sourceRect: Rect
  destinationRect: Rect
  clipRect: Rect
}

export type RectImageMask = {
  type: 'rect'
  x?: number
  y?: number
  width?: number
  height?: number
  radius?: number
}

export type CircleImageMask = {
  type: 'circle'
  centerX?: number
  centerY?: number
  radius?: number
}

export type ImageMask = RectImageMask | CircleImageMask

export type ResolvedImageMask =
  | ({ type: 'rect' } & Rect & { radius: number })
  | {
      type: 'circle'
      centerX: number
      centerY: number
      radius: number
    }

export type ImageVisualFilters = {
  brightness?: number
  contrast?: number
  saturation?: number
  grayscale?: number
  sepia?: number
  hueRotate?: number
  blur?: number
  opacity?: number
}

export type SerializedImageFilters = {
  /** Directly usable as React's `style={{ filter: cssFilter }}`. */
  cssFilter: string
  /** Normalized filter values suitable for document persistence. */
  values: Required<ImageVisualFilters>
  /** SVG filter primitives without an enclosing `<filter>` element. */
  svgPrimitives: string
}

const DEFAULT_CROP: NormalizedCrop = { x: 0, y: 0, width: 1, height: 1 }
const MIN_CROP_SIZE = 0.001

export const DEFAULT_IMAGE_FILTERS: Required<ImageVisualFilters> = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  grayscale: 0,
  sepia: 0,
  hueRotate: 0,
  blur: 0,
  opacity: 1,
}

const finiteOr = (value: number | undefined, fallback: number) =>
  Number.isFinite(value) ? (value as number) : fallback

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value))

const assertPositiveSize = (size: Size, label: string) => {
  if (
    !Number.isFinite(size.width) ||
    !Number.isFinite(size.height) ||
    size.width <= 0 ||
    size.height <= 0
  ) {
    throw new RangeError(`${label} width and height must be finite and greater than zero`)
  }
}

/**
 * Constrains a normalized crop to the source image.
 *
 * Width and height are clamped before x/y, so a crop dragged beyond the
 * bottom-right edge keeps its requested size and moves back inside the image.
 */
export function clampCrop(
  crop: Partial<NormalizedCrop> | undefined,
  minimumSize = MIN_CROP_SIZE,
): NormalizedCrop {
  const safeMinimum = clamp(finiteOr(minimumSize, MIN_CROP_SIZE), Number.EPSILON, 1)
  const width = clamp(finiteOr(crop?.width, DEFAULT_CROP.width), safeMinimum, 1)
  const height = clamp(finiteOr(crop?.height, DEFAULT_CROP.height), safeMinimum, 1)
  const x = clamp(finiteOr(crop?.x, DEFAULT_CROP.x), 0, 1 - width)
  const y = clamp(finiteOr(crop?.y, DEFAULT_CROP.y), 0, 1 - height)

  return { x, y, width, height }
}

/**
 * Calculates source and destination rectangles for SVG `<image>` rendering.
 *
 * - `fit`: shows the complete crop, letterboxed inside the frame.
 * - `fill`: covers the frame and trims the crop symmetrically.
 * - `stretch`: maps the complete crop to the complete frame.
 * - `original`: keeps one source pixel equal to one SVG unit and centers it.
 */
export function calculateImageLayout(
  source: Size,
  frame: Rect,
  mode: ImageFitMode,
  crop?: Partial<NormalizedCrop>,
): ImageLayout {
  assertPositiveSize(source, 'Source')
  assertPositiveSize(frame, 'Frame')

  const safeCrop = clampCrop(crop)
  const croppedSource: Rect = {
    x: safeCrop.x * source.width,
    y: safeCrop.y * source.height,
    width: safeCrop.width * source.width,
    height: safeCrop.height * source.height,
  }

  const clipRect = { ...frame }

  if (mode === 'stretch') {
    return {
      mode,
      sourceRect: croppedSource,
      destinationRect: { ...frame },
      clipRect,
    }
  }

  if (mode === 'original') {
    return {
      mode,
      sourceRect: croppedSource,
      destinationRect: {
        x: frame.x + (frame.width - croppedSource.width) / 2,
        y: frame.y + (frame.height - croppedSource.height) / 2,
        width: croppedSource.width,
        height: croppedSource.height,
      },
      clipRect,
    }
  }

  const sourceAspect = croppedSource.width / croppedSource.height
  const frameAspect = frame.width / frame.height

  if (mode === 'fit') {
    const scale =
      sourceAspect > frameAspect
        ? frame.width / croppedSource.width
        : frame.height / croppedSource.height
    const width = croppedSource.width * scale
    const height = croppedSource.height * scale

    return {
      mode,
      sourceRect: croppedSource,
      destinationRect: {
        x: frame.x + (frame.width - width) / 2,
        y: frame.y + (frame.height - height) / 2,
        width,
        height,
      },
      clipRect,
    }
  }

  if (mode !== 'fill') {
    const exhaustiveMode: never = mode
    throw new TypeError(`Unsupported image fit mode: ${String(exhaustiveMode)}`)
  }

  const sourceRect = { ...croppedSource }
  if (sourceAspect > frameAspect) {
    const width = croppedSource.height * frameAspect
    sourceRect.x += (croppedSource.width - width) / 2
    sourceRect.width = width
  } else if (sourceAspect < frameAspect) {
    const height = croppedSource.width / frameAspect
    sourceRect.y += (croppedSource.height - height) / 2
    sourceRect.height = height
  }

  return {
    mode,
    sourceRect,
    destinationRect: { ...frame },
    clipRect,
  }
}

/**
 * Resolves relative/default mask values against an image frame.
 * Mask values are SVG user-space units, not normalized coordinates.
 */
export function resolveImageMask(mask: ImageMask, frame: Rect): ResolvedImageMask {
  assertPositiveSize(frame, 'Frame')

  if (mask.type === 'circle') {
    const maximumRadius = Math.min(frame.width, frame.height) / 2
    return {
      type: 'circle',
      centerX: finiteOr(mask.centerX, frame.x + frame.width / 2),
      centerY: finiteOr(mask.centerY, frame.y + frame.height / 2),
      radius: clamp(finiteOr(mask.radius, maximumRadius), 0, maximumRadius),
    }
  }

  const x = clamp(finiteOr(mask.x, frame.x), frame.x, frame.x + frame.width)
  const y = clamp(finiteOr(mask.y, frame.y), frame.y, frame.y + frame.height)
  const width = clamp(
    finiteOr(mask.width, frame.x + frame.width - x),
    0,
    frame.x + frame.width - x,
  )
  const height = clamp(
    finiteOr(mask.height, frame.y + frame.height - y),
    0,
    frame.y + frame.height - y,
  )

  return {
    type: 'rect',
    x,
    y,
    width,
    height,
    radius: clamp(finiteOr(mask.radius, 0), 0, Math.min(width, height) / 2),
  }
}

/** Returns SVG mask geometry suitable for JSX via element name + attributes. */
export function imageMaskToSvg(mask: ResolvedImageMask): {
  element: 'rect' | 'circle'
  attributes: Record<string, number>
} {
  if (mask.type === 'circle') {
    return {
      element: 'circle',
      attributes: { cx: mask.centerX, cy: mask.centerY, r: mask.radius },
    }
  }

  return {
    element: 'rect',
    attributes: {
      x: mask.x,
      y: mask.y,
      width: mask.width,
      height: mask.height,
      rx: mask.radius,
      ry: mask.radius,
    },
  }
}

export function normalizeImageFilters(
  filters: ImageVisualFilters = {},
): Required<ImageVisualFilters> {
  return {
    brightness: clamp(finiteOr(filters.brightness, 1), 0, 4),
    contrast: clamp(finiteOr(filters.contrast, 1), 0, 4),
    saturation: clamp(finiteOr(filters.saturation, 1), 0, 4),
    grayscale: clamp(finiteOr(filters.grayscale, 0), 0, 1),
    sepia: clamp(finiteOr(filters.sepia, 0), 0, 1),
    hueRotate: ((finiteOr(filters.hueRotate, 0) % 360) + 360) % 360,
    blur: clamp(finiteOr(filters.blur, 0), 0, 100),
    opacity: clamp(finiteOr(filters.opacity, 1), 0, 1),
  }
}

const formatNumber = (value: number) =>
  Number.isInteger(value) ? String(value) : String(Number(value.toFixed(4)))

/**
 * Produces equivalent, serializable CSS and SVG filter representations.
 * SVG primitives intentionally use composable built-ins so export does not
 * depend on browser-only CSS filter parsing.
 */
export function serializeImageFilters(
  filters: ImageVisualFilters = {},
): SerializedImageFilters {
  const values = normalizeImageFilters(filters)
  const cssFilter = [
    `brightness(${formatNumber(values.brightness)})`,
    `contrast(${formatNumber(values.contrast)})`,
    `saturate(${formatNumber(values.saturation)})`,
    `grayscale(${formatNumber(values.grayscale)})`,
    `sepia(${formatNumber(values.sepia)})`,
    `hue-rotate(${formatNumber(values.hueRotate)}deg)`,
    `blur(${formatNumber(values.blur)}px)`,
    `opacity(${formatNumber(values.opacity)})`,
  ].join(' ')

  const svgPrimitives = [
    `<feComponentTransfer color-interpolation-filters="sRGB"><feFuncR type="linear" slope="${formatNumber(values.brightness)}"/><feFuncG type="linear" slope="${formatNumber(values.brightness)}"/><feFuncB type="linear" slope="${formatNumber(values.brightness)}"/></feComponentTransfer>`,
    `<feComponentTransfer color-interpolation-filters="sRGB"><feFuncR type="linear" slope="${formatNumber(values.contrast)}" intercept="${formatNumber(0.5 - 0.5 * values.contrast)}"/><feFuncG type="linear" slope="${formatNumber(values.contrast)}" intercept="${formatNumber(0.5 - 0.5 * values.contrast)}"/><feFuncB type="linear" slope="${formatNumber(values.contrast)}" intercept="${formatNumber(0.5 - 0.5 * values.contrast)}"/></feComponentTransfer>`,
    `<feColorMatrix type="saturate" values="${formatNumber(values.saturation)}"/>`,
    `<feColorMatrix type="hueRotate" values="${formatNumber(values.hueRotate)}"/>`,
    values.grayscale > 0
      ? `<feColorMatrix type="saturate" values="${formatNumber(1 - values.grayscale)}"/>`
      : '',
    values.sepia > 0
      ? `<feColorMatrix type="matrix" values="${sepiaMatrix(values.sepia)}"/>`
      : '',
    values.blur > 0
      ? `<feGaussianBlur stdDeviation="${formatNumber(values.blur)}"/>`
      : '',
    values.opacity < 1
      ? `<feComponentTransfer><feFuncA type="linear" slope="${formatNumber(values.opacity)}"/></feComponentTransfer>`
      : '',
  ]
    .filter(Boolean)
    .join('')

  return { cssFilter, values, svgPrimitives }
}

function sepiaMatrix(amount: number): string {
  const inverse = 1 - amount
  const sepia = [
    0.393, 0.769, 0.189, 0, 0,
    0.349, 0.686, 0.168, 0, 0,
    0.272, 0.534, 0.131, 0, 0,
    0, 0, 0, 1, 0,
  ]
  const identity = [
    1, 0, 0, 0, 0,
    0, 1, 0, 0, 0,
    0, 0, 1, 0, 0,
    0, 0, 0, 1, 0,
  ]

  return sepia
    .map((value, index) => formatNumber(value * amount + identity[index] * inverse))
    .join(' ')
}
