export type BrowserPresetStyle = 'chrome' | 'safari' | 'arc'
export type BrowserDevice = 'desktop' | 'tablet' | 'mobile'
export type BrowserTheme = 'light' | 'dark'

export type BrowserControlsVisibility = {
  controls: boolean
  tab: boolean
  url: boolean
  favicon: boolean
}
export type BrowserRect = {
  x: number
  y: number
  width: number
  height: number
}

export type BrowserPalette = {
  frame: string
  chrome: string
  content: string
  border: string
  text: string
  mutedText: string
  field: string
  fieldBorder: string
  activeTab: string
}

export type BrowserPreset = {
  style: BrowserPresetStyle
  device: BrowserDevice
  theme: BrowserTheme
  width: number
  height: number
  radius: number
  borderWidth: number
  chromeHeight: number
  controlSize: number
  controlGap: number
  horizontalPadding: number
  palette: BrowserPalette
  visibility: BrowserControlsVisibility
}

export type BrowserLayoutOptions = {
  width?: number
  height?: number
  visibility?: Partial<BrowserControlsVisibility>
}

export type BrowserLayout = {
  frame: BrowserRect
  chrome: BrowserRect
  content: BrowserRect
  controls: BrowserRect[]
  tab: BrowserRect | null
  url: BrowserRect | null
  favicon: BrowserRect | null
}

const DEVICE_DIMENSIONS: Record<BrowserDevice, { width: number; height: number }> = {
  desktop: { width: 720, height: 450 },
  tablet: { width: 520, height: 650 },
  mobile: { width: 320, height: 640 },
}

const STYLE_METRICS: Record<
  BrowserPresetStyle,
  Pick<
    BrowserPreset,
    | 'radius'
    | 'borderWidth'
    | 'chromeHeight'
    | 'controlSize'
    | 'controlGap'
    | 'horizontalPadding'
  >
> = {
  chrome: {
    radius: 16,
    borderWidth: 1,
    chromeHeight: 76,
    controlSize: 10,
    controlGap: 7,
    horizontalPadding: 18,
  },
  safari: {
    radius: 20,
    borderWidth: 1,
    chromeHeight: 64,
    controlSize: 10,
    controlGap: 7,
    horizontalPadding: 18,
  },
  arc: {
    radius: 24,
    borderWidth: 8,
    chromeHeight: 58,
    controlSize: 9,
    controlGap: 7,
    horizontalPadding: 20,
  },
}

const PALETTES: Record<BrowserTheme, BrowserPalette> = {
  light: {
    frame: '#ffffff',
    chrome: '#eef0ef',
    content: '#ffffff',
    border: '#cfd4d2',
    text: '#222625',
    mutedText: '#6f7774',
    field: '#ffffff',
    fieldBorder: '#dde1df',
    activeTab: '#ffffff',
  },
  dark: {
    frame: '#171a19',
    chrome: '#242827',
    content: '#111413',
    border: '#3a403e',
    text: '#f1f4f3',
    mutedText: '#9ba4a1',
    field: '#171a19',
    fieldBorder: '#363c3a',
    activeTab: '#171a19',
  },
}

const DEFAULT_VISIBILITY: BrowserControlsVisibility = {
  controls: true,
  tab: true,
  url: true,
  favicon: true,
}

const finiteOr = (value: number | undefined, fallback: number) =>
  Number.isFinite(value) ? (value as number) : fallback

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(Math.max(value, minimum), maximum)

export function getBrowserPreset(
  style: BrowserPresetStyle,
  device: BrowserDevice,
  theme: BrowserTheme,
): BrowserPreset {
  const dimensions = DEVICE_DIMENSIONS[device]
  const metrics = STYLE_METRICS[style]
  const deviceScale = device === 'mobile' ? 0.82 : device === 'tablet' ? 0.92 : 1

  return {
    style,
    device,
    theme,
    ...dimensions,
    ...metrics,
    radius: Math.round(metrics.radius * deviceScale),
    chromeHeight: Math.round(metrics.chromeHeight * deviceScale),
    controlSize: Math.max(7, Math.round(metrics.controlSize * deviceScale)),
    horizontalPadding: Math.round(metrics.horizontalPadding * deviceScale),
    palette: { ...PALETTES[theme] },
    visibility: { ...DEFAULT_VISIBILITY },
  }
}

