import { describe, expect, it } from 'vitest'
import { buildTerminalScene } from './terminal-utils'

describe('terminal scene', () => {
  const base = {
    variant: 'terminal' as const,
    theme: 'dark' as const,
    content: 'line one\nline two\nline three',
    width: 480,
    height: 300,
  }

  it('lays out chrome, controls and one line per content row', () => {
    const scene = buildTerminalScene(base)
    expect(scene.controls).toHaveLength(3)
    expect(scene.lines).toHaveLength(3)
    expect(scene.lines[0].text).toBe('line one')
    expect(scene.hiddenLineCount).toBe(0)
  })

  it('prefixes every line with a prompt in terminal variant, none in code variant', () => {
    const terminal = buildTerminalScene(base)
    const code = buildTerminalScene({ ...base, variant: 'code' })
    expect(terminal.lines.every((line) => line.promptText === '$')).toBe(true)
    expect(code.lines.every((line) => line.promptText === undefined)).toBe(true)
  })

  it('omits the prompt on blank output lines', () => {
    const scene = buildTerminalScene({ ...base, content: '$ npm run dev\n\nready' })
    expect(scene.lines[0].promptText).toBe('$')
    expect(scene.lines[1].promptText).toBeUndefined()
    expect(scene.lines[2].promptText).toBe('$')
  })

  it('only shows line numbers for the code variant with the flag enabled', () => {
    const terminalVariant = buildTerminalScene({ ...base, variant: 'terminal' })
    const codeNoNumbers = buildTerminalScene({ ...base, variant: 'code', showLineNumbers: false })
    const codeWithNumbers = buildTerminalScene({ ...base, variant: 'code', showLineNumbers: true })
    expect(terminalVariant.lines[0].numberText).toBeUndefined()
    expect(codeNoNumbers.lines[0].numberText).toBeUndefined()
    expect(codeWithNumbers.lines[0].numberText).toBe('1')
    expect(codeWithNumbers.bodyX).toBeGreaterThan(codeNoNumbers.bodyX)
  })

  it('truncates lines that would overflow the visible height and reports the remainder', () => {
    const manyLines = Array.from({ length: 50 }, (_, index) => `line ${index}`).join('\n')
    const scene = buildTerminalScene({ ...base, content: manyLines, height: 120 })
    expect(scene.lines.length).toBeLessThan(50)
    expect(scene.hiddenLineCount).toBe(50 - scene.lines.length)
  })

  it('omits controls when hidden', () => {
    const scene = buildTerminalScene({ ...base, showControls: false })
    expect(scene.controls).toEqual([])
  })

  it('switches palette between light and dark themes', () => {
    const dark = buildTerminalScene({ ...base, theme: 'dark' })
    const light = buildTerminalScene({ ...base, theme: 'light' })
    expect(dark.palette.body).not.toBe(light.palette.body)
    expect(dark.palette.text).not.toBe(light.palette.text)
  })

  it('stays finite and non-negative at tiny or non-finite sizes', () => {
    const tiny = buildTerminalScene({ ...base, width: 2, height: 2 })
    const fallback = buildTerminalScene({ ...base, width: Number.NaN, height: Number.POSITIVE_INFINITY })
    expect(Number.isFinite(tiny.chromeHeight)).toBe(true)
    expect(tiny.chromeHeight).toBeGreaterThanOrEqual(0)
    expect(Number.isFinite(fallback.chromeHeight)).toBe(true)
  })

  it('keeps an empty content string from crashing and yields a single empty line', () => {
    const scene = buildTerminalScene({ ...base, content: '' })
    expect(scene.lines).toHaveLength(1)
    expect(scene.lines[0].text).toBe('')
  })
})
