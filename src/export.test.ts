import { describe, expect, it } from 'vitest'
import { createElement } from './elements'
import { documentToSvg, getExportBounds } from './export'
import { emptyDocument, normalizeDocument, templateDocument } from './store'

describe('Minifig export', () => {
  it('serializes a template to SVG with gradients and elements', () => {
    const svg = documentToSvg(templateDocument('integrations'))
    expect(svg).toContain('<svg')
    expect(svg).toContain('radialGradient')
    expect(svg).toContain('<path')
  })

  it('exports a blank artboard without editor empty-state UI', () => {
    const svg = documentToSvg(emptyDocument())
    expect(svg).toContain('width="1200"')
    expect(svg).not.toContain('Empty artboard')
  })

  it('creates filled shapes without a border by default', () => {
    expect(createElement('rect', 100, 100).stroke).toBeUndefined()
    expect(createElement('ellipse', 100, 100).stroke).toBeUndefined()
    expect(createElement('triangle', 100, 100).stroke).toBeUndefined()
  })

  it('exports outline-only shapes without a fill', () => {
    const document = emptyDocument()
    const square = createElement('square', 200, 200)
    square.fillEnabled = false
    square.stroke = { color: '#ffffff', width: 2 }
    document.elements = [square]
    const svg = documentToSvg(document)

    expect(svg).toContain('fill="none"')
    expect(svg).toContain('stroke="#ffffff"')
  })

  it('preserves the optional glass surface opacity in SVG export', () => {
    const document = emptyDocument()
    document.canvas.glass = true
    document.canvas.glassOpacity = 0.72
    expect(documentToSvg(document)).toContain('fill-opacity="0.72"')
  })

  it('creates the default square slightly wider than tall', () => {
    const square = createElement('square', 100, 100)
    expect(square.width).toBe(148)
    expect(square.height).toBe(140)
  })

  it('recovers line documents containing non-serializable SVG points', () => {
    const document = emptyDocument()
    const line = createElement('dashed-line', 300, 200)
    if (line.type !== 'line') throw new Error('Expected a line')
    line.points = [{ x: 200, y: 200 }, {} as { x: number; y: number }, { x: 400, y: 160 }]
    document.elements = [line]
    const recovered = normalizeDocument(document).elements[0]
    if (recovered.type !== 'line') throw new Error('Expected a line')
    expect(recovered.points).toEqual([{ x: 200, y: 200 }, { x: 400, y: 160 }])
    expect(recovered.width).toBe(200)
  })

  it('expands the final render to include elements outside the artboard', () => {
    const document = emptyDocument()
    const square = createElement('square', -40, 720)
    square.x = -40
    square.y = 720
    document.elements = [square]

    expect(getExportBounds(document)).toMatchObject({
      x: -42,
      y: 0,
      height: 862,
    })
    expect(documentToSvg(document)).toContain('viewBox="-42 0 1242 862"')
  })

  it('exports editable browser chrome text safely', () => {
    const document = emptyDocument()
    const browser = createElement('browser', 400, 300)
    if (browser.type !== 'browser') throw new Error('Expected browser')
    browser.tabTitle = 'Preview & deploy'
    browser.url = 'minifig.app/?mode="hero"'
    document.elements = [browser]
    const svg = documentToSvg(document)

    expect(svg).toContain('Preview &amp; deploy')
    expect(svg).toContain('mode=&quot;hero&quot;')
  })

  it('exports Safari and dark browser variants with secure URL chrome', () => {
    const document = emptyDocument()
    const browser = createElement('browser', 400, 300)
    if (browser.type !== 'browser') throw new Error('Expected browser')
    browser.browserStyle = 'safari'
    browser.browserTheme = 'dark'
    document.elements = [browser]
    const svg = documentToSvg(document)

    expect(svg).toContain('fill="#242827"')
    expect(svg).toContain('a4 4 0 018 0v2')
    expect(svg).toContain('Minifig workspace</text>')
  })

  it('embeds a custom favicon in browser exports', () => {
    const document = emptyDocument()
    const browser = createElement('browser', 400, 300)
    if (browser.type !== 'browser') throw new Error('Expected browser')
    browser.favicon = 'data:image/png;base64,ZmF2aWNvbg=='
    document.elements = [browser]

    expect(documentToSvg(document)).toContain(browser.favicon)
  })

  it('includes rotated corners in the exported bounds', () => {
    const document = emptyDocument()
    const rectangle = createElement('rect', 1200, 760)
    rectangle.x = 1150
    rectangle.y = 700
    rectangle.width = 200
    rectangle.height = 80
    rectangle.rotation = 45
    document.elements = [rectangle]

    const bounds = getExportBounds(document)
    expect(bounds.width).toBeGreaterThan(1350)
    expect(bounds.height).toBeGreaterThan(780)
  })
})