export function getAllBrowserPresets(): BrowserPreset[] {
  const styles: BrowserPresetStyle[] = ['chrome', 'safari', 'arc']
  const devices: BrowserDevice[] = ['desktop', 'tablet', 'mobile']
  const themes: BrowserTheme[] = ['light', 'dark']

  return styles.flatMap((style) =>
    devices.flatMap((device) =>
      themes.map((theme) => getBrowserPreset(style, device, theme)),
    ),
  )
}

export function resolveBrowserVisibility(
  visibility: Partial<BrowserControlsVisibility> = {},
): BrowserControlsVisibility {
  const resolved = { ...DEFAULT_VISIBILITY, ...visibility }
  if (!resolved.url) resolved.favicon = false
  return resolved
}

export function calculateBrowserLayout(
  preset: BrowserPreset,
  options: BrowserLayoutOptions = {},
): BrowserLayout {
  const width = Math.max(1, finiteOr(options.width, preset.width))
  const height = Math.max(1, finiteOr(options.height, preset.height))
  const visibility = resolveBrowserVisibility({
    ...preset.visibility,
    ...options.visibility,
  })
  const border = clamp(preset.borderWidth, 0, Math.min(width, height) / 2)
  const chromeHeight = clamp(
    preset.chromeHeight,
    0,
    Math.max(0, height - border * 2),
  )
  const frame: BrowserRect = { x: 0, y: 0, width, height }
  const chrome: BrowserRect = {
    x: border,
    y: border,
    width: Math.max(0, width - border * 2),
    height: chromeHeight,
  }
  const contentY = border + chromeHeight
  const content: BrowserRect = {
    x: border,
    y: contentY,
    width: Math.max(0, width - border * 2),
    height: Math.max(0, height - contentY - border),
  }

  const padding = clamp(preset.horizontalPadding, 0, chrome.width / 2)
  const controlSize = clamp(preset.controlSize, 0, chrome.height)
  const controlY = chrome.y + Math.max(0, (chrome.height - controlSize) / 2)
  const controls = visibility.controls
    ? Array.from({ length: 3 }, (_, index): BrowserRect => ({
        x: chrome.x + padding + index * (controlSize + preset.controlGap),
        y: controlY,
        width: controlSize,
        height: controlSize,
      }))
    : []

  const controlsEnd = controls.length
    ? controls[controls.length - 1].x + controls[controls.length - 1].width
    : chrome.x + padding
  const rightEdge = chrome.x + chrome.width - padding
  const availableStart = controlsEnd + (controls.length ? padding : 0)
  const availableWidth = Math.max(0, rightEdge - availableStart)
  const rowHeight = Math.max(0, Math.min(32, chrome.height - 16))
  const rowY = chrome.y + Math.max(0, (chrome.height - rowHeight) / 2)

  const wantsTab = visibility.tab
  const wantsUrl = visibility.url
  const gap = wantsTab && wantsUrl ? 8 : 0
  const tabTarget = preset.style === 'safari' ? 0.3 : preset.style === 'arc' ? 0.24 : 0.34
  const tabWidth = wantsTab
    ? wantsUrl
      ? Math.max(0, availableWidth * tabTarget - gap / 2)
      : availableWidth
    : 0
  const urlX = availableStart + tabWidth + gap
  const urlWidth = wantsUrl ? Math.max(0, rightEdge - urlX) : 0

  const tab: BrowserRect | null = wantsTab
    ? { x: availableStart, y: rowY, width: tabWidth, height: rowHeight }
    : null
  const url: BrowserRect | null = wantsUrl
    ? {
        x: wantsTab ? urlX : availableStart,
        y: rowY,
        width: wantsTab ? urlWidth : availableWidth,
        height: rowHeight,
      }
    : null

  const faviconSize = url
    ? Math.max(0, Math.min(16, url.height - 10, url.width - 10))
    : 0
  const favicon: BrowserRect | null =
    visibility.favicon && url && faviconSize > 0
      ? {
          x: url.x + 7,
          y: url.y + (url.height - faviconSize) / 2,
          width: faviconSize,
          height: faviconSize,
        }
      : null

  return { frame, chrome, content, controls, tab, url, favicon }
}

