import { describe, expect, it } from 'vitest'
import {
  buildBrowserScene,
  calculateBrowserLayout,
  getAllBrowserPresets,
  getBrowserContentViewport,
  getBrowserPreset,
  resolveBrowserVisibility,
  type BrowserDevice,
  type BrowserPresetStyle,
  type BrowserTheme,
} from './browser-utils'

describe('browser presets', () => {
  it('creates every style, device and theme combination', () => {
    const presets = getAllBrowserPresets()
    expect(presets).toHaveLength(18)
    expect(
      new Set(presets.map(({ style, device, theme }) => `${style}/${device}/${theme}`))
        .size,
    ).toBe(18)
  })

  it.each([
    ['chrome', 'desktop', 'light'],
    ['safari', 'tablet', 'dark'],
    ['arc', 'mobile', 'light'],
  ] as [BrowserPresetStyle, BrowserDevice, BrowserTheme][])(
    'returns a complete %s %s %s preset',
    (style, device, theme) => {
      const preset = getBrowserPreset(style, device, theme)
      expect(preset).toMatchObject({ style, device, theme })
      expect(preset.width).toBeGreaterThan(0)
      expect(preset.height).toBeGreaterThan(0)
      expect(preset.chromeHeight).toBeLessThan(preset.height)
      expect(preset.visibility).toEqual({
        controls: true,
        tab: true,
        url: true,
        favicon: true,
      })
    },
  )

  it('uses independent preset objects and palettes', () => {
    const first = getBrowserPreset('chrome', 'desktop', 'light')
    const second = getBrowserPreset('chrome', 'desktop', 'light')
    first.palette.frame = 'changed'
    first.visibility.url = false
    expect(second.palette.frame).toBe('#ffffff')
    expect(second.visibility.url).toBe(true)
  })

  it('provides distinct light and dark palettes', () => {
    const light = getBrowserPreset('safari', 'desktop', 'light').palette
    const dark = getBrowserPreset('safari', 'desktop', 'dark').palette
    expect(light.frame).not.toBe(dark.frame)
    expect(light.text).not.toBe(dark.text)
    expect(light.content).toBe('#ffffff')
    expect(dark.content).toBe('#111413')
  })

  it('scales browser metrics down on smaller devices', () => {
    const desktop = getBrowserPreset('chrome', 'desktop', 'light')
    const tablet = getBrowserPreset('chrome', 'tablet', 'light')
    const mobile = getBrowserPreset('chrome', 'mobile', 'light')
    expect(desktop.width).toBeGreaterThan(tablet.width)
    expect(tablet.width).toBeGreaterThan(mobile.width)
    expect(desktop.chromeHeight).toBeGreaterThan(tablet.chromeHeight)
    expect(tablet.chromeHeight).toBeGreaterThan(mobile.chromeHeight)
  })
})

describe('browser control visibility', () => {
  it('fills missing flags with visible defaults', () => {
    expect(resolveBrowserVisibility({ tab: false })).toEqual({
      controls: true,
      tab: false,
      url: true,
      favicon: true,
    })
  })

  it('hides the favicon when the URL field is hidden', () => {
    expect(resolveBrowserVisibility({ url: false, favicon: true })).toMatchObject({
      url: false,
      favicon: false,
    })
  })
})

describe('browser layout', () => {
  it('calculates non-overlapping chrome and content viewports', () => {
    const preset = getBrowserPreset('chrome', 'desktop', 'light')
    const layout = calculateBrowserLayout(preset)
    expect(layout.frame).toEqual({ x: 0, y: 0, width: 720, height: 450 })
    expect(layout.chrome.y + layout.chrome.height).toBe(layout.content.y)
    expect(layout.content.height).toBeGreaterThan(0)
    expect(layout.content.y + layout.content.height).toBeLessThanOrEqual(
      layout.frame.height,
    )
  })

  it('honors custom dimensions without mutating the preset', () => {
    const preset = getBrowserPreset('safari', 'tablet', 'dark')
    const layout = calculateBrowserLayout(preset, { width: 900, height: 500 })
    expect(layout.frame).toEqual({ x: 0, y: 0, width: 900, height: 500 })
    expect(layout.content.width).toBe(898)
    expect(preset.width).toBe(520)
    expect(preset.height).toBe(650)
  })

  it('lays out three window controls when enabled', () => {
    const layout = calculateBrowserLayout(
      getBrowserPreset('safari', 'desktop', 'light'),
    )
    expect(layout.controls).toHaveLength(3)
    expect(layout.controls[1].x).toBeGreaterThan(layout.controls[0].x)
    expect(layout.controls[2].x).toBeGreaterThan(layout.controls[1].x)
    expect(layout.controls.every((control) => control.width === control.height)).toBe(
      true,
    )
  })

  it('supports independently hidden controls, tab, URL and favicon', () => {
    const preset = getBrowserPreset('arc', 'desktop', 'dark')
    const noControls = calculateBrowserLayout(preset, {
      visibility: { controls: false },
    })
    expect(noControls.controls).toEqual([])
    expect(noControls.tab).not.toBeNull()

    const contentOnly = calculateBrowserLayout(preset, {
      visibility: { controls: false, tab: false, url: false, favicon: false },
    })
    expect(contentOnly.controls).toEqual([])
    expect(contentOnly.tab).toBeNull()
    expect(contentOnly.url).toBeNull()
    expect(contentOnly.favicon).toBeNull()
  })

  it('allocates all available field space to a lone tab or URL', () => {
    const preset = getBrowserPreset('chrome', 'desktop', 'light')
    const tabOnly = calculateBrowserLayout(preset, {
      visibility: { tab: true, url: false },
    })
    const urlOnly = calculateBrowserLayout(preset, {
      visibility: { tab: false, url: true },
    })
    expect(tabOnly.tab?.width).toBeGreaterThan(0)
    expect(tabOnly.url).toBeNull()
    expect(urlOnly.url?.width).toBe(tabOnly.tab?.width)
    expect(urlOnly.tab).toBeNull()
  })

  it('places the favicon inside the URL field', () => {
    const layout = calculateBrowserLayout(
      getBrowserPreset('chrome', 'mobile', 'light'),
    )
    expect(layout.favicon).not.toBeNull()
    expect(layout.favicon!.x).toBeGreaterThanOrEqual(layout.url!.x)
    expect(layout.favicon!.y).toBeGreaterThanOrEqual(layout.url!.y)
    expect(layout.favicon!.x + layout.favicon!.width).toBeLessThanOrEqual(
      layout.url!.x + layout.url!.width,
    )
  })

  it('handles tiny and non-finite dimensions without invalid geometry', () => {
    const preset = getBrowserPreset('chrome', 'desktop', 'light')
    const tiny = calculateBrowserLayout(preset, { width: 2, height: 2 })
    const fallback = calculateBrowserLayout(preset, {
      width: Number.NaN,
      height: Number.POSITIVE_INFINITY,
    })
    for (const rect of [tiny.frame, tiny.chrome, tiny.content]) {
      expect(Object.values(rect).every(Number.isFinite)).toBe(true)
      expect(rect.width).toBeGreaterThanOrEqual(0)
      expect(rect.height).toBeGreaterThanOrEqual(0)
    }
    expect(fallback.frame.width).toBe(preset.width)
    expect(fallback.frame.height).toBe(preset.height)
  })

  it('returns the same content geometry through the viewport helper', () => {
    const preset = getBrowserPreset('arc', 'tablet', 'dark')
    expect(getBrowserContentViewport(preset, { width: 600, height: 480 })).toEqual(
      calculateBrowserLayout(preset, { width: 600, height: 480 }).content,
    )
  })
})

