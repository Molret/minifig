export type TerminalVariant = 'terminal' | 'code'
export type TerminalTheme = 'dark' | 'light'

export type TerminalPalette = {
  chrome: string
  body: string
  text: string
  mutedText: string
  accent: string
  border: string
}

export type TerminalControlDot = { cx: number; cy: number; r: number; color: string }

export type TerminalLine = {
  text: string
  y: number
  numberText?: string
  promptText?: string
}

export type TerminalScene = {
  chromeHeight: number
  controls: TerminalControlDot[]
  titleX: number
  titleY: number
  titleFontSize: number
  bodyX: number
  gutterEnd: number
  lineHeight: number
  fontSize: number
  lines: TerminalLine[]
  hiddenLineCount: number
  palette: TerminalPalette
}

export type TerminalSceneInput = {
  variant: TerminalVariant
  theme: TerminalTheme
  content: string
  fontSize?: number
  showLineNumbers?: boolean
  showControls?: boolean
  width: number
  height: number
}

const PALETTES: Record<TerminalTheme, TerminalPalette> = {
  dark: {
    chrome: '#161b22',
    body: '#0d1117',
    text: '#e6edf3',
    mutedText: '#7d8590',
    accent: '#58e6a4',
    border: '#30363d',
  },
  light: {
    chrome: '#f3f4f6',
    body: '#ffffff',
    text: '#1f2328',
    mutedText: '#8c959f',
    accent: '#0969da',
    border: '#d0d7de',
  },
}

const CONTROL_COLORS = ['#ff5f57', '#febc2e', '#28c840']

const finiteOr = (value: number | undefined, fallback: number) =>
  Number.isFinite(value) ? (value as number) : fallback

/**
 * Single source of truth for the terminal/code-block mockup, mirroring
 * browser-utils.ts: both the editor (CanvasElement) and export.ts render
 * from this so their output can never drift apart.
 */
export function buildTerminalScene(element: TerminalSceneInput): TerminalScene {
  const width = Math.max(1, finiteOr(element.width, 1))
  const height = Math.max(1, finiteOr(element.height, 1))
  const palette = PALETTES[element.theme]
  const fontSize = Math.max(9, finiteOr(element.fontSize, 13))
  const lineHeight = Math.round(fontSize * 1.65)
  const chromeHeight = Math.min(height, Math.max(26, Math.round(fontSize * 2.6)))
  const padding = Math.max(8, Math.round(fontSize * 0.85))

  const showLineNumbers = element.variant === 'code' && element.showLineNumbers !== false
  const rawLines = (element.content ?? '').split('\n')
  const gutterWidth = showLineNumbers
    ? Math.max(24, String(rawLines.length).length * fontSize * 0.62 + 14)
    : 0
  const bodyX = Math.min(width, padding + gutterWidth)
  const bodyTop = chromeHeight + padding
  const bodyHeight = Math.max(0, height - chromeHeight - padding * 1.5)
  const maxLines = Math.max(0, Math.floor(bodyHeight / lineHeight))
  const visibleCount = Math.min(rawLines.length, maxLines)
  const lines: TerminalLine[] = rawLines.slice(0, visibleCount).map((text, index) => ({
    text,
    y: bodyTop + lineHeight * index + fontSize * 0.92,
    numberText: showLineNumbers ? String(index + 1) : undefined,
    promptText: element.variant === 'terminal' && text.length > 0 ? '$' : undefined,
  }))

  const showControls = element.showControls !== false
  const controlRadius = Math.max(3.5, Math.round(chromeHeight * 0.15))
  const controls: TerminalControlDot[] = showControls
    ? CONTROL_COLORS.map((color, index) => ({
        cx: padding + controlRadius + index * controlRadius * 2.5,
        cy: chromeHeight / 2,
        r: controlRadius,
        color,
      }))
    : []

  return {
    chromeHeight,
    controls,
    titleX: width / 2,
    titleY: chromeHeight / 2 + fontSize * 0.3,
    titleFontSize: Math.max(9, Math.round(fontSize * 0.8)),
    bodyX,
    gutterEnd: padding + gutterWidth - 10,
    lineHeight,
    fontSize,
    lines,
    hiddenLineCount: Math.max(0, rawLines.length - visibleCount),
    palette,
  }
}
