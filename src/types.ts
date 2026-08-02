export type GradientStop = { color: string; offset: number; opacity?: number }
export type Paint = {
  kind: 'solid' | 'linear' | 'radial'
  color?: string
  opacity?: number
  stops?: GradientStop[]
  angle?: number
  centerX?: number
  centerY?: number
}

export type Point = { x: number; y: number }
export type Anchor = { elementId: string; side: 'top' | 'right' | 'bottom' | 'left' }
export type Stroke = { color: string; width: number; dash?: string; linecap?: 'butt' | 'round' | 'square' }

export type BaseElement = {
  id: string
  name: string
  x: number
  y: number
  width: number
  height: number
  rotation: number
  opacity: number
  visible: boolean
  locked: boolean
  groupId?: string
  groupLocked?: boolean
  fill: Paint
  fillEnabled?: boolean
  stroke?: Stroke
  radius: number
  blur?: number
}

export type RectElement = BaseElement & { type: 'rect' }
export type EllipseElement = BaseElement & { type: 'ellipse' }
export type TriangleElement = BaseElement & { type: 'triangle' }
export type BlurElement = BaseElement & { type: 'blur' }
export type BrowserElement = BaseElement & {
  type: 'browser'
  chromeColor?: string
  url: string
  tabTitle: string
  browserStyle: 'safari' | 'chrome' | 'arc'
  browserTheme: 'light' | 'dark'
  browserDevice?: 'desktop' | 'tablet' | 'mobile'
  favicon?: string
  showControls?: boolean
  showTab?: boolean
  showUrl?: boolean
}
export type TextElement = BaseElement & {
  type: 'text'
  text: string
  fontSize: number
  fontFamily: string
  fontWeight: number
  letterSpacing?: number
  align: 'left' | 'center' | 'right'
}
export type ImageElement = BaseElement & {
  type: 'image' | 'svg'
  assetId: string
  mask?: string
  crop?: { x: number; y: number; scale: number }
  fitMode?: 'fit' | 'fill' | 'stretch' | 'original'
  filters?: {
    brightness?: number
    contrast?: number
    saturation?: number
    grayscale?: number
    sepia?: number
    hueRotate?: number
    blur?: number
    opacity?: number
  }
}
export type LineElement = BaseElement & {
  type: 'line' | 'path'
  points: Point[]
  smoothing: number
  dashed: boolean
  arrowStart?: boolean
  arrowEnd?: boolean
  brush?: {
    size?: number
    minSize?: number
    smoothing?: number
    simplify?: number
    velocityInfluence?: number
    pressureInfluence?: number
    simulatedPressure?: number
  }
}
export type TerminalElement = BaseElement & {
  type: 'terminal'
  variant: 'terminal' | 'code'
  title: string
  content: string
  theme: 'dark' | 'light'
  fontSize?: number
  showLineNumbers?: boolean
  showControls?: boolean
}
export type ConnectorElement = BaseElement & {
  type: 'connector'
  source: Anchor
  target: Anchor
  mode: 'straight' | 'bezier' | 'orthogonal'
  dashed: boolean
  arrowEnd: boolean
  control?: Point
}

export type ElementNode = RectElement | EllipseElement | TriangleElement | BlurElement | BrowserElement | TerminalElement | TextElement | ImageElement | LineElement | ConnectorElement
export type Asset = { id: string; name: string; mime: string; dataUrl: string; width?: number; height?: number }
export type MinifigDocument = {
  version: 1
  metadata: { name: string; createdAt: string; updatedAt: string }
  canvas: {
    width: number
    height: number
    background: Paint
    radius?: number
    glass?: boolean
    glassBlur?: number
    glassOpacity?: number
    coordinateMode?: 'screen' | 'cartesian'
  }
  elements: ElementNode[]
  assets: Asset[]
}