describe('browser scene', () => {
  const base = {
    browserStyle: 'chrome' as BrowserPresetStyle,
    browserDevice: 'desktop' as BrowserDevice,
    browserTheme: 'light' as BrowserTheme,
    width: 560,
    height: 350,
  }

  it('builds chrome, controls, tab and url by default', () => {
    const scene = buildBrowserScene(base)
    expect(scene.controls).toHaveLength(3)
    expect(scene.tab).not.toBeNull()
    expect(scene.url).not.toBeNull()
    expect(scene.frame.width).toBe(base.width)
  })

  it('uses traffic-light colors for chrome and safari, monochrome for arc', () => {
    const chrome = buildBrowserScene({ ...base, browserStyle: 'chrome' })
    const arc = buildBrowserScene({ ...base, browserStyle: 'arc' })
    expect(new Set(chrome.controls.map((dot) => dot.color)).size).toBe(3)
    expect(new Set(arc.controls.map((dot) => dot.color)).size).toBe(1)
  })

  it('omits tab, url and controls when hidden', () => {
    const scene = buildBrowserScene({
      ...base,
      showControls: false,
      showTab: false,
      showUrl: false,
    })
    expect(scene.controls).toEqual([])
    expect(scene.tab).toBeNull()
    expect(scene.url).toBeNull()
  })

  it('only reserves a favicon slot when a favicon is present and the URL is shown', () => {
    const withoutFavicon = buildBrowserScene(base)
    const withFavicon = buildBrowserScene({ ...base, favicon: 'data:image/png;base64,x' })
    const hiddenUrl = buildBrowserScene({ ...base, favicon: 'data:image/png;base64,x', showUrl: false })
    expect(withoutFavicon.url?.favicon).toBeNull()
    expect(withFavicon.url?.favicon).not.toBeNull()
    expect(hiddenUrl.url).toBeNull()
  })

  it('lets a custom chrome tint override the theme palette', () => {
    const scene = buildBrowserScene({ ...base, chromeColor: '#ff00ff' })
    expect(scene.chromeFill).toBe('#ff00ff')
  })

  it('switches palette between light and dark themes', () => {
    const light = buildBrowserScene({ ...base, browserTheme: 'light' })
    const dark = buildBrowserScene({ ...base, browserTheme: 'dark' })
    expect(light.textColor).not.toBe(dark.textColor)
    expect(light.tab?.fill).not.toBe(dark.tab?.fill)
  })

  it('keeps the tab title text clip within the tab pill on narrow mobile layouts', () => {
    const scene = buildBrowserScene({
      ...base,
      browserStyle: 'arc',
      browserDevice: 'mobile',
    })
    expect(scene.tab).not.toBeNull()
    expect(scene.tab!.textClipWidth).toBeGreaterThan(0)
    expect(scene.tab!.textX + scene.tab!.textClipWidth).toBeLessThanOrEqual(
      scene.tab!.rect.x + scene.tab!.rect.width + 0.01,
    )
  })

  it('stays finite and non-overlapping at tiny sizes', () => {
    const scene = buildBrowserScene({ ...base, width: 40, height: 24 })
    expect(Number.isFinite(scene.chrome.height)).toBe(true)
    expect(scene.chrome.height).toBeLessThanOrEqual(scene.frame.height)
  })
})