export function getBrowserContentViewport(
  preset: BrowserPreset,
  options: BrowserLayoutOptions = {},
): BrowserRect {
  return calculateBrowserLayout(preset, options).content
}

const TRAFFIC_LIGHTS = ['#ff5f57', '#febc2e', '#28c840']

export type BrowserSceneInput = {
  browserStyle: BrowserPresetStyle
  browserDevice?: BrowserDevice
  browserTheme: BrowserTheme
  width: number
  height: number
  chromeColor?: string
  favicon?: string
  showControls?: boolean
  showTab?: boolean
  showUrl?: boolean
}

export type BrowserControlDot = { cx: number; cy: number; r: number; color: string }
export type BrowserTabScene = {
  rect: BrowserRect
  fill: string
  textX: number
  textY: number
  fontSize: number
  textClipWidth: number
}
export type BrowserUrlScene = {
  rect: BrowserRect
  fill: string
  borderColor: string
  favicon: BrowserRect | null
  lockX: number
  lockY: number
  textX: number
  textY: number
  fontSize: number
}

export type BrowserScene = {
  frame: BrowserRect
  chrome: BrowserRect
  chromeFill: string
  dividerColor: string
  borderColor: string
  borderWidth: number
  controls: BrowserControlDot[]
  tab: BrowserTabScene | null
  url: BrowserUrlScene | null
  textColor: string
  mutedColor: string
}

/**
 * Single source of truth for browser-mockup visuals. Both the live editor
 * (CanvasElement) and static export (export.ts) render from this so the two
 * never drift apart.
 */
export function buildBrowserScene(element: BrowserSceneInput): BrowserScene {
  const preset = getBrowserPreset(
    element.browserStyle,
    element.browserDevice || 'desktop',
    element.browserTheme,
  )
  const showUrl = element.showUrl !== false
  const layout = calculateBrowserLayout(preset, {
    width: element.width,
    height: element.height,
    visibility: {
      controls: element.showControls !== false,
      tab: element.showTab !== false,
      url: showUrl,
      favicon: showUrl && Boolean(element.favicon),
    },
  })
  const palette = preset.palette
  const monochromeControls = element.browserStyle === 'arc'

  const controls = layout.controls.map((rect, index) => ({
    cx: rect.x + rect.width / 2,
    cy: rect.y + rect.height / 2,
    r: rect.width / 2,
    color: monochromeControls ? palette.mutedText : TRAFFIC_LIGHTS[index],
  }))

  const tab: BrowserTabScene | null =
    layout.tab && layout.tab.width > 4
      ? (() => {
          const textX = layout.tab.x + Math.min(12, layout.tab.width * 0.16)
          return {
            rect: layout.tab,
            fill: palette.activeTab,
            textX,
            textY: layout.tab.y + layout.tab.height / 2 + 3,
            fontSize: Math.max(8, Math.round(layout.tab.height * 0.4)),
            textClipWidth: Math.max(0, layout.tab.x + layout.tab.width - textX - 8),
          }
        })()
      : null

  const url: BrowserUrlScene | null =
    layout.url && layout.url.width > 4
      ? {
          rect: layout.url,
          fill: palette.field,
          borderColor: palette.fieldBorder,
          favicon: layout.favicon,
          lockX: layout.url.x + 13,
          lockY: layout.url.y + layout.url.height / 2,
          textX: layout.favicon
            ? layout.favicon.x + layout.favicon.width + 7
            : layout.url.x + 27,
          textY: layout.url.y + layout.url.height / 2 + 3,
          fontSize: Math.max(8, Math.round(layout.url.height * 0.36)),
        }
      : null

  return {
    frame: layout.frame,
    chrome: layout.chrome,
    chromeFill: element.chromeColor || palette.chrome,
    dividerColor: palette.border,
    borderColor: palette.border,
    borderWidth: preset.borderWidth,
    controls,
    tab,
    url,
    textColor: palette.text,
    mutedColor: palette.mutedText,
  }
}
